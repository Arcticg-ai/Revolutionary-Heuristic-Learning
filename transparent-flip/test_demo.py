"""Algorithm and scoring tests with unit-valued stubs. No vehicle files required."""

import unittest
from dataclasses import replace

import numpy as np

from control import (
    DT,
    DURATION,
    GRAVITY,
    N,
    Parameters,
    TransparentFlip,
    estimate_delay,
    reference,
    trajectory,
)
from experiment import audit, motor_gain, observe, paired_cases, sensor_noise


def stub():
    """Deliberately artificial inputs for exercising the interface only."""
    return Parameters(
        mass=1,
        inertia=np.ones(3),
        product_xy=0,
        product_xz=0,
        cg=np.zeros(3),
        arm=1,
        tail=1,
        height=0,
        main_reaction=1,
        tail_reaction=1,
        side_zero=0,
        load_offset=np.zeros(2),
        trim=np.r_[np.zeros(4), np.ones(4), 0],
        lower=-np.ones(9),
        upper=10 * np.ones(9),
        slew=np.full(4, 0.1),
        start=np.array([0, 0, 1]),
    )


def ideal(cfg):
    """Construct an ideal kinematic reference, independent of the control law."""
    t = np.arange(-100, 501) * DT
    theta, rate, _ = np.array([reference(k) for k in t]).T
    truth = np.zeros((len(t), 21))
    truth[:, :3] = cfg.start
    truth[:, 3] = np.cos(theta / 2)
    truth[:, 5] = np.sin(theta / 2)
    truth[:, 11] = rate
    return truth, np.tile(cfg.trim, (len(t), 1))


class ControllerTests(unittest.TestCase):
    def test_reference(self):
        p, v, a = trajectory()
        np.testing.assert_allclose((a[:-1] - GRAVITY).sum(axis=0) * DT, 0, atol=1e-10)
        np.testing.assert_allclose([p[-1], v[-1]], 0, atol=1e-10)
        self.assertAlmostEqual(reference(DURATION / 2)[0], np.pi)
        self.assertAlmostEqual(reference(DURATION)[0], 2 * np.pi)

    def test_parameter_contract(self):
        with self.assertRaises(ValueError):
            replace(stub(), tail=0)
        with self.assertRaises(ValueError):
            replace(stub(), lower=np.zeros(8))
        with self.assertRaises(ValueError):
            stub().inertia[0] = 10

    def test_hover_gate_and_limits(self):
        cfg = stub()
        ctrl = TransparentFlip(cfg)
        x, _ = ideal(cfg)
        with self.assertRaisesRegex(ValueError, "Trigger rejected"):
            ctrl.step(x[0, :17], True)
        ctrl = TransparentFlip(cfg)
        prev = cfg.trim
        for i, row in enumerate(x):
            u = ctrl.step(row[:17], trigger=i >= 100)
            self.assertTrue(np.all((cfg.lower <= u) & (u <= cfg.upper)))
            self.assertTrue(np.all(abs(u[:4] - prev[:4]) <= cfg.slew + 1e-9))
            prev = u
        self.assertEqual(ctrl.tick, 501)
        self.assertAlmostEqual(ctrl.trace["target_deg"], 360)

    def test_braking_uses_measured_rate(self):
        cfg = stub()
        a, b = TransparentFlip(cfg), TransparentFlip(cfg)
        x, _ = ideal(cfg)
        for i, row in enumerate(x[: 101 + N // 2]):
            a.step(row[:17], i == 100)
            sample = row[:17].copy()
            if i == 100 + N // 2:
                sample[11] -= 1
            b.step(sample, i == 100)
        self.assertGreater(b.brake_scale, a.brake_scale)

    def test_static_reading_does_not_invent_latency(self):
        self.assertEqual(
            estimate_delay(stub(), np.full((90, 3), 1e-13), np.zeros((90, 3))), 0
        )

    def test_delay_estimate(self):
        inputs = np.random.default_rng(8).normal(size=(90, 3))
        for lag in (0, 3, 9):
            output = (
                np.vstack([np.zeros((lag + 1, 3)), inputs])[: len(inputs)].cumsum(
                    axis=0
                )
                * DT
            )
            self.assertAlmostEqual(estimate_delay(stub(), inputs, output), lag * DT)

    def test_paired_conditions_and_latency(self):
        pair = paired_cases(41, 9)
        a, b = pair["medium"], pair["varying"]
        self.assertEqual(a, {k: v for k, v in b.items() if k != "derate"})
        np.testing.assert_equal(motor_gain(b, 0), np.ones(5))
        np.testing.assert_allclose(motor_gain(b, 5), b["derate"]["end_gain"])
        frames, _ = ideal(stub())
        noises = sensor_noise(a, len(frames))
        past = observe(frames[:110], noises, 0)
        later = observe(frames[:113], noises, 3)
        np.testing.assert_equal(past, later)

    def test_full_audit(self):
        cfg = stub()
        x, u = ideal(cfg)
        self.assertTrue(audit(x, u, cfg)["passed"])
        self.assertEqual(audit(x[:101], u[:100], cfg)["failed"], ["trigger"])
        x[200, 17] = cfg.slew[0] / DT + 0.01
        self.assertEqual(audit(x, u, cfg)["failed"], ["joints"])
        x[200, 17] = 0
        x[-1, 7] = 1
        self.assertEqual(audit(x, u, cfg)["failed"], ["recovery"])

    def test_hover_cannot_earn_a_turn(self):
        cfg = stub()
        x, u = ideal(cfg)
        r = audit(np.tile(x[0], (len(x), 1)), u, cfg)
        self.assertIn("one_front_flip", r["failed"])
        self.assertIn("inverted", r["failed"])


if __name__ == "__main__":
    unittest.main()
