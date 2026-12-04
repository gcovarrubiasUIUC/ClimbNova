"""Climbing-specific analysis: holds (still contacts), moves, fluency metrics.

A hand or foot is treated as *on a hold* while it is still in the wall plane
(speed below ``contact_speed_on``, with hysteresis up to
``contact_speed_off``) for at least ``min_contact_s``. A *move* is the
travel of that limb between two consecutive holds that are more than
``min_move_distance_m`` apart; shorter relocations are re-grips and are
merged into one hold.
"""
from __future__ import annotations

import warnings

import numpy as np
from scipy.signal import find_peaks
from scipy.spatial import ConvexHull

from .config import Config
from .skeleton import END_EFFECTORS


def _runs(mask: np.ndarray):
    edges = np.diff(np.concatenate([[0], mask.astype(int), [0]]))
    return list(zip(np.where(edges == 1)[0], np.where(edges == -1)[0]))


def _nanmedian(a, axis=0):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return np.nanmedian(a, axis=axis)


def _nanmax(a):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return float(np.nanmax(a)) if np.size(a) and np.isfinite(a).any() else float("nan")


def still_mask(pos_xy: np.ndarray, fps: float, max_dispersion: float, min_s: float) -> np.ndarray:
    """Dispersion-threshold identification (I-DT) of still periods.

    A period counts as still when the limb stays inside a small box
    (x-range + y-range <= ``max_dispersion`` metres) for at least ``min_s``
    seconds; the period is grown for as long as that holds. Unlike a speed
    threshold this is insensitive to frame-to-frame jitter of the pose model.
    """
    from numpy.lib.stride_tricks import sliding_window_view

    T = len(pos_xy)
    L = max(3, int(round(min_s * fps)))
    mask = np.zeros(T, bool)
    if T < L:
        return mask
    W = sliding_window_view(pos_xy, L, axis=0)                  # (T-L+1, 2, L)
    with np.errstate(invalid="ignore"):
        disp0 = (W.max(axis=-1) - W.min(axis=-1)).sum(axis=-1)  # NaN if any sample missing
    x = pos_xy[:, 0].tolist()
    y = pos_xy[:, 1].tolist()
    i = 0
    n0 = len(disp0)
    while i < n0:
        d = disp0[i]
        if not (d <= max_dispersion):          # also skips NaN
            i += 1
            continue
        j = i + L
        xs, ys = x[i:j], y[i:j]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        while j < T:
            xj, yj = x[j], y[j]
            if xj != xj or yj != yj:            # NaN
                break
            nx0, nx1, ny0, ny1 = min(x0, xj), max(x1, xj), min(y0, yj), max(y1, yj)
            if (nx1 - nx0) + (ny1 - ny0) > max_dispersion:
                break
            x0, x1, y0, y1 = nx0, nx1, ny0, ny1
            j += 1
        mask[i:j] = True
        i = j
    return mask


def _count_submovements(speed: np.ndarray) -> int:
    sp = np.nan_to_num(speed, nan=0.0)
    if sp.max() <= 0:
        return 0
    peaks, _ = find_peaks(sp, height=0.3 * sp.max(), prominence=0.2 * sp.max())
    return max(1, len(peaks))


