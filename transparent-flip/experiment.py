"""Plant-side stress cases, sensor perturbations and independent truth checks.

The caller owns the dynamics and nominal parameters. No simulator is imported.
"""

import numpy as np
from scipy.spatial.transform import Rotation

from control import DT, DURATION, reference


def draw(seed, index, scale):
    """Scale the same underlying random draw to light, medium or heavy stress."""
    rng = np.random.default_rng([seed, index])

    def symmetric(half_range, size=None):
        return rng.uniform(-half_range, half_range, size) * scale

    def direction(dim):
        v = rng.normal(size=dim)
        return v / np.linalg.norm(v)

    horizontal = direction(2) * rng.uniform(0.5, 3.0) * scale
    external = {
        "pulses": [
            {
                "start": rng.uniform(0, 0.55),
                "duration": rng.uniform(0.4, 1.2),
                "force": [*horizontal, 0.0],
            },
            {
                "start": rng.uniform(0.08, 1.05),
                "duration": rng.uniform(0.06, 0.16),
                "force": (direction(3) * rng.uniform(2, 10) * scale).tolist(),
                "torque": (direction(3) * rng.uniform(0.12, 0.9) * scale).tolist(),
            },
        ]
    }
    body = {
        "mass_scale": 1.0 + symmetric(0.04),
        "inertia_scale": 1.0 + symmetric(0.15),
        "com_m": symmetric(0.005, 3).tolist(),
    }
    thrust = {"thrust_scale": (1.0 + symmetric(0.05, 5)).tolist()}
    # Scale excess motor lag above 1 / 2 ms. One servo hold period is 20 ms.
    up = 0.001 + rng.uniform(0.003, 0.015) * scale
    servo_lag = rng.random() < 0.5
    actuator = {
        "servo_scale": (1.0 + symmetric(0.15, 4)).tolist(),
        "lag": [up, 2 * up],
        "servo_lag": servo_lag and scale >= 1,
    }
    sigma = np.array([0.005, np.deg2rad(0.15), 0.012, 0.012, np.deg2rad(0.2)])
    noise = {
        "noise_std": (sigma * rng.uniform(0.5, 1.5) * scale).tolist(),
        "noise_seed": int(rng.integers(2**32)),
    }
    delay = {"delay_ticks": int(rng.integers(0, int(2 * scale) + 1))}
    return {
        "external": external,
        "body": body,
        "thrust": thrust,
        "actuator": actuator,
        "noise": noise,
        "delay": delay,
    }


def paired_cases(seed, index):
    """Draw matching light / medium / varying / heavy cases for one index."""

    def make(scale):
        return {
            key: value
            for part in draw(seed, index, scale).values()
            for key, value in part.items()
        }

    medium = make(1.0)
    rng = np.random.default_rng([seed, index, 91])
    change = {
        "start": rng.uniform(0.12, 0.86),
        "duration": rng.uniform(0.05, 0.35),
        "end_gain": rng.uniform(0.90, 0.98, 5).tolist(),
    }
    return {
        "light": make(0.5),
        "medium": medium,
        "varying": {**medium, "derate": change},
        "heavy": make(2.0),
    }


def motor_gain(case, t):
    """Hidden drive gain. Factor on requested thrust before the simulated motor lag."""
    if "derate" not in case:
        return np.ones(5)
    event = case["derate"]
    fraction = min(1.0, max(0.0, (t - event["start"]) / event["duration"]))
    return 1.0 + fraction * (np.asarray(event["end_gain"]) - 1.0)


def sensor_noise(case, n):
    """Sample noise before delay, once per source frame."""
    sigma = np.repeat(case["noise_std"], [3, 3, 3, 3, 4])
    return np.random.default_rng(case["noise_seed"]).normal(size=(n, 16)) * sigma


