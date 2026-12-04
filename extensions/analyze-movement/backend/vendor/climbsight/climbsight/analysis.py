"""End-to-end pipeline: raw pose track -> cleaned 3D kinematics -> climbing metrics."""
from __future__ import annotations

import sys
import warnings
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from . import calibrate, clean, climbing, kinematics
from .config import Config
from .extract import RawTrack, extract
from .skeleton import all_points
from .stabilize import apply_h


@dataclass
class Result:
    t: np.ndarray                      # (T,) seconds from start of clip
    frame_idx: np.ndarray              # (T,) original video frame numbers
    fps: float
    points: dict                       # name -> (T,3) wall-frame metres
    kin: dict                          # name -> kinematics dict
    confidence: dict                   # name -> (T,) 0..1 (smoothed landmark visibility)
    angles: dict                       # joint angles (deg) and rates (deg/s)
    body: dict                         # body orientation measures
    climb: dict                        # contacts, holds, moves, hip-wall distance
    summary: dict
    calib: dict
    frame_px: np.ndarray               # (T,33,2) smoothed landmarks in each frame's own pixels
    ref_px: np.ndarray                 # (T,33,2) smoothed landmarks in reference-frame pixels
    detected: np.ndarray               # (T,) bool: pose found by the model in this frame
    raw: RawTrack
    config: Config
    info: dict = field(default_factory=dict)

    def tables(self):
        """pandas DataFrames: limbs, landmarks, angles, moves, holds."""
        from .export import build_tables
        return build_tables(self)


def _nanmedian(a, axis=None):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return np.nanmedian(a, axis=axis)


def _smooth_confidence(vis: np.ndarray, fps: float, window_s: float = 0.2) -> np.ndarray:
    import pandas as pd
    w = max(1, int(round(window_s * fps)) | 1)
    return pd.DataFrame(vis).rolling(w, center=True, min_periods=1).mean().to_numpy()


def _quality(res_parts: dict) -> dict:
    """Tracking-quality indicators and plain-language warnings."""
    q = res_parts
    warn = []
    if q["pose_detected_frac"] < 0.85:
        warn.append(f"The climber was only found in {q['pose_detected_frac']:.0%} of frames.")
    if q["body_height_px"] < 250:
        warn.append(f"The climber is small in the frame (~{q['body_height_px']:.0f} px tall); "
                    "film closer or at higher resolution for reliable limb data.")
    if q["end_effector_confidence"] < 0.6:
        warn.append("Hands/feet are often occluded; their positions are partly estimated.")
    if q["still_hand_noise_mps"] > 0.25:
        warn.append("Landmark jitter is high; speeds below ~0.3 m/s are within the noise.")
    if q["label_corrections_per_min"] > 20:
        warn.append("The pose model frequently confused left and right limbs.")
    if q["implausible_speed_frac"] > 0:
        warn.append(f"Limb speeds above 10 m/s occur in {q['implausible_speed_frac']:.1%} of frames; "
                    "these are tracking glitches, so treat peak speeds with caution.")
    score = sum([q["pose_detected_frac"] >= 0.9, q["body_height_px"] >= 350,
                 q["end_effector_confidence"] >= 0.7, q["still_hand_noise_mps"] <= 0.15,
                 q["label_corrections_per_min"] <= 5, q["implausible_speed_frac"] < 0.005])
    q["rating"] = "good" if score >= 5 else ("fair" if score >= 3 else "poor")
    q["warnings"] = warn
    return q