def limb_holds_and_moves(limb: str, kin: dict, conf: np.ndarray, com_kin: dict, t: np.ndarray,
                         fps: float, cfg: Config):
    reliable = conf >= cfg.min_confidence
    pos = np.where(reliable[:, None], kin["pos"], np.nan)      # occluded stretches = unknown
    speed = np.where(reliable, kin["speed"], np.nan)
    disp = cfg.still_dispersion_hand_m if "hand" in limb else cfg.still_dispersion_foot_m
    mask = still_mask(pos[:, :2], fps, disp, cfg.min_contact_s)
    periods = _runs(mask)

    # Merge consecutive still periods that are really the same hold: closer
    # than the minimum move distance (re-grips, foot adjustments) or separated
    # by a relocation too brief to be a real move (pose-estimate jumps).
    is_hand = "hand" in limb
    min_dist = cfg.min_move_distance_m if is_hand else cfg.min_move_distance_foot_m
    merged: list[list[int]] = []
    for s, e in periods:
        if merged:
            ps, pe = merged[-1]
            p_prev = _nanmedian(pos[ps:pe, :2])
            p_cur = _nanmedian(pos[s:e, :2])
            gap_s = t[s] - t[pe - 1]
            dist = np.linalg.norm(p_cur - p_prev)
            if gap_s < 2.0 and (dist < min_dist or gap_s < cfg.min_move_s):
                merged[-1][1] = e
                continue
        merged.append([s, e])

    contact = np.zeros(len(t), bool)
    holds = []
    for s, e in merged:
        contact[s:e] = True
        p = _nanmedian(pos[s:e])
        holds.append({
            "limb": limb, "start_frame": int(s), "end_frame": int(e - 1),
            "start_s": float(t[s]), "end_s": float(t[e - 1]), "duration_s": float(t[e - 1] - t[s]),
            "X": float(p[0]), "Y": float(p[1]), "Z": float(p[2]),
        })

    moves = []
    for i in range(1, len(holds)):
        h0, h1 = holds[i - 1], holds[i]
        s, e = h0["end_frame"], h1["start_frame"]  # inclusive frame span of the move
        if e <= s:
            continue
        seg = slice(s, e + 1)
        d = np.array([h1["X"] - h0["X"], h1["Y"] - h0["Y"], h1["Z"] - h0["Z"]])
        steps = np.linalg.norm(np.diff(pos[seg], axis=0), axis=1)
        sp = speed[seg]
        k_peak = int(np.nanargmax(sp)) if np.isfinite(sp).any() else 0
        dur = float(t[e] - t[s])
        com_peak = _nanmax(com_kin["speed_xy"][seg])
        missing = float(np.mean(~np.isfinite(pos[seg, 0])))
        moves.append({
            "limb": limb,
            "limb_type": "hand" if is_hand else "foot",
            "start_s": float(t[s]), "end_s": float(t[e]), "duration_s": dur,
            "from_X": h0["X"], "from_Y": h0["Y"], "to_X": h1["X"], "to_Y": h1["Y"],
            "dX": float(d[0]), "dY": float(d[1]), "dZ": float(d[2]),
            "distance_m": float(np.hypot(d[0], d[1])),
            "path_length_m": float(np.nansum(steps)),
            "direction_deg": float(np.degrees(np.arctan2(d[1], d[0]))),
            "peak_speed_mps": _nanmax(sp),
            "peak_speed_xy_mps": _nanmax(np.where(reliable, kin["speed_xy"], np.nan)[seg]),
            "mean_speed_mps": float(np.nansum(steps) / dur) if dur > 0 else float("nan"),
            "time_to_peak_frac": float(k_peak / max(1, e - s)),
            "submovements": _count_submovements(sp),
            "com_peak_speed_mps": com_peak,
            "dynamic": bool(np.isfinite(com_peak) and com_peak >= cfg.dynamic_com_speed),
            "occluded_frac": missing,
            "confidence": float(np.nanmean(conf[seg])),
        })
    return contact, holds, moves


def assign_hold_ids(holds: list[dict], radius: float) -> None:
    """Cluster contact positions (all limbs) into distinct holds, in order of first use."""
    centers: list[np.ndarray] = []
    counts: list[int] = []
    for h in sorted(holds, key=lambda h: h["start_s"]):
        p = np.array([h["X"], h["Y"]])
        if not np.isfinite(p).all():
            h["hold_id"] = None
            continue
        best, bd = None, radius
        for i, c in enumerate(centers):
            dist = np.linalg.norm(p - c)
            if dist < bd:
                best, bd = i, dist
        if best is None:
            centers.append(p)
            counts.append(1)
            best = len(centers) - 1
        else:
            counts[best] += 1
            centers[best] = centers[best] + (p - centers[best]) / counts[best]
        h["hold_id"] = f"H{best + 1}"