def observe(history, noise, delay_ticks):
    """Obtain a delayed reading without disclosing the latency to the policy."""
    if delay_ticks < 0 or not len(history):
        raise ValueError("Expected a nonempty history and causal delay")
    k = max(0, len(history) - 1 - delay_ticks)
    x = np.array(history[k][:17], dtype=float, copy=True)
    e = noise[k]
    x[:3] += e[:3]
    rot = Rotation.from_quat(x[[4, 5, 6, 3]]) * Rotation.from_rotvec(e[3:6])
    x[3:7] = rot.as_quat()[[3, 0, 1, 2]]
    x[7:] += e[6:]
    return x


def audit(truth, commands, cfg):
    """Evaluate a 100 Hz run from -1 to +5 s. A refused trigger is a failure.

    truth columns: position, wxyz, world velocity, body rate, angles, joint rates.
    commands are the original nine requests before applying hidden motor gain.
    """
    x, u = np.asarray(truth), np.asarray(commands)
    if x.shape == (101, 21) and u.shape == (100, 9):
        return {"passed": False, "failed": ["trigger"]}
    if x.shape != (601, 21) or u.shape != (601, 9):
        raise ValueError("Expected the complete truth and command history")
    if not np.isfinite(x).all() or not np.isfinite(u).all():
        raise ValueError("Non-finite trajectory")
    if np.max(np.abs(np.linalg.norm(x[:, 3:7], axis=1) - 1)) > 1e-5:
        raise ValueError("Invalid orientation")
    t = np.arange(-100, 501) * DT
    rot = Rotation.from_quat(x[:, [4, 5, 6, 3]])
    r = rot.as_matrix()
    target = Rotation.from_rotvec([[0, reference(s)[0], 0] for s in t])
    error = np.rad2deg((rot.inv() * target).magnitude())
    displacement = np.linalg.norm(x[:, :3] - cfg.start, axis=1)
    steady = (
        (displacement <= 0.05)
        & (np.degrees(rot.magnitude()) <= 2)
        & (np.linalg.norm(x[:, 7:10], axis=1) <= 0.10)
        & (np.linalg.norm(x[:, 10:13], axis=1) <= 0.15)
    )
    sustained = np.logical_and.accumulate(steady[::-1])[::-1]
    settled = np.flatnonzero((t >= DURATION) & (t <= 4.50) & sustained)
    pitch = np.degrees(np.unwrap(np.arctan2(-r[:, 2, 0], r[:, 0, 0])))[100:]
    turn = pitch[-1] - pitch[0]
    gyro = np.degrees(0.5 * DT * (x[100:-1, 11] + x[101:, 11]).sum())
    reverse = -np.minimum(np.diff(pitch), 0).sum()
    inv = np.argmin(r[:, 2, 2])
    checks = {
        "hover": steady[80:101].all(),
        "one_front_flip": abs(turn - 360) <= 5
        and abs(gyro - 360) <= 10
        and reverse <= 5,
        "inverted": r[inv, 2, 2] <= -np.cos(np.deg2rad(10)) and 0 < t[inv] < DURATION,
        "on_axis": r[100:, 1, 1].min() >= np.cos(np.deg2rad(15)),
        "tracking": error[100:].max() <= 15,
        "envelope": x[:, 2].min() >= 0.85 and displacement.max() <= 1,
        "commands": (u >= cfg.lower - 1e-8).all()
        and (u <= cfg.upper + 1e-8).all()
        and (np.abs(np.diff(u[:, :4], axis=0)) <= cfg.slew + 1e-8).all(),
        "joints": (x[:, 13:17] >= cfg.lower[:4] - 1e-6).all()
        and (x[:, 13:17] <= cfg.upper[:4] + 1e-6).all()
        and (np.abs(x[:, 17:21]) <= cfg.slew / DT + 1e-6).all(),
        "recovery": len(settled) > 0,
    }
    return {
        "passed": all(checks.values()),
        "failed": [name for name, ok in checks.items() if not ok],
        "turn_deg": float(turn),
        "peak_tracking_deg": float(error[100:].max()),
        "settle_s": float(t[settled[0]]) if len(settled) else None,
    }
