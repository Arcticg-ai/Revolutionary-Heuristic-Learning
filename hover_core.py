"""Model-independent SO(3) tracking, finite-horizon LQI and control accounting.

The caller supplies a feasible reference and actuator adapter. This module has
no plant, geometry, actuator allocation, stored trajectories or I/O drivers.
"""

from dataclasses import dataclass

import numpy as np
from scipy.linalg import solve_discrete_are
from scipy.spatial.transform import Rotation


def rotations(target_wxyz, samples):
    """Smooth shortest arc from level. A platform can supply a constrained path."""
    q = np.asarray(target_wxyz, dtype=float)
    if q.shape != (4,) or not np.isclose(np.linalg.norm(q), 1.0, atol=1e-6, rtol=0):
        raise ValueError("Expected one unit quaternion in wxyz order")
    if not isinstance(samples, (int, np.integer)) or samples < 2:
        raise ValueError("At least two reference samples required")
    arc = Rotation.from_quat(np.roll(q, -1)).as_rotvec()
    s = np.linspace(0, 1, samples)
    return Rotation.from_rotvec((s * s * (3 - 2 * s))[:, None] * arc).as_matrix()


def lqi(dynamics, inputs, penalty, effort):
    """Backward Riccati recursion with the stationary solution at the final pose."""
    a = np.asarray(dynamics, dtype=float)
    if a.ndim != 3 or not a.size or a.shape[1] != a.shape[2]:
        raise ValueError("Expected an array of square state transition matrices")
    n, d, _ = a.shape
    b = np.asarray(inputs, dtype=float)
    if b.ndim not in (2, 3) or b.shape[-2] != d or not b.size:
        raise ValueError("Expected input matrices of shape (D, M) or (N, D, M)")
    m = b.shape[-1]
    b = np.broadcast_to(b, (n, d, m))
    q = np.broadcast_to(penalty, (n, d, d))
    r = np.broadcast_to(effort, (n, m, m))
    for values in (a, b, q, r):
        if not np.isfinite(values).all():
            raise ValueError("Non-finite design data")
    p = solve_discrete_are(a[-1], b[-1], q[-1], r[-1])
    gains = np.empty((n, m, d))
    for i in reversed(range(n)):
        pa = p @ a[i]
        gains[i] = np.linalg.solve(r[i] + b[i].T @ p @ b[i], b[i].T @ pa)
        p = q[i] + (a[i] - b[i] @ gains[i]).T @ pa
        p = (p + p.T) / 2
    return gains


def lead(trim, lag, dt):
    """Rate lead on the trim sequence, with a stationary terminal sample."""
    trim = np.asarray(trim, dtype=float)
    if not np.isfinite(dt) or dt <= 0 or trim.ndim != 2 or not trim.size:
        raise ValueError("Invalid time base or trim shape")
    lag = np.broadcast_to(np.asarray(lag, dtype=float), (trim.shape[1],))
    if not np.isfinite(trim).all() or not np.isfinite(lag).all() or np.any(lag < 0):
        raise ValueError("Expected finite trim and nonnegative lag times")
    if len(trim) == 1:
        return trim.copy()
    ff = trim + np.gradient(trim, dt, axis=0) * lag
    ff[-1] = trim[-1]
    return ff


@dataclass(frozen=True)
class Schedule:
    """Time-varying plan. Rates and offsets are expressed in reference axes."""

    dt: float
    reference: np.ndarray  # (N,3,3), reference to world
    feedforward: np.ndarray  # (N,M)
    gains: np.ndarray  # (N,M,18+M)
    position: np.ndarray  # (3,), fixed point
    offset: np.ndarray  # (N,3), origin to tracking point
    decay: np.ndarray  # (M,), first-order actuator memory
    cap: np.ndarray  # (6,), absolute integral bounds

    def __post_init__(self):
        n, m = self.feedforward.shape
        if n < 1 or m < 1 or not np.isfinite(self.dt) or self.dt <= 0:
            raise ValueError("Empty or invalid schedule")
        for a, shape in [
            (self.reference, (n, 3, 3)),
            (self.feedforward, (n, m)),
            (self.gains, (n, m, 18 + m)),
            (self.position, (3,)),
            (self.offset, (n, 3)),
            (self.decay, (m,)),
            (self.cap, (6,)),
        ]:
            if a.shape != shape or not np.isfinite(a).all():
                raise ValueError(f"Expected finite data of shape {shape}")
        if np.any(self.cap < 0) or np.any((self.decay < 0) | (self.decay >= 1)):
            raise ValueError("Invalid integral bounds or memory factors")
        r = self.reference
        if not np.allclose(
            r.swapaxes(1, 2) @ r, np.eye(3), rtol=0, atol=1e-6
        ) or np.any(np.linalg.det(r) < 0):
            raise ValueError("Invalid reference rotation")


