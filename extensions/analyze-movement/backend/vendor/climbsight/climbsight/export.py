"""Tabular outputs (CSV / JSON) and the data dictionary."""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from .skeleton import ALL_POINTS, END_EFFECTORS, KEY_POINTS, LANDMARKS

_KIN_COLS = [
    ("X_m", lambda k: k["pos"][:, 0]), ("Y_m", lambda k: k["pos"][:, 1]), ("Z_m", lambda k: k["pos"][:, 2]),
    ("dX_m", lambda k: k["step"][:, 0]), ("dY_m", lambda k: k["step"][:, 1]), ("dZ_m", lambda k: k["step"][:, 2]),
    ("vX_mps", lambda k: k["vel"][:, 0]), ("vY_mps", lambda k: k["vel"][:, 1]), ("vZ_mps", lambda k: k["vel"][:, 2]),
    ("speed_mps", lambda k: k["speed"]), ("speed_xy_mps", lambda k: k["speed_xy"]),
    ("accel_mps2", lambda k: k["accel"]),
    ("heading_deg", lambda k: k["heading_deg"]), ("elevation_deg", lambda k: k["elevation_deg"]),
    ("path_length_m", lambda k: k["path_length"]),
]


def build_tables(res) -> dict[str, pd.DataFrame]:
    T = len(res.t)
    base = {"frame": res.frame_idx.astype(int), "time_s": np.round(res.t, 4)}

    # wide per-frame table of the key limbs
    limbs = dict(base)
    for p in KEY_POINTS:
        k = res.kin[p]
        for col, fn in _KIN_COLS:
            limbs[f"{p}_{col}"] = fn(k)
        limbs[f"{p}_confidence"] = res.confidence[p]
        if p in END_EFFECTORS:
            limbs[f"{p}_still"] = res.climb["contacts"][p].astype(int)
    limbs["hip_wall_distance_m"] = res.climb["hip_wall_distance"]
    limbs["limbs_still"] = res.climb["n_limbs_still"]
    limbs["pose_detected"] = res.detected.astype(int)
    limbs_df = pd.DataFrame(limbs)

    # long table: every landmark and derived point
    frames = []
    for i, p in enumerate(ALL_POINTS):
        k = res.kin[p]
        d = {"frame": base["frame"], "time_s": base["time_s"], "point": p}
        for col, fn in _KIN_COLS:
            d[col] = fn(k)
        d["confidence"] = res.confidence[p]
        if i < len(LANDMARKS):
            d["u_px"] = res.frame_px[:, i, 0]
            d["v_px"] = res.frame_px[:, i, 1]
        else:
            d["u_px"] = np.full(T, np.nan)
            d["v_px"] = np.full(T, np.nan)
        frames.append(pd.DataFrame(d))
    long_df = pd.concat(frames, ignore_index=True).sort_values(["frame", "point"], kind="stable")

    ang = dict(base)
    for name, v in res.angles.items():
        ang[name + ("_dps" if name.endswith("_vel") else "_deg")] = v
    for name, v in res.body.items():
        if name.endswith("_vel"):
            ang[name + "_dps"] = v
        elif name.endswith("extension"):
            ang[name + "_ratio"] = v
        else:
            ang[name + "_deg"] = v
    ang_df = pd.DataFrame(ang)
    ang_df.columns = [c.replace("_vel_dps", "_rate_dps") for c in ang_df.columns]

    moves_df = pd.DataFrame(res.climb["moves"])
    if len(moves_df):
        first = ["move", "limb", "limb_type", "start_s", "end_s", "duration_s"]
        moves_df = moves_df[first + [c for c in moves_df.columns if c not in first]]
    holds_df = pd.DataFrame(res.climb["holds"])
    if len(holds_df):
        holds_df = holds_df.sort_values("start_s").reset_index(drop=True)
        first = ["hold_id", "limb", "start_s", "end_s", "duration_s", "X", "Y", "Z"]
        holds_df = holds_df[first + [c for c in holds_df.columns if c not in first]]
        holds_df = holds_df.rename(columns={"X": "X_m", "Y": "Y_m", "Z": "Z_m"})
    return {"limbs": limbs_df, "landmarks": long_df, "angles": ang_df, "moves": moves_df, "holds": holds_df}


def _clean_json(o):
    if isinstance(o, dict):
        return {str(k): _clean_json(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean_json(v) for v in o]
    if isinstance(o, (np.floating, float)):
        return None if not math.isfinite(float(o)) else round(float(o), 5)
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, np.bool_):
        return bool(o)
    if isinstance(o, np.ndarray):
        return _clean_json(o.tolist())
    return o


def write_outputs(res, out: Path, video: Path, verbose: bool = True) -> dict:
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    tables = build_tables(res)
    paths = {}
    fmt = "%.5g"
    for name, df in tables.items():
        p = out / f"{name}.csv"
        df.to_csv(p, index=False, float_format=fmt)
        paths[name] = p
    summary = dict(res.summary, config=res.config.to_dict())
    (out / "summary.json").write_text(json.dumps(_clean_json(summary), indent=2))
    (out / "DATA_DICTIONARY.md").write_text(DATA_DICTIONARY)
    if res.config.render_video:
        from .render import render_video
        try:
            render_video(res, video, out / "annotated.mp4", verbose=verbose)
            paths["video"] = out / "annotated.mp4"
        except Exception as exc:  # rendering is optional
            print(f"WARNING: could not render the annotated video: {exc}", file=sys.stderr)
    if res.config.report:
        from .report import write_report
        paths["report"] = write_report(res, out / "report.html",
                                       video_name="annotated.mp4" if "video" in paths else None)
    if verbose:
        print(f"  outputs written to {out}", file=sys.stderr)
    return paths


