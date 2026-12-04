"""Kinematics: velocities, accelerations, motion direction, joint angles."""
from __future__ import annotations

import warnings

import numpy as np

from .skeleton import JOINT_ANGLES

MIN_DIRECTION_SPEED = 0.20  # m/s; below this the direction of motion is undefined (NaN)


def _runs(mask: np.ndarray):
    edges = np.diff(np.concatenate([[0], mask.astype(int), [0]]))
    return list(zip(np.where(edges == 1)[0], np.where(edges == -1)[0]))


def time_derivative(x: np.ndarray, t: np.ndarray) -> np.ndarray:
    """d/dt along axis 0. Central differences inside each run of valid samples,
    one-sided at the ends of a run; NaN where no estimate is possible."""
    shp = x.shape
    x2 = x.reshape(shp[0], -1)
    out = np.full_like(x2, np.nan, dtype=float)
    for j in range(x2.shape[1]):
        col = x2[:, j]
        for s, e in _runs(np.isfinite(col)):
            if e - s >= 2:
                out[s:e, j] = np.gradient(col[s:e], t[s:e])
    return out.reshape(shp)


def point_kinematics(pos: np.ndarray, t: np.ndarray) -> dict:
    """pos (T,3) in metres -> dictionary of kinematic series."""
    vel = time_derivative(pos, t)
    acc = time_derivative(vel, t)
    speed = np.linalg.norm(vel, axis=1)
    speed_xy = np.linalg.norm(vel[:, :2], axis=1)
    with np.errstate(invalid="ignore"):
        heading = np.where(speed_xy >= MIN_DIRECTION_SPEED,
                           np.degrees(np.arctan2(vel[:, 1], vel[:, 0])), np.nan)
        elevation = np.where(speed >= MIN_DIRECTION_SPEED,
                             np.degrees(np.arctan2(vel[:, 2], speed_xy)), np.nan)
    step = np.vstack([np.full((1, 3), np.nan), np.diff(pos, axis=0)])
    step_len = np.linalg.norm(step, axis=1)
    path = np.nancumsum(np.nan_to_num(step_len, nan=0.0))
    first = np.where(np.isfinite(pos).all(axis=1))[0]
    disp = pos - pos[first[0]] if len(first) else pos * np.nan
    return {
        "pos": pos, "vel": vel, "acc": acc,
        "speed": speed, "speed_xy": speed_xy, "accel": np.linalg.norm(acc, axis=1),
        "heading_deg": heading, "elevation_deg": elevation,
        "step": step, "path_length": path, "disp_from_start": disp,
    }


def angle_at(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Angle ABC in degrees for (T,3) arrays."""
    u, v = a - b, c - b
    with np.errstate(invalid="ignore", divide="ignore"):
        cos = np.sum(u * v, axis=1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1))
    return np.degrees(np.arccos(np.clip(cos, -1.0, 1.0)))


def joint_angles(points: dict, t: np.ndarray) -> dict:
    out = {}
    for name, (a, b, c) in JOINT_ANGLES.items():
        ang = angle_at(points[a], points[b], points[c])
        out[name] = ang
        out[name + "_vel"] = time_derivative(ang, t)
    return out


def body_measures(points: dict, t: np.ndarray) -> dict:
    """Whole-body orientation and reach measures (degrees / ratios)."""
    P = points
    torso = P["shoulder_center"] - P["hip_center"]
    hip_line = P["right_hip"] - P["left_hip"]
    sh_line = P["right_shoulder"] - P["left_shoulder"]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        out = {
            # 0 = upright; + = shoulders to the right of the hips
            "torso_lean": np.degrees(np.arctan2(torso[:, 0], torso[:, 1])),
            # + = shoulders further from the wall than the hips (leaning out)
            "torso_pitch": np.degrees(np.arctan2(torso[:, 2], np.hypot(torso[:, 0], torso[:, 1]))),
            # 0 = square to the wall; + = right hip turned in towards the wall
            "hip_turn": np.degrees(np.arctan2(-hip_line[:, 2], hip_line[:, 0])),
            "shoulder_turn": np.degrees(np.arctan2(-sh_line[:, 2], sh_line[:, 0])),
            # angle between the thighs (frog / turn-out)
            "hip_spread": angle_at(P["left_knee"], P["hip_center"], P["right_knee"]),
        }
        for side in ("left", "right"):
            arm_len = (np.nanmedian(np.linalg.norm(P[f"{side}_shoulder"] - P[f"{side}_elbow"], axis=1))
                       + np.nanmedian(np.linalg.norm(P[f"{side}_elbow"] - P[f"{side}_wrist"], axis=1)))
            leg_len = (np.nanmedian(np.linalg.norm(P[f"{side}_hip"] - P[f"{side}_knee"], axis=1))
                       + np.nanmedian(np.linalg.norm(P[f"{side}_knee"] - P[f"{side}_ankle"], axis=1)))
            out[f"{side}_arm_extension"] = np.linalg.norm(P[f"{side}_wrist"] - P[f"{side}_shoulder"], axis=1) / arm_len
            out[f"{side}_leg_extension"] = np.linalg.norm(P[f"{side}_ankle"] - P[f"{side}_hip"], axis=1) / leg_len
    for k in list(out):
        if k.endswith("extension"):
            continue
        wraps = k in ("torso_lean", "hip_turn", "shoulder_turn")
        out[k + "_vel"] = angle_rate(out[k], t) if wraps else time_derivative(out[k], t)
    return out


def angle_rate(deg: np.ndarray, t: np.ndarray) -> np.ndarray:
    """Rate of change (deg/s) of an angle that may wrap at +-180."""
    un = np.full_like(deg, np.nan)
    for s, e in _runs(np.isfinite(deg)):
        un[s:e] = np.degrees(np.unwrap(np.radians(deg[s:e])))
    return time_derivative(un, t)