def analyze_raw(raw: RawTrack, cfg: Config) -> Result:
    if raw.choice is None or cfg.select_xy is not None:
        raw.select(cfg.select_xy)
    fps = raw.fps
    t = raw.t - raw.t[0]
    max_gap = max(1, int(round(cfg.max_gap_s * fps)))
    detected = raw.detected
    if detected.sum() < max(5, 0.05 * len(detected)):
        raise RuntimeError(
            f"No climber was found (a person was detected in {int(detected.sum())} of {len(detected)} frames). "
            "Check that the climber's whole body is visible, or try --model heavy.")

    # 1. left/right consistency
    img, world, vis, pres, lr_info = clean.fix_left_right(raw.img, raw.world, raw.vis, raw.pres,
                                                          detected, max_gap, cfg.facing)
    # 2. stabilised reference-frame pixels
    ref = apply_h(raw.H, img)

    # 3. spike removal (Hampel), threshold scaled to body size
    torso_px = np.linalg.norm(ref[:, [11, 12]].mean(1) - ref[:, [23, 24]].mean(1), axis=1)
    torso_px = np.where(np.isfinite(torso_px), torso_px, _nanmedian(torso_px))
    win = int(round(cfg.hampel_window_s * fps))
    out_ref = clean.hampel(ref, win, cfg.hampel_k, 0.06 * torso_px).any(axis=-1)
    out_world = clean.hampel(world, win, cfg.hampel_k, 0.04).any(axis=-1)
    ref[out_ref] = np.nan
    world[out_world] = np.nan

    # 4. smoothing (zero lag, visibility-weighted) + bridging of short gaps
    w = np.where(detected[:, None], vis, np.nan)
    obs = np.isfinite(ref).all(axis=-1) & np.isfinite(world).all(axis=-1)
    if cfg.smoother == "butterworth":
        ref, _ = clean.interpolate_gaps(ref, max_gap)
        world, _ = clean.interpolate_gaps(world, max_gap)
        ref = clean.lowpass(ref, fps, cfg.cutoff_hz)
        world[..., :2] = clean.lowpass(world[..., :2], fps, cfg.cutoff_hz)
        world[..., 2:] = clean.lowpass(world[..., 2:], fps, cfg.depth_cutoff_hz)
    else:
        wb = np.broadcast_to(w[..., None], ref.shape)
        ref = clean.kalman_smooth(ref, w[..., None], t, cfg.cutoff_hz, clean.robust_noise_std(ref, wb))
        wz = np.broadcast_to(w[..., None], world.shape)
        sig_w = clean.robust_noise_std(world, wz)
        world_xy = clean.kalman_smooth(world[..., :2], w[..., None], t, cfg.cutoff_hz, sig_w[..., :2])
        world_z = clean.kalman_smooth(world[..., 2:], w[..., None], t, cfg.depth_cutoff_hz, sig_w[..., 2:])
        world = np.concatenate([world_xy, world_z], axis=-1)
        ref = clean.mask_long_gaps(ref, obs[..., None], max_gap)
        world = clean.mask_long_gaps(world, obs[..., None], max_gap)
    conf_lm = _smooth_confidence(np.where(np.isfinite(ref[..., 0]), np.nan_to_num(w, nan=0.0), np.nan), fps)

    # 5. calibration and the wall frame
    mpp, src = cfg.metres_per_pixel, None
    if cfg.calib_points:
        mpp, src = calibrate.two_point_scale(*cfg.calib_points), "two-point calibration"
    calib = calibrate.estimate_calibration(ref, world, cfg.height_m, mpp, src)
    have = np.isfinite(ref[:, [11, 12, 23, 24], 0]).all(axis=1)
    first = np.where(have)[0]
    if not len(first):
        raise RuntimeError("The climber was not detected in enough frames to analyse.")
    origin = ref[first[0], [23, 24]].mean(axis=0)
    pos = calibrate.to_wall_frame(ref, world, calib, origin)

    # 6. points, kinematics, angles
    points = all_points(pos)
    conf = {k: v[:, 0] for k, v in all_points(conf_lm[..., None]).items()}
    kin = {name: kinematics.point_kinematics(p, t) for name, p in points.items()}
    angles = kinematics.joint_angles(points, t)
    body = kinematics.body_measures(points, t)

    # 7. climbing analysis (occluded stretches are treated as unknown)
    climb = climbing.analyse_climb(kin, conf, t, fps, cfg)
    summary = climbing.summarise(t, fps, kin, conf, climb, angles, body, cfg, detected)

    # 8. tracking quality
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        body_h = np.nanmax(img[:, :, 1], axis=1) - np.nanmin(img[:, :, 1], axis=1)  # frame pixels
    hand_still = np.concatenate([kin[h]["speed_xy"][climb["contacts"][h]] for h in ("left_hand", "right_hand")])
    minutes = max(t[-1] - t[0], 1e-6) / 60.0
    n_fix = lr_info["body_flips"] + lr_info["arm_swaps"] + lr_info["leg_swaps"]
    quality = _quality({
        "pose_detected_frac": float(np.mean(detected)),
        "body_height_px": float(_nanmedian(body_h)),
        "end_effector_confidence": float(np.nanmean([np.nanmean(conf[k]) for k in
                                                     ("left_hand", "right_hand", "left_foot", "right_foot")])),
        "still_hand_noise_mps": float(_nanmedian(hand_still)) if hand_still.size else float("nan"),
        "label_corrections_per_min": float(n_fix / minutes),
        "implausible_speed_frac": float(np.mean(np.any(np.stack(
            [(kin[k]["speed_xy"] > 10.0) & (conf[k] >= cfg.min_confidence)
             for k in ("left_hand", "right_hand", "left_foot", "right_foot")], axis=1), axis=1))),
        "spikes_removed_frac": float((out_ref.sum() + out_world.sum()) / max(1, 2 * detected.sum() * 33)),
    })

    frame_px = apply_h(np.linalg.inv(raw.H), ref)
    info = {
        "left_right": lr_info,
        "camera": raw.meta.get("camera", {}),
        "model": raw.meta.get("model"),
        "model_warnings": raw.meta.get("model_warnings", []),
        "origin_ref_px": origin.tolist(),
        "people_detected_max": int(raw.n_people.max()),
    }
    summary = {
        "video": Path(raw.video.path).name,
        "resolution": [raw.video.width, raw.video.height],
        "clip_start_s": float(raw.frame_idx[0] / raw.video.fps),
        **summary,
        "tracking_quality": quality,
        "calibration": calib,
        "processing": info,
    }
    return Result(t=t, frame_idx=raw.frame_idx, fps=fps, points=points, kin=kin, confidence=conf,
                  angles=angles, body=body, climb=climb, summary=summary, calib=calib,
                  frame_px=frame_px, ref_px=ref, detected=detected, raw=raw, config=cfg, info=info)


