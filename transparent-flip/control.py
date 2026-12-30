"""Analytic front flip for offline evaluation. ENU world, FLU body, SI units."""

from collections import deque
from dataclasses import dataclass
from functools import lru_cache
from math import atan2, cos, pi, sin
from typing import NamedTuple

import numpy as np
from scipy.optimize import brentq
from scipy.spatial.transform import Rotation

DT = 0.01
DURATION = 1.12
N = round(DURATION / DT)
G = 9.81
GRAVITY = np.array([0.0, 0.0, G])


@dataclass(frozen=True, eq=False)
class Parameters:
    """Host-supplied allocation and feedback constants. No default vehicle."""

    mass: float
    inertia: np.ndarray  # three principal moments
    product_xy: float  # -Ixy at zero tilt
    product_xz: float  # Ixz
    cg: np.ndarray  # COM relative to the tracked origin, body axes
    arm: float  # lateral moment arm
    tail: float  # pitch lever relative to COM
    height: float  # COM above the tilt axis
    main_reaction: float  # torque / thrust
    tail_reaction: float
    side_zero: float
    load_offset: np.ndarray
    trim: np.ndarray  # four angles, then five thrusts
    lower: np.ndarray
    upper: np.ndarray
    slew: np.ndarray  # angle increments per 10 ms tick
    start: np.ndarray  # hover point

    def __post_init__(self):
        sizes = {
            "inertia": 3,
            "cg": 3,
            "load_offset": 2,
            "trim": 9,
            "lower": 9,
            "upper": 9,
            "slew": 4,
            "start": 3,
        }
        for key, value in vars(self).items():
            if key in sizes:
                vector = np.array(value, dtype=float, copy=True)
                if vector.shape != (sizes[key],) or not np.isfinite(vector).all():
                    raise ValueError(key)
                vector.setflags(write=False)
                object.__setattr__(self, key, vector)
            elif not np.isfinite(value):
                raise ValueError(key)
        if (
            min(
                self.mass,
                self.tail,
                self.arm,
                self.main_reaction,
                self.hover,
                self.tail - self.cg[0],
                min(self.inertia),
                min(self.slew),
            )
            <= 0
        ):
            raise ValueError("Invalid scales for feedback or allocation")
        if np.any(self.trim < self.lower) or np.any(self.trim > self.upper):
            raise ValueError("Hover command outside limits")

    @property
    def hover(self):
        return self.trim[4:8].sum()


def reference(t):
    """五次曲线的连续俯仰角、角速度和角加速度，单位为 rad、rad/s、rad/s²。"""
    s = min(max(t / DURATION, 0.0), 1.0)
    angle = 2 * pi * s**3 * (10 - 15 * s + 6 * s * s)
    rate = 2 * pi / DURATION * 30 * s * s * (1 - s) ** 2
    accel = 2 * pi / DURATION**2 * 60 * s * (1 - s) * (1 - 2 * s)
    return angle, rate, accel


@lru_cache(maxsize=1)
def trajectory():
    """求总推力、合力倾角的幅值。中点积分保证终点质心位移和速度均为零。"""
    s = (np.arange(N) + 0.5) / N
    pitch = np.array([reference(t * DURATION)[0] for t in s])
    # 两端各用 10% 时间过渡，倒飞保留 62% 重力的推力以产生控制力矩。
    ramp = np.minimum(1.0, 10 * np.minimum(s, 1 - s))
    base = G * (1 - 0.38 * ramp)

    def acceleration(tilt):
        beta = pitch - tilt * np.sin(2 * pi * s)
        z = np.cos(beta)
        lift = ramp * np.maximum(0.0, z)
        amplitude = (G - np.mean(base * z)) / np.mean(lift * z)
        f = base + amplitude * lift
        return np.column_stack((f * np.sin(beta), np.zeros(N), f * z - G))

    # 对称性使水平冲量为零，竖直冲量为零时竖直位移也为零。
    # 用水平力的一阶时间矩求倾角，余下的水平位移也为零。
    tilt = brentq(lambda b: (1 - s) @ acceleration(b)[:, 0], 0.0, 0.9)
    a = acceleration(tilt)
    v = np.vstack((np.zeros(3), np.cumsum(a * DT, axis=0)))
    p = np.vstack((np.zeros(3), np.cumsum(0.5 * (v[1:] + v[:-1]) * DT, axis=0)))
    return p, v, np.vstack((a, np.zeros(3))) + GRAVITY