class Tracker:
    """Causal controller. One call per measurement, then hold the final pose.

    compensate(index, actuator_estimate) returns additive load compensation.
    project(index, raw, last, compensation) implements external actuator limits.
    """

    def __init__(
        self,
        plan,
        initial,
        project,
        compensate=None,
        *,
        integral=True,
        smoothing=(0.24, 0.55, 0.70),
    ):
        self.plan = plan
        self.last = np.array(initial, dtype=float)
        self.project = project
        self.compensate = compensate
        self.integral = integral
        self.smoothing = np.asarray(smoothing)
        if (
            self.smoothing.shape != (3,)
            or not ((self.smoothing > 0) & (self.smoothing <= 1)).all()
        ):
            raise ValueError("Expected three filter coefficients in (0,1]")
        if self.last.shape != plan.decay.shape or not np.isfinite(self.last).all():
            raise ValueError("Invalid initial action")
        self.bias = np.zeros(6)
        self.estimated = np.zeros_like(self.last)
        self.tick = 0
        self.filtered = None
        self.trace = None
        r = plan.reference
        self.rate = np.zeros((len(r), 3))
        if len(r) > 1:
            diff = (
                Rotation.from_matrix(r[:-1].swapaxes(1, 2) @ r[1:]).as_rotvec()
                / plan.dt
            )
            self.rate[:-1] += diff / 2
            self.rate[1:] += diff / 2
            self.rate[-1] = 0

    def step(self, observation):
        x = np.asarray(observation, dtype=float)
        if (
            x.shape != (13,)
            or not np.isfinite(x).all()
            or abs(np.linalg.norm(x[3:7]) - 1) > 1e-4
        ):
            raise ValueError(
                "Expected position, unit wxyz, world velocity and body rates"
            )
        p = self.plan
        i = min(self.tick, len(p.reference) - 1)
        d = p.reference[i]
        rel = d.T @ Rotation.from_quat(x[[4, 5, 6, 3]]).as_matrix()
        xyz = d.T @ (x[:3] - p.position) + (rel - np.eye(3)) @ p.offset[i]
        omega = rel @ x[10:] - self.rate[i]
        velocity = d.T @ x[7:10] - np.cross(p.offset[i], omega)
        error = np.r_[xyz, Rotation.from_matrix(rel).as_rotvec()]
        bias = self.bias.copy()
        if self.filtered is not None:
            old = p.reference[min(self.tick - 1, len(p.reference) - 1)]
            transport = old.T @ d if self.tick < len(p.reference) else np.eye(3)
            prior = self.filtered.reshape(4, 3) @ transport
            h, v, w = self.smoothing
            error = h * error + (1 - h) * (prior[:2] + p.dt * prior[2:]).ravel()
            velocity = v * velocity + (1 - v) * prior[2]
            omega = w * omega + (1 - w) * prior[3]
            bias = (bias.reshape(2, 3) @ transport).ravel()
        if self.integral:
            bias = np.clip(bias + p.dt * error, -p.cap, p.cap)
        else:
            bias.fill(0)
        current = np.r_[error, velocity, omega]
        state = np.r_[bias, current, self.estimated]
        k = p.gains[i]
        ff = p.feedforward[i]
        correction = np.zeros_like(ff)
        if self.compensate is not None:
            correction = np.asarray(
                self.compensate(i, self.estimated.copy()), dtype=float
            )
            if correction.shape != ff.shape or not np.isfinite(correction).all():
                raise ValueError("Invalid compensation")
        raw = ff + (-k @ state + correction)
        u = np.asarray(
            self.project(i, raw.copy(), self.last.copy(), correction.copy()),
            dtype=float,
        )
        if u.shape != ff.shape or not np.isfinite(u).all():
            raise ValueError("Invalid projected command")
        self.trace = {
            "feedforward": ff.copy(),
            "integral": -k[:, :6] @ bias,
            "pose": -k[:, 6:12] @ error,
            "rate": -k[:, 12:18] @ current[6:],
            "actuator": -k[:, 18:] @ self.estimated,
            "load": correction,
            "limits": u - raw,
        }
        self.estimated = p.decay * self.estimated + (1 - p.decay) * (
            u - ff - correction
        )
        self.last = u.copy()
        self.filtered = current
        self.bias = bias
        self.tick += 1
        return u.copy()