def _cache_key(video: Path, cfg: Config) -> dict:
    st = video.stat()
    return {"video": str(video.resolve()), "size": st.st_size, "mtime": int(st.st_mtime),
            "model": cfg.model, "start": cfg.start_s, "end": cfg.end_s, "stride": cfg.stride,
            "fps": cfg.fps, "camera_motion": cfg.camera_motion, "num_poses": cfg.num_poses,
            "max_side": cfg.max_side}


def analyze_video(video: str | Path, out_dir: str | Path | None = None, config: Config | None = None,
                  reuse: bool = True, verbose: bool = True) -> Result:
    """Analyse a climbing video. Writes all outputs to ``out_dir`` if given."""
    cfg = config or Config()
    video = Path(video)
    if not video.is_file():
        raise FileNotFoundError(video)
    out = Path(out_dir) if out_dir else None
    raw = None
    key = _cache_key(video, cfg)
    if out:
        out.mkdir(parents=True, exist_ok=True)
        cache = out / "raw_pose.npz"
        if reuse and cache.exists():
            try:
                cand = RawTrack.load(cache)
                if cand.meta.get("cache_key") == key:
                    raw = cand
                    if verbose:
                        print("  re-using the cached pose track (raw_pose.npz)", file=sys.stderr)
            except Exception:
                raw = None
    if raw is None:
        if verbose:
            print(f"Analysing {video.name}", file=sys.stderr)
        raw = extract(video, cfg, verbose=verbose)
        raw.meta["cache_key"] = key
        if out:
            raw.save(out / "raw_pose.npz")
    res = analyze_raw(raw, cfg)
    if out:
        from .export import write_outputs
        write_outputs(res, out, video, verbose=verbose)
    return res