def split(cfg, force, my):
    """给定机体系合力与俯仰力矩，解尾桨、主桨推力和两级公共倾转角。"""
    x, y, z = force
    tail = (my - cfg.cg[0] * z + cfg.height * x) / (cfg.tail - cfg.cg[0])
    vertical = max(1.0, z - tail)
    axial = np.hypot(x, vertical)
    return np.hypot(axial, y), atan2(x, vertical), -atan2(y, axial)


class Target(NamedTuple):
    rotation: np.ndarray
    position: np.ndarray
    velocity: np.ndarray
    specific: np.ndarray
    main: float
    tilt: float
    rate: float


def plan(cfg, i):
    """按控制拍缓存标称前馈。只依赖机体常数和参考时刻。"""
    p, v, f = trajectory()
    theta, rate, accel = reference(i * DT)
    R = Rotation.from_rotvec([0.0, theta, 0.0]).as_matrix()
    main, tilt, _ = split(cfg, cfg.mass * (R.T @ f[i]), cfg.inertia[1] * accel)
    return Target(R, p[i], v[i], f[i], main, tilt, rate)


def estimate_delay(cfg, inputs, measured):
    """比较去除线性趋势的指令冲量与实测速度，估计执行器和观测的合计滞后。"""
    if len(inputs) < 40:
        return 0.03
    u = np.array(inputs) * DT / [cfg.mass, cfg.inertia[0], cfg.inertia[1]]
    y = np.array(measured)
    n = len(y)
    basis = np.column_stack((np.ones(n), np.arange(n)))
    pinv = np.linalg.pinv(basis)

    def detrend(a):
        return a - basis @ (pinv @ a)

    y = detrend(y)
    # 完全静止且无噪声时，去趋势后的信号无法辨识时延。避免按浮点舍入误差选出长时延。
    if np.max(np.abs(y)) < 1e-9:
        return 0.0
    # 第 k 个读数先于第 k 条指令。即使 d=0，也只能累加到 k-1。
    max_ticks = 9
    impulse = np.vstack([np.zeros((max_ticks + 1, 3)), np.cumsum(u, axis=0)])
    costs = []
    for d in range(max_ticks + 1):
        start = max_ticks - d
        predicted = detrend(impulse[start : start + n])
        costs.append(np.sum((y - predicted) ** 2))
    return DT * int(np.argmin(costs))


