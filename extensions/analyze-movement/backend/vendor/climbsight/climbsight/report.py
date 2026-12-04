"""Self-contained interactive HTML report (charts synced to a replay)."""
from __future__ import annotations

import datetime as _dt
import json
import math
from importlib import resources
from pathlib import Path

import numpy as np

from . import __version__
from .skeleton import END_EFFECTORS, KEY_POINTS

SKEL_LANDMARKS = [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
ANGLE_KEYS = ["left_elbow", "right_elbow", "left_shoulder", "right_shoulder", "left_hip", "right_hip",
              "left_knee", "right_knee"]
MOVE_FIELDS = ["move", "limb", "limb_type", "start_s", "end_s", "duration_s", "distance_m", "direction_deg",
               "peak_speed_mps", "peak_speed_xy_mps", "dynamic", "confidence", "dX", "dY", "dZ"]
FILES = [
    ("annotated.mp4", "video with skeleton, trails, velocity arrows and joint angles"),
    ("limbs.csv", "per-frame XYZ, change per frame, velocity, speed, direction and confidence of the key limbs"),
    ("landmarks.csv", "the same measures for all 33 pose landmarks plus derived points (long format)"),
    ("angles.csv", "joint angles, angular velocities and body orientation per frame"),
    ("moves.csv", "one row per detected move"),
    ("holds.csv", "one row per still period of each hand and foot"),
    ("summary.json", "clip-level metrics, calibration and tracking quality"),
    ("DATA_DICTIONARY.md", "column definitions and conventions"),
]


def _arr(a, nd: int = 3) -> list:
    a = np.asarray(a, dtype=float)
    return [None if not math.isfinite(v) else round(v, nd) for v in a.tolist()]


def _clean(o):
    if isinstance(o, dict):
        return {str(k): _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if isinstance(o, (bool, np.bool_)):
        return bool(o)
    if isinstance(o, (int, np.integer)):
        return int(o)
    if isinstance(o, (float, np.floating)):
        return None if not math.isfinite(float(o)) else round(float(o), 5)
    return o


def build_payload(res, video_name: str | None = None, name: str | None = None,
                  include_files: bool = True) -> dict:
    T = len(res.t)
    k = max(1, math.ceil(res.fps / 30.0), math.ceil(T / 9000))
    sl = slice(None, None, k)
    t = res.t[sl]

    series = {}
    for p in KEY_POINTS:
        kin = res.kin[p]
        s = {
            "X": _arr(kin["pos"][sl, 0]), "Y": _arr(kin["pos"][sl, 1]), "Z": _arr(kin["pos"][sl, 2]),
            "vX": _arr(kin["vel"][sl, 0]), "vY": _arr(kin["vel"][sl, 1]), "vZ": _arr(kin["vel"][sl, 2]),
            "speed_xy": _arr(kin["speed_xy"][sl]), "speed": _arr(kin["speed"][sl]),
            "heading": _arr(kin["heading_deg"][sl], 1), "conf": _arr(res.confidence[p][sl], 2),
        }
        if p in END_EFFECTORS:
            s["still"] = res.climb["contacts"][p][sl].astype(int).tolist()
        series[p] = s

    pts = np.stack([res.points[n] for n in _landmark_names()], axis=1)  # (T,33,3)
    skel = pts[sl][:, SKEL_LANDMARKS, :]
    skel_flat = _arr(skel.reshape(-1), 3)

    holds = [{"limb": h["limb"], "start_s": h["start_s"], "end_s": h["end_s"], "duration_s": h["duration_s"],
              "hold_id": h.get("hold_id")} for h in res.climb["holds"]]
    sites = {}
    for h in res.climb["holds"]:
        if h.get("hold_id") and math.isfinite(h["X"]) and math.isfinite(h["Y"]):
            sites.setdefault(h["hold_id"], []).append((h["X"], h["Y"]))
    hold_sites = [{"id": hid, "X": float(np.mean([p[0] for p in v])), "Y": float(np.mean([p[1] for p in v]))}
                  for hid, v in sorted(sites.items(), key=lambda kv: int(kv[0][1:]))]
    moves = [{f: m.get(f) for f in MOVE_FIELDS} for m in res.climb["moves"]]

    s = res.summary
    info = res.raw.video
    cam = s.get("processing", {}).get("camera", {}).get("state", "")
    summary = {key: s.get(key) for key in ("duration_s", "frames", "fps", "resolution", "com", "moves", "limbs",
                                           "support", "angles", "tracking_quality", "calibration",
                                           "hip_wall_distance_m")}
    meta = {
        "name": name or s.get("video", "clip"),
        "video": video_name,
        "time_scale": float(res.raw.meta.get("true_fps", info.fps) / info.fps),
        "camera": "moving (compensated)" if cam == "compensated" else ("fixed" if cam.startswith("static") else cam),
        "version": __version__,
        "model": res.raw.meta.get("model", "?"),
        "generated": _dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "files": FILES if include_files else [],
    }
    return _clean({
        "meta": meta, "t": _arr(t, 3), "series": series, "points": list(KEY_POINTS),
        "angles": {a: _arr(res.angles[a][sl], 1) for a in ANGLE_KEYS},
        "hip_wall": _arr(res.climb["hip_wall_distance"][sl], 3),
        "skel": {"idx": SKEL_LANDMARKS, "data": skel_flat},
        "holds": holds, "hold_sites": hold_sites, "moves": moves, "summary": summary,
    })


def _landmark_names():
    from .skeleton import LANDMARKS
    return LANDMARKS


def render_html(payload: dict, title: str, standalone: bool = True) -> str:
    tpl = resources.files("climbsight").joinpath("templates/report.html").read_text(encoding="utf-8")
    data = json.dumps(payload, separators=(",", ":"), allow_nan=False).replace("</", "<\\/")
    html = tpl.replace("__CLIMBSIGHT_TITLE__", _esc(title)).replace("__CLIMBSIGHT_DATA__", data)
    if standalone:
        head = ('<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n'
                '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n')
        html = head + html
    return html


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def write_report(res, path, video_name: str | None = None, title: str | None = None,
                 standalone: bool = True, include_files: bool = True, name: str | None = None) -> Path:
    """Write the report. ``standalone=False`` omits the document preamble (for embedding/hosting)."""
    path = Path(path)
    stem = Path(res.summary.get("video", "clip")).stem
    payload = build_payload(res, video_name=video_name, name=name, include_files=include_files)
    path.write_text(render_html(payload, title or f"{stem} climb analysis", standalone), encoding="utf-8")
    return path
