"""Ground-truth tests on synthetic data (no video or neural network needed).

Run with:  python -m pytest tests      or      python tests/test_synthetic.py
"""
from __future__ import annotations

import os
import sys

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from climbsight.analysis import analyze_raw  # noqa: E402
from climbsight.clean import fix_left_right, kalman_smooth, robust_noise_std  # noqa: E402
from climbsight.config import Config  # noqa: E402
from climbsight.extract import RawTrack  # noqa: E402
from climbsight.skeleton import IDX, PAIRS_ALL, PAIRS_ARMS  # noqa: E402
from climbsight.stabilize import CameraMotionEstimator  # noqa: E402
from climbsight.video import VideoInfo  # noqa: E402

FPS = 30.0
H_BODY = 1.80           # climber height (m)
MPP = 0.004             # metres per pixel of the synthetic camera
S_WORLD = 1.30          # metres per pose-model "world" unit
U0, V0 = 540.0, 900.0   # image position of the start hip centre


def minjerk(t, t0, dur):
    s = np.clip((t - t0) / dur, 0.0, 1.0)
    return 10 * s ** 3 - 15 * s ** 4 + 6 * s ** 5


def rot2(v, deg):
    a = np.radians(deg)
    return np.array([v[0] * np.cos(a) - v[1] * np.sin(a), v[0] * np.sin(a) + v[1] * np.cos(a), v[2]])


def rodrigues(v, axis, deg):
    k = axis / np.linalg.norm(axis)
    a = np.radians(deg)
    return v * np.cos(a) + np.cross(k, v) * np.sin(a) + k * np.dot(k, v) * (1 - np.cos(a))


