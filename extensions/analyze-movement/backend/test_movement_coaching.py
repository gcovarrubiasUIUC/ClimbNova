import unittest

from movement_coaching import placement_suggestions


def move(limb, start, dx, dy, confidence=0.9):
    return dict(limb=limb, start_s=start, end_s=start+1, duration_s=1,
                dX=dx, dY=dy, dZ=0, distance_m=(dx**2+dy**2)**0.5,
                confidence=confidence, occluded_frac=0, path_length_m=0.5)


class PlacementTests(unittest.TestCase):
    def test_direction_timing_reposition_and_unreliable_moves(self):
        moves = [move("left_foot", 1, .4, .4), move("right_hand", 2, -.4, .45),
                 move("left_foot", 3, .2, 0), move("right_foot", 4, .5, .2, .25)]
        cues = placement_suggestions(moves, 1.7, .95)
        self.assertEqual([c["limb"] for c in cues], ["right_hand", "left_foot"])
        self.assertIn("above and to the left", cues[0]["observation"])
        self.assertEqual(cues[1]["startSec"], 3)
        self.assertIn("1.0 s", cues[1]["observation"])
        self.assertIn("second position", cues[1]["suggestion"])
        self.assertEqual(placement_suggestions(moves, 1.7, .3), [])
