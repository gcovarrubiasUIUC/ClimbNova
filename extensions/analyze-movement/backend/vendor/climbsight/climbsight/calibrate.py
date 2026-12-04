"""Scale calibration and the wall coordinate frame.

Coordinates (the "wall frame"), in metres:
    X  horizontal along the wall, + to the right (as seen from the camera)
    Y  vertical, + up
    Z  depth relative to the climber's mid-hip, + towards the camera
       (i.e. away from the wall when filmed from behind)
Origin of X/Y: the mid-hip position in the first analysed frame.

X/Y come from the 2D landmarks (the most accurate signal), expressed in the
stabilised reference frame and converted from pixels to metres. Z comes from
the pose model's 3D "world" skeleton. Both are brought to the same metric
scale:

  * px_per_world: how many reference pixels one world-skeleton unit spans in
    the image plane (median over body segments and frames);
  * world_to_m: world units -> metres, from the climber's height (or an
    explicit metres-per-pixel / two-point calibration).
"""
from __future__ import annotations

import warnings

import numpy as np

from .skeleton import SEGMENT_LENGTH_FRACTION

_INPLANE_PAIRS = [(11, 13), (12, 14), (13, 15), (14, 16), (23, 25), (24, 26), (25, 27), (26, 28),
                  (11, 12), (23, 24), (11, 23), (12, 24)]
_LIMB_FRACTION_SUM = sum(f for f, _ in SEGMENT_LENGTH_FRACTION.values())  # 0.823
DEFAULT_HEIGHT_M = 1.70


def estimate_calibration(ref_px: np.ndarray, world: np.ndarray, height_m: float | None = None,
                         metres_per_pixel: float | None = None, source: str | None = None) -> dict:
    ratios = []
    for a, b in _INPLANE_PAIRS:
        l2 = np.linalg.norm(ref_px[:, a] - ref_px[:, b], axis=1)
        lw = np.linalg.norm(world[:, a, :2] - world[:, b, :2], axis=1)
        with np.errstate(invalid="ignore", divide="ignore"):
            r = np.where(lw > 0.05, l2 / lw, np.nan)
        ratios.append(r)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN frames
        per_frame = np.nanmedian(np.stack(ratios, axis=1), axis=1)
    k = float(np.nanmedian(per_frame))
    if not np.isfinite(k) or k <= 0:
        raise RuntimeError("Could not calibrate: too few valid pose frames.")

    seg_len = {}
    for name, (_frac, pairs) in SEGMENT_LENGTH_FRACTION.items():
        vals = [np.nanmedian(np.linalg.norm(world[:, a] - world[:, b], axis=1)) for a, b in pairs]
        seg_len[name] = float(np.nanmean(vals))
    world_stature = sum(seg_len.values()) / _LIMB_FRACTION_SUM

    if metres_per_pixel:
        m = float(metres_per_pixel)
        s = m * k
        height = s * world_stature
        source = source or "manual metres-per-pixel"
    else:
        height = float(height_m) if height_m else DEFAULT_HEIGHT_M
        s = height / world_stature
        m = s / k
        source = f"climber height {height:.2f} m" if height_m else f"assumed climber height {DEFAULT_HEIGHT_M:.2f} m"
    p10, p90 = np.nanpercentile(per_frame, [10, 90])
    return {
        "metres_per_pixel": m,
        "world_to_metres": s,
        "px_per_world_unit": k,
        "px_per_world_unit_p10_p90": [float(p10), float(p90)],
        "world_skeleton_stature": world_stature,
        "climber_height_m": height,
        "source": source,
        "segment_lengths_m": {n: v * s for n, v in seg_len.items()},
    }


def two_point_scale(x1: float, y1: float, x2: float, y2: float, distance_m: float) -> float:
    d = float(np.hypot(x2 - x1, y2 - y1))
    if d <= 0:
        raise ValueError("calibration points must differ")
    return distance_m / d


def to_wall_frame(ref_px: np.ndarray, world: np.ndarray, calib: dict, origin_px: np.ndarray) -> np.ndarray:
    """(T,33,2) reference pixels + (T,33,3) world -> (T,33,3) wall-frame metres."""
    m = calib["metres_per_pixel"]
    s = calib["world_to_metres"]
    X = (ref_px[..., 0] - origin_px[0]) * m
    Y = -(ref_px[..., 1] - origin_px[1]) * m
    z_hip = world[:, [23, 24], 2].mean(axis=1, keepdims=True)
    Z = -(world[..., 2] - z_hip) * s
    return np.stack([X, Y, Z], axis=-1)