def geometric_entropy(xy: np.ndarray) -> float:
    """Geometric index of entropy (Cordier et al.): log2(2L / c) where L is the
    path length and c the perimeter of the path's convex hull. Higher = more
    convoluted (less fluent) trajectory."""
    xy = xy[np.isfinite(xy).all(axis=1)]
    if len(xy) < 5:
        return float("nan")
    L = float(np.sum(np.linalg.norm(np.diff(xy, axis=0), axis=1)))
    try:
        hull = ConvexHull(xy)
        v = xy[hull.vertices]
        c = float(np.sum(np.linalg.norm(np.diff(np.vstack([v, v[:1]]), axis=0), axis=1)))
    except Exception:
        return float("nan")
    return float(np.log2(2 * L / c)) if c > 0 and L > 0 else float("nan")


def analyse_climb(points_kin: dict, conf: dict, t: np.ndarray, fps: float, cfg: Config) -> dict:
    com = points_kin["com"]
    contacts, holds, moves = {}, [], []
    for limb in END_EFFECTORS:
        c, h, m = limb_holds_and_moves(limb, points_kin[limb], conf[limb], com, t, fps, cfg)
        contacts[limb] = c
        holds += h
        moves += m
    assign_hold_ids(holds, cfg.hold_merge_radius_m)
    moves.sort(key=lambda m: m["start_s"])
    for i, m in enumerate(moves, 1):
        m["move"] = i

    # Hip distance from the wall, estimated from feet that are on holds:
    # depth of the hips relative to the planted feet.
    feet = np.stack([np.where(contacts[f], -points_kin[f]["pos"][:, 2], np.nan)
                     for f in ("left_foot", "right_foot")], axis=1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        hip_wall = np.nanmean(feet, axis=1)
    known = np.stack([np.isfinite(points_kin[l]["speed_xy"]) & (conf[l] >= cfg.min_confidence)
                      for l in END_EFFECTORS], 1)
    n_still = np.sum(np.stack([contacts[l] for l in END_EFFECTORS], 1), axis=1).astype(float)
    n_still[~known.all(axis=1)] = np.nan

    return {"contacts": contacts, "holds": holds, "moves": moves,
            "hip_wall_distance": hip_wall, "n_limbs_still": n_still}


def summarise(t, fps, points_kin, conf, climb, angles, body, cfg: Config, detected) -> dict:
    com = points_kin["com"]
    cpos = com["pos"]
    valid = np.isfinite(cpos).all(axis=1)
    dur = float(t[-1] - t[0]) if len(t) > 1 else 0.0
    first = np.where(valid)[0]
    out: dict = {"duration_s": dur, "frames": int(len(t)), "fps": float(fps),
                 "pose_detected_frac": float(np.mean(detected))}
    if len(first):
        p0 = cpos[first[0]]
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            i_top = int(np.nanargmax(cpos[:, 1]))
        out["com"] = {
            "height_gain_m": float(cpos[i_top, 1] - p0[1]),
            "lateral_range_m": float(np.nanmax(cpos[:, 0]) - np.nanmin(cpos[:, 0])),
            "path_length_m": float(np.nansum(np.linalg.norm(np.diff(cpos[valid][:, :2], axis=0), axis=1))),
            "straight_line_m": float(np.linalg.norm(cpos[i_top, :2] - p0[:2])),
            "mean_speed_mps": float(np.nanmean(com["speed"])),
            "peak_speed_mps": _nanmax(com["speed"]),
            "peak_upward_speed_mps": _nanmax(com["vel"][:, 1]),
            "immobility_ratio": float(np.mean(com["speed_xy"][valid] < cfg.immobile_com_speed)),
            "geometric_entropy": geometric_entropy(cpos[:, :2]),
        }
        pl = out["com"]["path_length_m"]
        out["com"]["path_efficiency"] = float(out["com"]["straight_line_m"] / pl) if pl > 0 else float("nan")
        out["com"]["ascent_rate_m_per_min"] = float(out["com"]["height_gain_m"] / dur * 60) if dur > 0 else float("nan")

    moves = climb["moves"]
    limbs = {}
    for limb in ("left_hand", "right_hand", "left_foot", "right_foot"):
        k = points_kin[limb]
        rel = conf[limb] >= cfg.min_confidence
        lm = [m for m in moves if m["limb"] == limb]
        lh = [h for h in climb["holds"] if h["limb"] == limb]
        known = np.isfinite(k["speed_xy"]) & rel
        steps = np.linalg.norm(np.diff(k["pos"][:, :2], axis=0), axis=1)
        limbs[limb] = {
            "moves": len(lm),
            "holds": len(lh),
            "visible_frac": float(np.mean(rel)),
            "path_length_m": float(np.nansum(np.where(rel[1:] & rel[:-1], steps, np.nan))),
            "peak_speed_mps": _nanmax(np.where(rel, k["speed"], np.nan)),
            "peak_speed_xy_mps": _nanmax(np.where(rel, k["speed_xy"], np.nan)),
            "mean_move_speed_mps": float(np.mean([m["mean_speed_mps"] for m in lm])) if lm else float("nan"),
            "mean_move_peak_speed_mps": float(np.mean([m["peak_speed_mps"] for m in lm])) if lm else float("nan"),
            "mean_move_distance_m": float(np.mean([m["distance_m"] for m in lm])) if lm else float("nan"),
            "mean_move_duration_s": float(np.mean([m["duration_s"] for m in lm])) if lm else float("nan"),
            "mean_hold_time_s": float(np.mean([h["duration_s"] for h in lh])) if lh else float("nan"),
            "still_time_frac": float(np.mean(climb["contacts"][limb][known])) if known.any() else float("nan"),
        }
    out["limbs"] = limbs
    hand_moves = [m for m in moves if m["limb_type"] == "hand"]
    out["moves"] = {
        "total": len(moves),
        "hand": len(hand_moves),
        "foot": len(moves) - len(hand_moves),
        "dynamic": int(sum(m["dynamic"] for m in moves)),
        "hand_moves_per_min": float(len(hand_moves) / dur * 60) if dur > 0 else float("nan"),
        "distinct_holds_used": len({h["hold_id"] for h in climb["holds"] if h.get("hold_id")}),
    }
    ns = climb["n_limbs_still"]
    ok = np.isfinite(ns)
    out["support"] = {f"{n}_limbs_still_frac": float(np.mean(ns[ok] == n)) if ok.any() else float("nan")
                      for n in (4, 3, 2, 1, 0)}
    hw = climb["hip_wall_distance"]
    out["hip_wall_distance_m"] = {
        "median": float(_nanmedian(hw)) if np.isfinite(hw).any() else float("nan"),
        "p10": float(np.nanpercentile(hw, 10)) if np.isfinite(hw).any() else float("nan"),
        "p90": float(np.nanpercentile(hw, 90)) if np.isfinite(hw).any() else float("nan"),
        "coverage_frac": float(np.mean(np.isfinite(hw))),
    }
    rom = {}
    for name, series in {**{k: v for k, v in angles.items() if not k.endswith("_vel")},
                         **{k: v for k, v in body.items() if not k.endswith("_vel")}}.items():
        if np.isfinite(series).any():
            p5, p50, p95 = np.nanpercentile(series, [5, 50, 95])
            rom[name] = {"min": float(np.nanmin(series)), "p5": float(p5), "median": float(p50),
                         "p95": float(p95), "max": float(np.nanmax(series)), "range_p5_p95": float(p95 - p5)}
    out["angles"] = rom
    return out
