import unittest
from types import SimpleNamespace

import numpy as np

from analyze_climbsight import efficiency_metrics, path_efficiency


def track(xy):
    n = len(xy)
    return SimpleNamespace(
        points={"com": np.array(xy, dtype=float)},
        calib={"climber_height_m": 1.0},
        confidence={"com": np.ones(n)},
        config=SimpleNamespace(min_confidence=0.4),
        detected=np.ones(n, dtype=bool),
        t=np.arange(n) / 10,
    )


class PathEfficiencyTests(unittest.TestCase):
    def test_straight_ascent_and_detour(self):
        ascent = np.column_stack((np.zeros(21), np.linspace(0, 1, 21)))
        self.assertAlmostEqual(path_efficiency(track(ascent)), 1.0)
        # Travel half a unit sideways first, then half a unit up.
        detour = np.vstack((np.column_stack((np.linspace(0, .5, 11), np.zeros(11))),
                            np.column_stack((np.full(10, .5), np.linspace(.05, .5, 10)))))
        self.assertAlmostEqual(path_efficiency(track(detour)), np.sqrt(.5))

    def test_stationary_missing_and_jumping_tracks(self):
        self.assertIsNone(path_efficiency(track(np.zeros((21, 2)))))
        ascent = track(np.column_stack((np.zeros(21), np.linspace(0, 1, 21))))
        ascent.detected[:8] = False
        self.assertIsNone(path_efficiency(ascent))
        ascent.detected[:] = True
        ascent.points["com"][10, 0] = 10
        self.assertIsNone(path_efficiency(ascent))

    def test_tracking_gap_only_scores_longest_continuous_section(self):
        ascent = track(np.column_stack((np.zeros(70), np.arange(70) * .015)))
        ascent.detected[25:35] = False
        full, section = efficiency_metrics(ascent)
        self.assertIsNone(full)
        self.assertAlmostEqual(section["ratio"], 1)
        self.assertEqual((section["startSec"], section["endSec"]), (3.5, 6.9))

    def test_short_sections_and_stationary_tracks_remain_unrated(self):
        movement = track(np.column_stack((np.zeros(30), np.arange(30) * .02)))
        movement.detected[13:19] = False
        self.assertEqual(efficiency_metrics(movement), (None, None))
        self.assertEqual(efficiency_metrics(track(np.zeros((45, 2)))), (None, None))
