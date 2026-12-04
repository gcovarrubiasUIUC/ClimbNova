"""Landmark definitions, body-segment model and anthropometric constants.

The pose model (MediaPipe BlazePose GHUM 3D) outputs 33 landmarks. This module
names them, groups them into left/right pairs, defines the derived points used
for climbing analysis (hands, feet, hip centre, centre of mass) and the joint
angles that are reported.
"""
from __future__ import annotations

import numpy as np

LANDMARKS = [
    "nose",
    "left_eye_inner", "left_eye", "left_eye_outer",
    "right_eye_inner", "right_eye", "right_eye_outer",
    "left_ear", "right_ear",
    "mouth_left", "mouth_right",
    "left_shoulder", "right_shoulder",
    "left_elbow", "right_elbow",
    "left_wrist", "right_wrist",
    "left_pinky", "right_pinky",
    "left_index", "right_index",
    "left_thumb", "right_thumb",
    "left_hip", "right_hip",
    "left_knee", "right_knee",
    "left_ankle", "right_ankle",
    "left_heel", "right_heel",
    "left_foot_index", "right_foot_index",
]
N_LANDMARKS = len(LANDMARKS)
IDX = {name: i for i, name in enumerate(LANDMARKS)}

# Left/right pairs, grouped for label-swap correction.
PAIRS_TORSO = [(11, 12), (23, 24), (7, 8), (1, 4), (2, 5), (3, 6), (9, 10)]
PAIRS_ARMS = [(13, 14), (15, 16), (17, 18), (19, 20), (21, 22)]
PAIRS_LEGS = [(25, 26), (27, 28), (29, 30), (31, 32)]
PAIRS_ALL = PAIRS_TORSO + PAIRS_ARMS + PAIRS_LEGS

# Skeleton edges for drawing.
CONNECTIONS = [
    (11, 12), (11, 13), (13, 15), (15, 17), (15, 19), (17, 19), (15, 21),
    (12, 14), (14, 16), (16, 18), (16, 20), (18, 20), (16, 22),
    (11, 23), (12, 24), (23, 24),
    (23, 25), (25, 27), (27, 29), (29, 31), (27, 31),
    (24, 26), (26, 28), (28, 30), (30, 32), (28, 32),
    (0, 7), (0, 8),
]
LEFT_SIDE = {i for i, n in enumerate(LANDMARKS) if n.startswith("left_")}
RIGHT_SIDE = {i for i, n in enumerate(LANDMARKS) if n.startswith("right_")}

# Derived points: name -> landmark indices that are averaged.
DERIVED = {
    "left_hand": [15, 17, 19],
    "right_hand": [16, 18, 20],
    "left_foot": [27, 29, 31],
    "right_foot": [28, 30, 32],
    "hip_center": [23, 24],
    "shoulder_center": [11, 12],
    "head": [7, 8],
}
# "com" (whole-body centre of mass) is added separately from the segment model.
DERIVED_NAMES = list(DERIVED.keys()) + ["com"]
ALL_POINTS = LANDMARKS + DERIVED_NAMES

# The limb end-points that touch holds.
END_EFFECTORS = ["left_hand", "right_hand", "left_foot", "right_foot"]

# Points summarised in the wide per-frame "limbs" table.
KEY_POINTS = [
    "left_hand", "right_hand", "left_foot", "right_foot",
    "left_elbow", "right_elbow", "left_knee", "right_knee",
    "left_shoulder", "right_shoulder", "hip_center", "com",
]

