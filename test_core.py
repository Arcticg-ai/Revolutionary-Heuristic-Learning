"""Unit tests and a small example with six ideal, independent command channels."""

import unittest
from dataclasses import replace

import numpy as np
from numpy.testing import assert_allclose

from hover_core import Schedule, Tracker, lead, lqi, rotations


def sample_plan():
    # Simple gains for checking signs and units, not a vehicle configuration.
    eye = np.eye(6)
    gains = np.hstack((eye, 2 * eye, eye, eye / 2))
    return Schedule(
        dt=0.1,
        reference=np.eye(3)[None],
        feedforward=np.zeros((1, 6)),
        gains=gains[None],
        position=np.zeros(3),
        offset=np.zeros((1, 3)),
        decay=np.full(6, 0.5),
        cap=np.full(6, 0.05),
    )


def clip(index, raw, last, compensation):
    return np.clip(raw, -1, 1)


class DesignTests(unittest.TestCase):
    def test_rotations(self):
        path = rotations([0, 1, 0, 0], 17)
        assert_allclose(path[0], np.eye(3))
        assert_allclose(path[-1], np.diag([1, -1, -1]), atol=1e-12)
        assert_allclose(np.linalg.det(path), 1)
        assert_allclose(path, rotations([0, -1, 0, 0], 17), atol=1e-12)
        with self.assertRaises(ValueError):
            rotations([0] * 4, 2)

    def test_scalar_riccati(self):
        a = np.ones((4, 1, 1))
        gain = lqi(a, [[1]], [[1]], [[1]])
        assert_allclose(gain, (np.sqrt(5) - 1) / 2)
        r = np.ones_like(a)
        r[0] *= 4
        scheduled = lqi(a, [[1]], [[1]], r)
        self.assertLess(scheduled[0, 0, 0], gain[0, 0, 0])
        assert_allclose(scheduled[1:], gain[1:])
        with self.assertRaises(ValueError):
            lqi(a, [[np.nan]], [[1]], [[1]])

    def test_lead_and_terminal_hold(self):
        assert_allclose(lead([[0], [1], [2]], [0.5], 1), [[0.5], [1.5], [2]])
        assert_allclose(lead([[7, 8]], 1, 1), [[7, 8]])
        with self.assertRaises(ValueError):
            lead([[1]], -1, 1)


class TrackingTests(unittest.TestCase):
    def setUp(self):
        self.plan = sample_plan()
        self.level = np.r_[np.zeros(3), 1.0, np.zeros(9)]

    def tracker(self, **kwargs):
        return Tracker(self.plan, np.zeros(6), clip, **kwargs)

    def test_hold_and_memory(self):
        c = self.tracker()
        assert_allclose(c.step(self.level), 0)
        self.level[0] = 0.1
        for _ in range(20):
            u = c.step(self.level)
            assert_allclose(sum(c.trace.values()), u, atol=1e-14)
        self.assertAlmostEqual(c.bias[0], self.plan.cap[0])
        self.assertLess(c.estimated[0], 0)
        self.assertGreater(c.trace["actuator"][0], 0)
        self.assertEqual(c.tick, 21)

    def test_terms_and_clipping(self):
        c = self.tracker(compensate=lambda index, est: np.full(6, 0.1))
        self.level[2] = 2
        self.level[7] = 0.25
        u = c.step(self.level)
        self.assertEqual(u[2], -1)
        self.assertAlmostEqual(c.trace["integral"][2], -0.05)
        self.assertAlmostEqual(c.trace["rate"][0], -0.25)
        self.assertAlmostEqual(c.trace["limits"][2], 2.95)
        self.assertEqual(len(c.trace), 7)
        assert_allclose(sum(c.trace.values()), u, atol=1e-13)
        u[:] = np.nan
        self.assertTrue(np.isfinite(c.last).all())

    def test_quaternion_sign_and_integral_switch(self):
        self.level[3:7] = [0, 1, 0, 0]
        c = self.tracker(integral=False)
        first = c.step(self.level)
        self.level[3:7] *= -1
        assert_allclose(first, self.tracker(integral=False).step(self.level))
        assert_allclose(c.trace["integral"], 0)
        self.assertAlmostEqual(abs(c.trace["pose"][3]), 2 * np.pi)

    def test_reference_coordinates(self):
        quarter_turn = rotations([0, 0, 0, 1], 3)[1:2]
        plan = replace(self.plan, reference=quarter_turn)
        self.level[3:7] = [2**-0.5, 0, 0, 2**-0.5]
        self.level[0] = 0.25
        c = Tracker(plan, np.zeros(6), clip, integral=False)
        assert_allclose(c.step(self.level), [0, 0.5, 0, 0, 0, 0], atol=1e-14)

    def test_invalid_data_preserves_state(self):
        c = self.tracker()
        for invalid in [np.zeros(13), np.zeros(12), self.level * np.nan]:
            with self.assertRaises(ValueError):
                c.step(invalid)
        c.project = lambda *args: np.full(6, np.inf)
        with self.assertRaises(ValueError):
            c.step(self.level)
        self.assertEqual(c.tick, 0)
        self.assertIsNone(c.trace)
        assert_allclose(c.bias, 0)
        with self.assertRaises(ValueError):
            replace(self.plan, reference=-np.eye(3)[None])


if __name__ == "__main__":
    unittest.main()