def unit(*v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


def template_pose(elbow_deg=90.0, knee_deg=120.0):
    """A climber facing the wall, in metres (X right, Y up, Z towards the camera)."""
    Lu, Lf, Lt, Ls = 0.186 * H_BODY, 0.146 * H_BODY, 0.245 * H_BODY, 0.246 * H_BODY
    P = np.zeros((33, 3))
    P[IDX["left_hip"]] = (-0.10, 0, 0)
    P[IDX["right_hip"]] = (0.10, 0, 0)
    P[IDX["left_shoulder"]] = (-0.19, 0.50, 0)
    P[IDX["right_shoulder"]] = (0.19, 0.50, 0)
    head = np.array([0, 0.72, 0.0])
    P[IDX["nose"]] = head + (0, 0.02, -0.09)
    for n, off in (("left_eye_inner", (-0.02, 0.05, -0.07)), ("left_eye", (-0.035, 0.05, -0.07)),
                   ("left_eye_outer", (-0.05, 0.05, -0.06)), ("right_eye_inner", (0.02, 0.05, -0.07)),
                   ("right_eye", (0.035, 0.05, -0.07)), ("right_eye_outer", (0.05, 0.05, -0.06)),
                   ("left_ear", (-0.075, 0.03, 0.0)), ("right_ear", (0.075, 0.03, 0.0)),
                   ("mouth_left", (-0.025, -0.02, -0.08)), ("mouth_right", (0.025, -0.02, -0.08))):
        P[IDX[n]] = head + np.array(off)
    for side, sx in (("left", -1), ("right", 1)):
        sh = P[IDX[f"{side}_shoulder"]]
        u = unit(0.35 * sx, 0.94, -0.2)                  # upper arm: up and out, slightly towards the wall
        el = sh + Lu * u
        f = rodrigues(-u, np.cross(u, [0, 0, 1.0]), elbow_deg)   # axis perpendicular to the upper arm
        wr = el + Lf * f
        P[IDX[f"{side}_elbow"]], P[IDX[f"{side}_wrist"]] = el, wr
        P[IDX[f"{side}_index"]] = wr + 0.08 * f + (0.01 * sx, 0, 0)
        P[IDX[f"{side}_pinky"]] = wr + 0.07 * f - (0.01 * sx, 0, 0)
        P[IDX[f"{side}_thumb"]] = wr + 0.05 * f + (0, 0, 0.02)
        hp = P[IDX[f"{side}_hip"]]
        d = unit(0.3 * sx, -0.8, -0.45)                  # thigh: down, out, knee towards the wall
        kn = hp + Lt * d
        axis = np.cross(d, np.array([0, 0, 1.0]))
        e = rodrigues(-d, axis, knee_deg)
        if abs(np.degrees(np.arccos(np.clip(np.dot(-d, e), -1, 1))) - knee_deg) > 1e-6:
            e = rodrigues(-d, axis, -knee_deg)
        an = kn + Ls * e
        P[IDX[f"{side}_knee"]], P[IDX[f"{side}_ankle"]] = kn, an
        P[IDX[f"{side}_heel"]] = an + (0, -0.05, 0.04)
        P[IDX[f"{side}_foot_index"]] = an + (0.02 * sx, -0.06, -0.14)
    return P


def synthetic_track(noise_px=1.0, noise_world=0.004, seed=0):
    """Body translates up-right (1-2 s); then the right hand alone reaches (2.6-3.2 s)."""
    rng = np.random.default_rng(seed)
    t = np.arange(0, 4.0, 1 / FPS)
    T = len(t)
    base = template_pose()
    body = np.stack([0.3 * minjerk(t, 1.0, 1.0), 0.6 * minjerk(t, 1.0, 1.0), np.zeros(T)], axis=1)
    reach = np.stack([-0.2 * minjerk(t, 2.6, 0.6), 0.35 * minjerk(t, 2.6, 0.6), np.zeros(T)], axis=1)
    P = np.repeat(base[None], T, axis=0) + body[:, None, :]
    for n in ("right_wrist", "right_index", "right_pinky", "right_thumb"):
        P[:, IDX[n]] += reach
    hip = P[:, [23, 24]].mean(axis=1, keepdims=True)
    img = np.stack([U0 + P[..., 0] / MPP, V0 - P[..., 1] / MPP], axis=-1)
    world = np.stack([(P[..., 0] - hip[..., 0]), -(P[..., 1] - hip[..., 1]), -(P[..., 2] - hip[..., 2])],
                     axis=-1) / S_WORLD
    img = img + rng.normal(0, noise_px, img.shape)
    world = world + rng.normal(0, noise_world, world.shape)
    vis = np.full((T, 33), 0.95)
    info = VideoInfo("synthetic.mp4", 1080, 1920, FPS, T, T / FPS)
    raw = RawTrack(video=info, fps=FPS, frame_idx=np.arange(T), t=t, cand_img=img[:, None],
                   cand_vis=vis[:, None], cand_pres=vis[:, None], cand_world=world[:, None],
                   H=np.repeat(np.eye(3)[None], T, 0), cam_inliers=np.zeros(T), meta={"true_fps": FPS})
    return raw, P, body, reach, t


def _analyse(**kw):
    raw, P, body, reach, t = synthetic_track(**kw)
    cfg = Config(height_m=H_BODY, render_video=False, report=False)
    return analyze_raw(raw, cfg), P, body, reach, t


def test_calibration_recovers_scale():
    res, *_ = _analyse()
    assert abs(res.calib["metres_per_pixel"] / MPP - 1) < 0.01, res.calib
    assert abs(res.calib["world_to_metres"] / S_WORLD - 1) < 0.01, res.calib


def test_positions_displacement_and_velocity():
    res, P, body, reach, t = _analyse()
    hip = res.kin["hip_center"]
    # X/Y displacement of the body over the clip
    d = hip["pos"][-1, :2] - hip["pos"][0, :2]
    assert np.allclose(d, [0.3, 0.6], atol=0.01), d
    # peak speed of a minimum-jerk move = 1.875 * distance / duration
    expected_peak = 1.875 * np.hypot(0.3, 0.6) / 1.0
    assert abs(np.nanmax(hip["speed_xy"]) / expected_peak - 1) < 0.04, np.nanmax(hip["speed_xy"])
    # velocity components at mid-move
    k = int(np.argmin(np.abs(t - 1.5)))
    v_true = np.array([0.3, 0.6]) * 1.875
    assert np.allclose(hip["vel"][k, :2], v_true, rtol=0.05), hip["vel"][k]
    # direction of motion
    assert abs(hip["heading_deg"][k] - np.degrees(np.arctan2(0.6, 0.3))) < 1.5, hip["heading_deg"][k]
    # still before and after: speed small
    assert np.nanmax(hip["speed_xy"][(t > 0.2) & (t < 0.8)]) < 0.1
    # depth of a knee relative to the hips (+ towards camera)
    zk = np.nanmedian(res.points["right_knee"][:, 2])
    true_zk = P[0, IDX["right_knee"], 2] - P[0, [23, 24], 2].mean()
    assert abs(zk - true_zk) < 0.02, (zk, true_zk)


def test_joint_angles():
    res, *_ = _analyse()
    le = np.nanmedian(res.angles["left_elbow"])
    rk = np.nanmedian(res.angles["right_knee"])
    lk = np.nanmedian(res.angles["left_knee"])
    assert abs(le - 90) < 2.0, le
    assert abs(rk - 120) < 2.0, rk
    assert abs(lk - 120) < 2.0, lk


def test_moves_detected_with_direction_and_speed():
    res, *_ = _analyse()
    rh = [m for m in res.climb["moves"] if m["limb"] == "right_hand"]
    assert len(rh) == 2, rh
    reach = rh[1]
    assert abs(reach["start_s"] - 2.6) < 0.2 and abs(reach["end_s"] - 3.2) < 0.2, reach
    assert abs(reach["distance_m"] - np.hypot(0.2, 0.35)) < 0.02, reach
    assert abs(reach["direction_deg"] - np.degrees(np.arctan2(0.35, -0.2))) < 3, reach
    peak = 1.875 * np.hypot(0.2, 0.35) / 0.6
    assert abs(reach["peak_speed_xy_mps"] / peak - 1) < 0.1, reach
    lh = [m for m in res.climb["moves"] if m["limb"] == "left_hand"]
    assert len(lh) == 1 and abs(lh[0]["direction_deg"] - 63.4) < 3, lh


def test_smoother_frequency_response():
    fs, fc = 30.0, 5.0
    t = np.arange(0, 20, 1 / fs)
    for f, expect in ((1.0, 1.0), (fc, 0.5), (8.0, 1 / (1 + (8 / fc) ** 6))):
        z = np.sin(2 * np.pi * f * t)[:, None]
        y = kalman_smooth(z, np.ones_like(z), t, fc, np.array([1.0]))[:, 0]
        mid = slice(90, -90)
        a = 2 * np.mean(y[mid] * np.sin(2 * np.pi * f * t[mid]))
        b = 2 * np.mean(y[mid] * np.cos(2 * np.pi * f * t[mid]))
        assert abs(np.hypot(a, b) - expect) < 0.02, (f, np.hypot(a, b))
        assert abs(np.degrees(np.arctan2(b, a))) < 1.0          # zero lag


def test_smoother_downweights_occluded_samples():
    rng = np.random.default_rng(1)
    t = np.arange(0, 10, 1 / 30)
    true = 100 * minjerk(t, 4, 1)
    z = true + rng.normal(0, 2, len(t))
    w = np.ones_like(t)
    w[150:180] = 0.1
    z[150:180] += rng.normal(0, 30, 30)       # occluded stretch: much noisier
    y = kalman_smooth(z[:, None], w[:, None], t, 5.0, robust_noise_std(z[:, None], w[:, None]))[:, 0]
    assert np.sqrt(np.mean((y[150:180] - true[150:180]) ** 2)) < 10


def test_left_right_swap_repair():
    raw, *_ = synthetic_track(noise_px=0.5)
    img, world, vis, pres = raw.img, raw.world, raw.vis, raw.pres
    bad_img, bad_world = img.copy(), world.copy()
    for t in range(40, 46):                   # whole-body mirror flip
        for a, b in PAIRS_ALL:
            bad_img[t, [a, b]] = bad_img[t, [b, a]]
            bad_world[t, [a, b]] = bad_world[t, [b, a]]
        bad_world[t, :, 2] *= -1
    for t in range(80, 83):                   # arms only
        for a, b in PAIRS_ARMS:
            bad_img[t, [a, b]] = bad_img[t, [b, a]]
            bad_world[t, [a, b]] = bad_world[t, [b, a]]
    fixed_img, fixed_world, *_ , info = fix_left_right(bad_img, bad_world, vis, pres, raw.detected, 15, "wall")
    assert np.allclose(fixed_img, img), info
    assert np.allclose(fixed_world, world), info
    assert info["body_flips"] == 6 and info["arm_swaps"] == 3, info   # every corrupted frame repaired


def test_climber_chosen_over_spectator():
    raw, P, *_ = synthetic_track()
    T = len(raw.t)
    spect = raw.cand_img[:, 0].copy()
    spect[..., 0] -= 350                       # someone standing to the left ...
    spect *= 1.0
    spect[:, [15, 16], 1] = spect[:, [23, 24], 1].mean(axis=1, keepdims=True)  # ... hands down by the hips
    center = spect.mean(axis=1, keepdims=True)
    spect = center + 1.2 * (spect - center)    # and larger in frame
    cand = np.full((T, 2, 33, 2), np.nan)
    cand[:40, 0] = spect[:40]                   # spectator in slot 0 at the start
    cand[:40, 1] = raw.cand_img[:40, 0]
    cand[40:, 0] = raw.cand_img[40:, 0]         # later only the climber (slot 0)
    vis = np.full((T, 2, 33), 0.95)
    vis[40:, 1] = np.nan
    raw2 = RawTrack(video=raw.video, fps=raw.fps, frame_idx=raw.frame_idx, t=raw.t, cand_img=cand,
                    cand_vis=vis, cand_pres=vis, cand_world=np.repeat(raw.cand_world, 2, axis=1),
                    H=raw.H, cam_inliers=raw.cam_inliers, meta=raw.meta)
    raw2.select()
    assert np.all(raw2.choice[:40] == 1) and np.all(raw2.choice[40:] == 0), raw2.choice


def test_camera_motion_compensation():
    import cv2
    rng = np.random.default_rng(3)
    scene = (rng.random((1400, 2200)) * 255).astype(np.uint8)
    scene = cv2.GaussianBlur(scene, (0, 0), 3)
    scene = cv2.cvtColor(cv2.normalize(scene, None, 0, 255, cv2.NORM_MINMAX), cv2.COLOR_GRAY2BGR)
    W, Hh = 960, 720
    est = CameraMotionEstimator(W, Hh, work_width=640)
    errs = []
    for k in range(60):
        tx, ty = 200 + 6.0 * k, 150 + 2.5 * k            # camera pans right and down
        frame = scene[int(ty):int(ty) + Hh, int(tx):int(tx) + W].copy()
        box = (380 + 3 * k, 200, 560 + 3 * k, 600)       # a moving "climber" that must be ignored
        cv2.rectangle(frame, box[:2], box[2:], (255, 255, 255), -1)
        H, _ = est.update(frame, [box])
        p = np.array([100.0, 100.0, 1.0])
        q = H @ p
        q = q[:2] / q[2]
        truth = p[:2] + [tx - 200, ty - 150]             # same scene point in the first frame
        errs.append(np.linalg.norm(q - truth))
    assert max(errs) < 1.0, max(errs)


if __name__ == "__main__":
    failures = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"PASS  {name}")
            except AssertionError as exc:
                failures += 1
                print(f"FAIL  {name}: {exc}")
    sys.exit(1 if failures else 0)