# ---------------------------------------------------------------------------
# Body-segment inertial model (Dempster via Winter, "Biomechanics and Motor
# Control of Human Movement", Table 4.1). mass = fraction of body mass,
# com = centre-of-mass position as a fraction of the proximal->distal length.
# End points may be landmark names or derived-point names.
# ---------------------------------------------------------------------------
SEGMENTS_COM = [
    # name,            proximal,          distal,            mass,   com
    ("head_neck",       "head",            "head",            0.081,  0.0),
    ("trunk",           "shoulder_center", "hip_center",      0.497,  0.50),
    ("left_upper_arm",  "left_shoulder",   "left_elbow",      0.028,  0.436),
    ("right_upper_arm", "right_shoulder",  "right_elbow",     0.028,  0.436),
    ("left_forearm",    "left_elbow",      "left_wrist",      0.016,  0.430),
    ("right_forearm",   "right_elbow",     "right_wrist",     0.016,  0.430),
    ("left_hand",       "left_wrist",      "left_knuckles",   0.006,  0.506),
    ("right_hand",      "right_wrist",     "right_knuckles",  0.006,  0.506),
    ("left_thigh",      "left_hip",        "left_knee",       0.100,  0.433),
    ("right_thigh",     "right_hip",       "right_knee",      0.100,  0.433),
    ("left_shank",      "left_knee",       "left_ankle",      0.0465, 0.433),
    ("right_shank",     "right_knee",      "right_ankle",     0.0465, 0.433),
    ("left_foot",       "left_heel",       "left_foot_index", 0.0145, 0.50),
    ("right_foot",      "right_heel",      "right_foot_index", 0.0145, 0.50),
]
_EXTRA_POINTS = {"left_knuckles": [17, 19], "right_knuckles": [18, 20]}

# Segment lengths as a fraction of standing height (Drillis & Contini 1966,
# reproduced in Winter). Used to convert the climber's height into a
# metres-per-pixel scale. Only long-bone segments are used: their end points
# (joint centres) match the pose model's landmark definitions well.
SEGMENT_LENGTH_FRACTION = {
    "upper_arm": (0.186, [(11, 13), (12, 14)]),
    "forearm": (0.146, [(13, 15), (14, 16)]),
    "thigh": (0.245, [(23, 25), (24, 26)]),
    "shank": (0.246, [(25, 27), (26, 28)]),
}

# Joint angles: name -> (a, vertex, c). Each entry is a landmark / derived
# point name; the angle is measured at the vertex between vertex->a and
# vertex->c, in degrees (180 = fully straight).
JOINT_ANGLES = {
    "left_elbow": ("left_shoulder", "left_elbow", "left_wrist"),
    "right_elbow": ("right_shoulder", "right_elbow", "right_wrist"),
    "left_shoulder": ("left_hip", "left_shoulder", "left_elbow"),
    "right_shoulder": ("right_hip", "right_shoulder", "right_elbow"),
    "left_hip": ("left_shoulder", "left_hip", "left_knee"),
    "right_hip": ("right_shoulder", "right_hip", "right_knee"),
    "left_knee": ("left_hip", "left_knee", "left_ankle"),
    "right_knee": ("right_hip", "right_knee", "right_ankle"),
    "left_ankle": ("left_knee", "left_ankle", "left_foot_index"),
    "right_ankle": ("right_knee", "right_ankle", "right_foot_index"),
    "left_wrist": ("left_elbow", "left_wrist", "left_knuckles"),
    "right_wrist": ("right_elbow", "right_wrist", "right_knuckles"),
}


def point_names() -> list[str]:
    return list(ALL_POINTS)


def derive_points(pos: np.ndarray) -> dict[str, np.ndarray]:
    """Return a dict of every named point -> (T, D) array.

    ``pos`` is (T, 33, D). Derived points are means of their member
    landmarks; NaN propagates if any member is missing.
    """
    out = {name: pos[:, i] for i, name in enumerate(LANDMARKS)}
    for name, members in {**DERIVED, **_EXTRA_POINTS}.items():
        out[name] = pos[:, members].mean(axis=1)
    return out


def center_of_mass(points: dict[str, np.ndarray]) -> np.ndarray:
    """Whole-body centre of mass from the 14-segment model. (T, D)."""
    total = None
    for _name, prox, dist, mass, com in SEGMENTS_COM:
        p = points[prox]
        d = points[dist]
        seg_com = p + com * (d - p)
        total = mass * seg_com if total is None else total + mass * seg_com
    return total


def all_points(pos: np.ndarray) -> dict[str, np.ndarray]:
    """Landmarks + derived points + centre of mass, each (T, D)."""
    pts = derive_points(pos)
    pts["com"] = center_of_mass(pts)
    return pts