DATA_DICTIONARY = """# ClimbSight output files

## Coordinate system (the "wall frame")
All positions are in metres.

| Axis | Direction | Source |
|------|-----------|--------|
| **X** | horizontal along the wall, + to the right as seen from the camera | 2D pose, camera-motion compensated |
| **Y** | vertical, + up | 2D pose, camera-motion compensated |
| **Z** | depth relative to the climber's mid-hip, + towards the camera (away from the wall when filmed from behind) | 3D pose model (less precise) |

X/Y origin: the mid-hip position in the first analysed frame. Left/right are the
climber's own left and right.

Angles of motion:
* `heading_deg` - direction of travel in the wall plane: 0 = moving right, 90 = straight up,
  180/-180 = left, -90 = straight down. Empty when the point moves slower than 0.2 m/s.
* `elevation_deg` - angle of travel out of the wall plane: + = moving away from the wall
  (towards the camera), - = moving towards the wall.

## limbs.csv - one row per frame, key limbs side by side
For each of left/right hand, foot, elbow, knee, shoulder, the hip centre and the
centre of mass (`com`):

| Column | Meaning |
|--------|---------|
| `<p>_X_m`, `_Y_m`, `_Z_m` | position |
| `<p>_dX_m`, `_dY_m`, `_dZ_m` | change in position since the previous frame |
| `<p>_vX_mps`, `_vY_mps`, `_vZ_mps` | velocity components (m/s) |
| `<p>_speed_mps` | 3D speed; `<p>_speed_xy_mps` speed within the wall plane (more precise) |
| `<p>_accel_mps2` | magnitude of acceleration (m/s^2) |
| `<p>_heading_deg`, `<p>_elevation_deg` | direction of motion (see above) |
| `<p>_path_length_m` | cumulative distance travelled |
| `<p>_confidence` | 0-1, how visible the point was to the model (low = occluded, estimated) |
| `<hand/foot>_still` | 1 while the hand/foot is still (normally on a hold) |
| `hip_wall_distance_m` | how far the hips are out from the planted feet in depth (estimate) |
| `limbs_still` | number of hands/feet currently still (points of support) |

`hand` = mean of wrist, index and pinky knuckles; `foot` = mean of ankle, heel and toe;
`com` = whole-body centre of mass from a 14-segment body model (Dempster/Winter).

## landmarks.csv - long format, every point every frame
Same kinematic columns for all 33 pose landmarks plus the derived points
(`left_hand`, `right_hand`, `left_foot`, `right_foot`, `hip_center`, `shoulder_center`,
`head`, `com`), plus `u_px`, `v_px`: the landmark in the original video's pixels.

## angles.csv - joint angles and body orientation
* Joint angles (degrees, 3D, 180 = straight): `left/right_elbow` (shoulder-elbow-wrist),
  `_shoulder` (hip-shoulder-elbow: 0 = arm down by the side, 180 = straight overhead),
  `_hip` (shoulder-hip-knee), `_knee` (hip-knee-ankle), `_ankle` (knee-ankle-toe),
  `_wrist` (elbow-wrist-knuckles). `*_rate_dps` = angular velocity (deg/s).
* `torso_lean_deg`: torso tilt in the wall plane (0 = upright, + = shoulders right of hips).
* `torso_pitch_deg`: + = shoulders further from the wall than the hips.
* `hip_turn_deg` / `shoulder_turn_deg`: rotation relative to the wall (0 = square,
  + = right side turned in towards the wall, e.g. right drop-knee).
* `hip_spread_deg`: angle between the thighs.
* `*_arm_extension_ratio` / `*_leg_extension_ratio`: shoulder-wrist / hip-ankle distance
  divided by limb length (1 = fully straight).

## moves.csv - one row per detected move
A move is a hand or foot travelling between two holds (still periods >= 0.3 s)
that are at least 10 cm (hands) / 15 cm (feet) apart.
`dX/dY/dZ`, `distance_m` (in-plane straight line), `path_length_m`, `direction_deg`
(same convention as heading), `peak_speed_mps`, `peak_speed_xy_mps`, `mean_speed_mps`,
`time_to_peak_frac` (0-1), `submovements` (speed peaks; 1 = one smooth reach, more =
corrections), `com_peak_speed_mps`, `dynamic` (centre of mass exceeded the dynamic
threshold during the move), `occluded_frac`, `confidence`.

## holds.csv - one row per still period of a hand/foot
Position (median), timing, and `hold_id`: contacts within 12 cm of each other (by any
limb) are grouped as the same hold (H1, H2, ... in order of first use).

## summary.json
Clip-level metrics: height gained, centre-of-mass path, immobility ratio (share of time
the centre of mass is nearly still), geometric index of entropy (log2(2L/c), path length
vs. convex-hull perimeter; lower = more fluent), move counts, per-limb statistics,
support (how many limbs were still), angle ranges, calibration and tracking quality.

## Accuracy notes
* X/Y are the most accurate; Z comes from a monocular 3D model and is best treated as
  a relative measure (roughly +-10-15 cm).
* Absolute distances and speeds scale with the calibration: pass the climber's height
  (`--height`) or a known distance on the wall (`--calib`) for best accuracy. Angles,
  directions and timing do not depend on it.
* Rows with low `confidence` are occluded limbs whose position is estimated.
"""