class TransparentFlip:
    """输入 17 维带噪状态和一次触发。输出四路舵角 rad 和五路推力 N。"""

    def __init__(self, parameters: Parameters):
        self.cfg = parameters
        self.targets = tuple(plan(self.cfg, i) for i in range(N + 1))
        self.tick = None
        self.last = self.cfg.trim.copy()
        self.stable = 0
        self.filtered = None
        self.previous = None
        self.trim = np.zeros(3)  # 悬停附加升力、滚转和俯仰力矩 (N, N m, N m)
        self.past = deque([np.zeros(3)] * 4, maxlen=4)
        self.count = 0
        self.measured = deque(maxlen=100)
        self.inputs = deque(maxlen=100)
        self.delay = 0.04
        self.feedback = [np.zeros(3)] * 8
        self.position_action = np.zeros(3)
        self.yaw_trim = 0.0
        self.spin_integral = 0.0
        self.brake_scale = 1.0
        self.initial_rate = 0.0
        self.reaction = 0.0
        self.side_angle = 0.0

    def _gate(self, p, rot, v, w, trigger):
        # 因果一阶低通，限制单次大偏移。真值验收仍逐帧检查连续 0.20 s。
        errors = np.array([p, rot.as_rotvec(), v, w])
        if self.filtered is None:
            self.filtered = errors.copy()
        self.filtered += 0.25 * (errors - self.filtered)
        limits = np.array([0.05, pi / 90, 0.1, 0.15])
        steady = np.all(np.linalg.norm(self.filtered, axis=1) <= limits) and np.all(
            np.linalg.norm(errors, axis=1) <= 2 * limits
        )
        self.stable = self.stable + 1 if steady else 0
        if trigger:
            if self.stable < 21:
                raise ValueError("Trigger rejected: need 0.20 s of steady hover")
            self.tick = 0

    def _estimate(self, v, w, t):
        # 悬停附近，用 40 ms 前的请求冲量减去实测动量变化来估计配平差。
        # 起翻时冻结，参考结束半秒后恢复更新。
        momentum = np.array(
            [
                self.cfg.mass * v[2],
                self.cfg.inertia[0] * w[0],
                self.cfg.inertia[1] * w[1],
            ]
        )
        if self.previous is not None and (t <= 0 or t >= DURATION + 0.5):
            self.count += 1
            gain = 1 / max(0.17, self.count * DT) if t <= 0 else 1.2
            residual = self.past[0] * DT - (momentum - self.previous)
            self.trim = np.clip(
                self.trim + gain * (residual - self.trim * DT),
                [-12.0, -2.0, -1.2],
                [12.0, 2.0, 1.2],
            )
        self.previous = momentum

    def step(self, observation, trigger=False, *, age_s=0.0):
        x = np.asarray(observation, dtype=float)
        if (
            x.shape != (17,)
            or not np.isfinite(x).all()
            or not np.isfinite(age_s)
            or age_s < 0
            or abs(np.linalg.norm(x[3:7]) - 1.0) > 1e-4
        ):
            raise ValueError("Invalid simulation state")
        p = x[:3] - self.cfg.start
        rot = Rotation.from_quat(x[[4, 5, 6, 3]])
        v, w, q = x[7:10], x[10:13], x[13:17]
        if self.tick is None:
            self._gate(p, rot, v, w, trigger)
            if trigger:
                # 跳过最初 100 ms 的电机启动瞬态。两段历史都止于触发前一拍。
                self.delay = estimate_delay(
                    self.cfg, list(self.inputs)[10:], list(self.measured)[10:]
                )
            else:
                self.measured.append(x[9:12].copy())
        t = -1.0 if self.tick is None else self.tick * DT
        i = N if self.tick is None else min(N, self.tick)
        self._estimate(v, w, t)
        ref = self.targets[i]
        # 无时间戳时，假设观测占估计总滞后的 40%。用参考增量外推俯仰。
        lag = age_s or 0.4 * self.delay
        theta = reference(t)[0]
        past_theta, past_rate, _ = reference(t - lag)
        delta = lag * w
        delta[1] += theta - past_theta - lag * past_rate
        R = rot.as_matrix() @ Rotation.from_rotvec(delta).as_matrix()
        w = w + [0.0, ref.rate - past_rate, 0.0]
        self.trace = {
            "target_deg": np.degrees(theta),
            "target_rate_rad_s": ref.rate,
            "est_delay_s": self.delay,
            "prediction_s": lag,
            "trim_N": self.trim[0],
            "trim_roll_Nm": self.trim[1],
            "trim_pitch_Nm": self.trim[2],
        }
        alpha = self._attitude(t, ref, R, w)
        force, weight = self._position(t, ref, R, w, p, v, lag)
        angle = (q[0] + q[1]) / 2
        if 0 <= t < DURATION:
            angle += (
                lag
                * (self.targets[i + 1].tilt - self.targets[max(0, i - 1)].tilt)
                / (2 * DT)
            )
        moments = self._moments(angle, w, alpha)
        self.last = self._allocate(t, i, ref, q, angle, force, weight, moments)
        if self.tick is not None:
            self.tick += 1
        return self.last.copy()

    def _attitude(self, t, ref, R, w):
        """跟踪机体旋转矩阵，倒飞附近同样使用局部姿态误差。"""
        rel = R.T @ ref.rotation
        error = Rotation.from_matrix(rel).as_rotvec()
        wr = rel[:, 1] * ref.rate
        # 积分尚未完全显现在观测中的角加速度反馈，减轻延迟引起的重复纠偏。
        # 偏航依赖较慢的倾转机构。快速翻转时降低预测项权重。
        horizon = round(self.delay / DT) if t >= 0 else 5
        horizon = min(8, max(1, horizon))
        predict = DT * np.sum(self.feedback[-horizon:], axis=0)
        predict[2] = DT * sum(f[2] for f in self.feedback)
        if 0 <= t < DURATION:
            predict[:2] *= 0.58
            predict[2] *= 0.45
        if t > DURATION + 0.50:
            fb = [50.0, 60.0, 30.0] * error + [10.0, 11.0, 7.0] * (wr - w - predict)
        else:
            fb = [100.0, 145.0, 39.0] * error + [18.0, 22.0, 8.0] * (wr - w - predict)
        if t < 0:
            self.yaw_trim = np.clip(self.yaw_trim + DT * 9.0 * error[2], -0.3, 0.3)
        self.feedback = [*self.feedback[1:], fb]
        advance = max(0.005, 0.50 * self.delay)
        # 前半圈指令角加速度积分与实际增速之比，近似反映惯量和推力误差。
        # 只缩放后半圈参考角加速度，PD 仍跟踪同一个 360° 目标。
        if self.tick == 0:
            self.initial_rate = w[1]
        if self.tick == N // 2:
            self.brake_scale = np.clip(
                self.spin_integral / max(w[1] - self.initial_rate, 1.0), 0.85, 1.24
            )
        alpha = (
            rel[:, 1] * reference(t + advance)[2] * self.brake_scale
            - np.cross(w, wr)
            + fb
        )
        if 0 <= t < DURATION / 2:
            self.spin_integral += DT * alpha[1]
        self.trace.update(
            brake_scale=self.brake_scale,
            attitude_error_deg=np.degrees(np.linalg.norm(error)),
            alpha_x=alpha[0],
            alpha_y=alpha[1],
            alpha_z=alpha[2],
            yaw_trim_Nm=self.yaw_trim,
        )
        return alpha

    def _moments(self, angle, w, alpha):
        """机体和倾转组件的近似惯量矩阵随一级倾角变化。"""
        c, s = cos(angle), sin(angle)
        inertia = np.array(
            [
                [self.cfg.inertia[0], -self.cfg.product_xy * c, self.cfg.product_xz],
                [
                    -self.cfg.product_xy * c,
                    self.cfg.inertia[1],
                    self.cfg.product_xy * s,
                ],
                [self.cfg.product_xz, self.cfg.product_xy * s, self.cfg.inertia[2]],
            ]
        )
        return inertia @ alpha + np.cross(w, inertia @ w)

    def _position(self, t, ref, R, w, p, v, lag):
        """低推力时减小位置增益，给倒飞段的差动倾转留出行程。"""
        specific = ref.specific
        # 观测来自机身原点。用 r 和 ω×r 转到质心，全程闭环跟踪质心轨迹。
        ep = p + v * lag + R @ self.cfg.cg - self.cfg.cg - ref.position
        ev = (
            v + R @ np.cross(w, self.cfg.cg) - ref.velocity + lag * (specific - GRAVITY)
        )
        weight = min(1.0, max(0.0, (np.linalg.norm(specific) - 0.64 * G) / (0.34 * G)))
        correction = (0.07 + 0.93 * weight) * np.clip(-10 * ep - 5 * ev, -4.0, 4.0)
        if 0 <= t < DURATION:
            self.position_action = correction
        else:
            self.position_action += 0.4 * (correction - self.position_action)
        correction = self.position_action
        effective_mass = self.cfg.mass + self.trim[0] / G
        force = effective_mass * (R.T @ (specific + correction))
        self.trace.update(
            weight=weight,
            pos_error_m=np.linalg.norm(ep),
            speed_error_m_s=np.linalg.norm(ev),
            correction_x=correction[0],
            correction_y=correction[1],
            correction_z=correction[2],
        )
        return force, weight

    def _allocate(self, t, i, ref, q, angle, force, weight, moments):
        """解主桨与尾桨，再分配滚转、偏航和公共倾角。"""
        active = 0 <= t < DURATION
        c, s = cos(angle), sin(angle)
        mx, my, mz = moments
        main, common, side = split(self.cfg, force, my)
        scale = main / self.cfg.hover
        my += self.trim[2] * c * scale
        # 尾桨达到正推上限时削减主桨，优先提供加速前翻所需的净力矩。
        lever = -self.cfg.cg[0] * c + self.cfg.height * s
        limit = (self.cfg.tail * self.cfg.upper[8] - my) / max(0.02, lever)
        main = min(main, max(0.55 * main, limit), self.cfg.upper[4:8].sum())
        raw_tail = (my + main * lever) / self.cfg.tail
        tail = np.clip(raw_tail, self.cfg.lower[8], self.cfg.upper[8])
        request = np.array([main * c + tail - self.cfg.mass * G, mx + self.trim[1], my])
        self.past.append(request)
        if t < 0:
            self.inputs.append(request)
        # 滚转和偏航力矩在当前推力方向的两个正交投影。
        mx += self.cfg.cg[1] * (main * c + tail)
        self.side_angle += 0.7 * (
            (q[2] + q[3]) / 2 - self.cfg.side_zero - self.side_angle
        )
        mz += (
            self.cfg.tail_reaction * tail
            - self.cfg.cg[1] * main * s
            - self.cfg.cg[0] * main * self.side_angle
        )
        diff = (c * mx - s * mz + self.trim[1] * main / self.cfg.hover) / self.cfg.arm
        # 两个共轴桨对各自一增一减，用反扭矩分担偏航反馈。其余交给差动倾转。
        reaction = (
            (0.70 if active else 0.54) * self.cfg.inertia[2] * self.feedback[-1][2]
        )
        capacity = 0.38 * self.cfg.main_reaction * max(0.0, main - abs(diff))
        self.reaction += 0.55 * (np.clip(reaction, -capacity, capacity) - self.reaction)
        yaw_moment = (
            s * mx + c * mz + self.yaw_trim * main / self.cfg.hover - self.reaction
        )
        if active:
            # 舵机前看 60 ms。以倾转组件的合成转速补偿惯量积引起的偏航。
            j = min(i + 6, N)
            future = self.targets[j]
            future_main = future.main
            spin = future.rate + (self.targets[min(j + 1, N)].tilt - future.tilt) / DT

            # 合力按每拍中点计算，倾角指令对齐到拍首。
            common = (
                future.tilt
                - 0.5 * DT * future.rate
                + weight
                * np.clip(common - ref.tilt, -0.38 if i > N // 2 else -0.14, 0.25)
            )
            side *= 0.35 + 0.65 * weight
            yaw_moment += self.cfg.product_xy * (spin**2 - ref.rate**2)
        else:
            future_main = main
        yaw = np.clip(yaw_moment / (self.cfg.arm * max(15.0, future_main)), -0.3, 0.3)
        common = np.clip(common, -0.8, 0.8)
        side = np.clip(side, -0.3, 0.3)
        self.trace.update(
            Mx_Nm=moments[0],
            My_Nm=moments[1],
            Mz_Nm=moments[2],
            main_N=main,
            raw_tail_N=raw_tail,
            diff_N=diff,
            common_rad=common,
            yaw_rad=yaw,
            side_rad=side,
            reaction_Nm=self.reaction,
        )
        return self._commands(main, diff, tail, common, side, yaw)

    def _commands(self, main, diff, tail, common, side, yaw):
        load = self.cfg.load_offset * (main / self.cfg.hover)
        target = np.array(
            [
                common + yaw + load[0],
                common - yaw + load[1],
                self.cfg.trim[2] + side,
                self.cfg.trim[3] + side,
            ]
        )
        u = np.empty(9)
        u[2:4] = np.clip(
            target[2:],
            self.last[2:4] - self.cfg.slew[2:],
            self.last[2:4] + self.cfg.slew[2:],
        )
        # |公共增量| + |差动增量| 约束两侧实际目标的单拍变化。
        # 公共倾转饱和时仍可用 45% 的速度预算作差动。
        delta = target[:2] - self.last[:2]
        bound = 0.93 * min(self.cfg.slew[:2])
        diff_bound = max(0.45 * bound, bound - abs(0.5 * (delta[0] + delta[1])))
        dy = np.clip(0.5 * (delta[0] - delta[1]), -diff_bound, diff_bound)
        dc = np.clip(0.5 * (delta[0] + delta[1]), abs(dy) - bound, bound - abs(dy))
        u[:2] = self.last[:2] + [dc + dy, dc - dy]
        u[4:6], u[6:8] = (main - diff) / 4, (main + diff) / 4
        u[4:8] += (self.reaction / (4 * self.cfg.main_reaction)) * np.array(
            [-1, 1, -1, 1]
        )
        u[8] = tail
        return np.clip(u, self.cfg.lower, self.cfg.upper)
