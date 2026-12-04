"""Annotated video: skeleton, limb trails, velocity arrows, joint angles, HUD."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

from .skeleton import CONNECTIONS, LANDMARKS, LEFT_SIDE, RIGHT_SIDE, all_points
from .stabilize import apply_h
from .video import iter_frames

# BGR colours (same identity colours as the report: left = blue, right = orange, COM = aqua)
LEFT = (229, 135, 57)     # #3987e5
RIGHT = (52, 104, 235)    # #eb6834
MID = (235, 235, 235)
COM = (122, 175, 27)      # #1baf7a
INK = (20, 20, 20)
WHITE = (255, 255, 255)

_ENDS = {"left_hand": LEFT, "right_hand": RIGHT, "left_foot": LEFT, "right_foot": RIGHT}


def _text(img, s, org, scale, color=WHITE, thick=1):
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_DUPLEX, scale, INK, thick + 3, cv2.LINE_AA)
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_DUPLEX, scale, color, thick, cv2.LINE_AA)


def _pt(p, s):
    return int(round(p[0] * s)), int(round(p[1] * s))


def _ok(p):
    return p is not None and np.all(np.isfinite(p))


def render_video(res, video_path, out_path, verbose: bool = True) -> Path:
    cfg = res.config
    info = res.raw.video
    s = min(1.0, cfg.video_max_side / max(info.width, info.height))
    W, H = int(round(info.width * s)) // 2 * 2, int(round(info.height * s)) // 2 * 2
    fps_out = info.fps / max(cfg.stride, 1)
    tmp_dir = tempfile.mkdtemp(prefix="climbsight_")
    tmp = os.path.join(tmp_dir, "raw.mp4")
    writer = cv2.VideoWriter(tmp, cv2.VideoWriter_fourcc(*"mp4v"), fps_out, (W, H))
    if not writer.isOpened():
        raise RuntimeError("OpenCV could not open a video writer")

    # 2D reference-frame positions of derived points (hands, feet, COM)
    ref_pts = all_points(res.ref_px)
    Hs = res.raw.H
    Hinv = np.linalg.inv(Hs)
    row_of = {int(f): i for i, f in enumerate(res.frame_idx)}
    n_trail = max(2, int(round(cfg.trail_s * res.fps)))
    lw = max(2, int(round(H / 360)))
    fs = H / 1100.0
    mpp = res.calib["metres_per_pixel"]
    arrow_s = 0.25  # arrow length = distance covered in 0.25 s
    moves_start = np.array([m["start_s"] for m in res.climb["moves"]]) if res.climb["moves"] else np.array([])
    conf_lm = np.nan_to_num(np.stack([res.confidence[n] for n in LANDMARKS], axis=1), nan=0.0)

    for fi, frame in iter_frames(video_path, cfg.start_s, cfg.end_s, cfg.stride):
        k = row_of.get(int(fi))
        if k is None:
            continue
        img = cv2.resize(frame, (W, H), interpolation=cv2.INTER_AREA) if s < 1 else frame.copy()
        overlay = img.copy()
        fp = res.frame_px[k]
        conf = res.confidence

        # trails (wall-anchored: past reference positions mapped into this frame)
        lo = max(0, k - n_trail)
        for name, col in _ENDS.items():
            seg = ref_pts[name][lo:k + 1]
            pts = apply_h(np.repeat(Hinv[k][None], len(seg), 0), seg[:, None, :])[:, 0]
            good = np.isfinite(pts).all(axis=1)
            for a in range(1, len(pts)):
                if good[a] and good[a - 1]:
                    alpha = a / len(pts)
                    c = tuple(int(v * alpha + 255 * (1 - alpha) * 0.2) for v in col)
                    cv2.line(overlay, _pt(pts[a - 1], s), _pt(pts[a], s), c, max(1, lw - 1), cv2.LINE_AA)

        # skeleton
        for a, b in CONNECTIONS:
            pa, pb = fp[a], fp[b]
            if not (_ok(pa) and _ok(pb)):
                continue
            col = LEFT if (a in LEFT_SIDE and b in LEFT_SIDE) else RIGHT if (a in RIGHT_SIDE and b in RIGHT_SIDE) else MID
            weak = min(conf_lm[k, a], conf_lm[k, b]) < cfg.min_confidence
            cv2.line(overlay, _pt(pa, s), _pt(pb, s), col, lw if not weak else max(1, lw // 2), cv2.LINE_AA)
        for j in range(11, 33):
            if _ok(fp[j]):
                col = LEFT if j in LEFT_SIDE else RIGHT
                cv2.circle(overlay, _pt(fp[j], s), lw + 1, col, -1, cv2.LINE_AA)
        img = cv2.addWeighted(overlay, 0.85, img, 0.15, 0)

        # end effectors: still ring or velocity arrow
        for name, col in _ENDS.items():
            p_ref = ref_pts[name][k]
            if not _ok(p_ref) or conf[name][k] < cfg.min_confidence:
                continue
            p = apply_h(Hinv[k][None], p_ref[None, None])[0, 0]
            c = _pt(p, s)
            if res.climb["contacts"][name][k]:
                cv2.circle(img, c, int(lw * 5), col, lw, cv2.LINE_AA)
            else:
                v = res.kin[name]["vel"][k]
                if _ok(v[:2]) and np.hypot(v[0], v[1]) > 0.15:
                    d = np.array([v[0], -v[1]]) * arrow_s / mpp   # metres -> reference pixels
                    tip = apply_h(Hinv[k][None], (p_ref + d)[None, None])[0, 0]
                    cv2.arrowedLine(img, c, _pt(tip, s), col, lw + 1, cv2.LINE_AA, tipLength=0.25)

        # centre of mass
        pc = ref_pts["com"][k]
        if _ok(pc):
            p = apply_h(Hinv[k][None], pc[None, None])[0, 0]
            c = _pt(p, s)
            cv2.circle(img, c, int(lw * 3), COM, -1, cv2.LINE_AA)
            cv2.circle(img, c, int(lw * 3), WHITE, max(1, lw // 2), cv2.LINE_AA)
            v = res.kin["com"]["vel"][k]
            if _ok(v[:2]) and np.hypot(v[0], v[1]) > 0.1:
                tip = apply_h(Hinv[k][None], (pc + np.array([v[0], -v[1]]) * arrow_s / mpp)[None, None])[0, 0]
                cv2.arrowedLine(img, c, _pt(tip, s), COM, lw + 1, cv2.LINE_AA, tipLength=0.3)

        # joint angle labels
        for joint, idx in (("left_elbow", 13), ("right_elbow", 14), ("left_knee", 25), ("right_knee", 26)):
            a = res.angles[joint][k]
            if np.isfinite(a) and _ok(fp[idx]):
                x, y = _pt(fp[idx], s)
                _text(img, f"{a:.0f}", (x + int(8 * fs * 3), y), 0.55 * fs * 1.6, WHITE, 1)

        # HUD
        _hud(img, res, k, fs, moves_start)
        writer.write(img)
    writer.release()

    out_path = Path(out_path)
    ff = shutil.which("ffmpeg")
    if ff:
        cmd = [ff, "-y", "-loglevel", "error", "-i", tmp, "-c:v", "libx264", "-preset", "veryfast",
               "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_path)]
        r = subprocess.run(cmd, capture_output=True)
        if r.returncode != 0:
            shutil.move(tmp, out_path)
    else:
        shutil.move(tmp, out_path)
    shutil.rmtree(tmp_dir, ignore_errors=True)
    if verbose:
        print(f"  annotated video -> {out_path}", file=sys.stderr)
    return out_path


def _fmt(v, unit, nd=2):
    return f"{v:.{nd}f} {unit}" if np.isfinite(v) else "--"


def _hud(img, res, k, fs, moves_start):
    kin = res.kin
    rows = [
        ("time", f"{res.t[k]:5.2f} s"),
        ("COM height", _fmt(kin["com"]["pos"][k, 1], "m")),
        ("COM speed", _fmt(kin["com"]["speed_xy"][k], "m/s")),
        ("L hand", _fmt(kin["left_hand"]["speed_xy"][k], "m/s")),
        ("R hand", _fmt(kin["right_hand"]["speed_xy"][k], "m/s")),
        ("L foot", _fmt(kin["left_foot"]["speed_xy"][k], "m/s")),
        ("R foot", _fmt(kin["right_foot"]["speed_xy"][k], "m/s")),
        ("moves", f"{int(np.sum(moves_start <= res.t[k]))}"),
    ]
    u = fs * 0.95                      # HUD scale unit
    sc = 0.58 * u
    line_h = int(27 * u)
    x0, y0 = int(12 * u), int(12 * u)
    box_w, box_h = int(250 * u), line_h * len(rows) + int(12 * u)
    sub = img[y0:y0 + box_h, x0:x0 + box_w]
    if sub.size:
        img[y0:y0 + box_h, x0:x0 + box_w] = (sub * 0.35).astype(np.uint8)
    for i, (label, val) in enumerate(rows):
        y = y0 + int(6 * u) + line_h * (i + 1) - int(7 * u)
        col = LEFT if label.startswith("L ") else RIGHT if label.startswith("R ") else WHITE
        cv2.putText(img, label, (x0 + int(9 * u), y), cv2.FONT_HERSHEY_DUPLEX, sc, col, 1, cv2.LINE_AA)
        cv2.putText(img, val, (x0 + int(128 * u), y), cv2.FONT_HERSHEY_DUPLEX, sc, WHITE, 1, cv2.LINE_AA)
