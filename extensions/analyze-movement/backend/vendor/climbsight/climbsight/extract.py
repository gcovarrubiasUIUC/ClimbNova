"""Single pass over the video: 3D pose per frame + camera motion.

Every person the pose model finds is kept; the climber is chosen afterwards
(see ``tracking.select_climber``). The result (``RawTrack``) is cached to
``raw_pose.npz`` so the analysis can be re-run with different settings
without running the neural network again.
"""
from __future__ import annotations

import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .config import Config
from .pose import PoseEstimator, resolve_model
from .skeleton import N_LANDMARKS
from .stabilize import CameraMotionEstimator, motion_extent
from .tracking import select_climber
from .video import VideoInfo, iter_frames, probe, resize_max_side

CACHE_VERSION = 3


@dataclass
class RawTrack:
    video: VideoInfo
    fps: float                    # sample rate of the track (true fps / stride)
    frame_idx: np.ndarray         # (T,) original frame numbers
    t: np.ndarray                 # (T,) seconds (real time)
    cand_img: np.ndarray          # (T,P,33,2) image pixels of every detected person (NaN = empty)
    cand_vis: np.ndarray          # (T,P,33) visibility 0..1
    cand_pres: np.ndarray         # (T,P,33) presence 0..1
    cand_world: np.ndarray        # (T,P,33,3) metres-like, mid-hip origin, camera axes
    H: np.ndarray                 # (T,3,3) frame pixels -> reference-frame pixels
    cam_inliers: np.ndarray       # (T,)
    choice: np.ndarray = None     # (T,) index of the climber among candidates, -1 = none
    meta: dict = field(default_factory=dict)

    # --- the selected climber ------------------------------------------------
    def select(self, hint_xy=None) -> None:
        self.choice = select_climber(self.cand_img, self.cand_vis, hint_xy)

    def _pick(self, arr):
        if self.choice is None:
            self.select()
        T = len(arr)
        out = np.full((T,) + arr.shape[2:], np.nan)
        ok = self.choice >= 0
        out[ok] = arr[np.arange(T)[ok], self.choice[ok]]
        return out

    @property
    def img(self):
        return self._pick(self.cand_img)

    @property
    def vis(self):
        return self._pick(self.cand_vis)

    @property
    def pres(self):
        return self._pick(self.cand_pres)

    @property
    def world(self):
        return self._pick(self.cand_world)

    @property
    def detected(self):
        if self.choice is None:
            self.select()
        return self.choice >= 0

    @property
    def n_people(self):
        return np.isfinite(self.cand_img[:, :, 0, 0]).sum(axis=1)

    # --- persistence ----------------------------------------------------------
    def save(self, path: str | Path) -> None:
        meta = dict(self.meta, video=self.video.to_dict(), fps=self.fps, version=CACHE_VERSION)
        np.savez_compressed(path, frame_idx=self.frame_idx, t=self.t, cand_img=self.cand_img.astype(np.float32),
                            cand_vis=self.cand_vis.astype(np.float32), cand_pres=self.cand_pres.astype(np.float32),
                            cand_world=self.cand_world.astype(np.float32), H=self.H,
                            cam_inliers=self.cam_inliers, meta=np.array(json.dumps(meta)))

    @classmethod
    def load(cls, path: str | Path) -> "RawTrack":
        z = np.load(path, allow_pickle=False)
        meta = json.loads(str(z["meta"]))
        if meta.get("version") != CACHE_VERSION:
            raise ValueError("cache version mismatch")
        video = VideoInfo(**meta.pop("video"))
        fps = meta.pop("fps")
        meta.pop("version", None)
        return cls(video=video, fps=fps, frame_idx=z["frame_idx"], t=z["t"],
                   cand_img=z["cand_img"].astype(float), cand_vis=z["cand_vis"].astype(float),
                   cand_pres=z["cand_pres"].astype(float), cand_world=z["cand_world"].astype(float),
                   H=z["H"], cam_inliers=z["cam_inliers"], meta=meta)


def _bbox(px: np.ndarray) -> tuple[float, float, float, float]:
    ok = np.isfinite(px).all(axis=1)
    x0, y0 = px[ok].min(axis=0)
    x1, y1 = px[ok].max(axis=0)
    return float(x0), float(y0), float(x1), float(y1)


def extract(video_path: str | Path, cfg: Config, verbose: bool = True) -> RawTrack:
    info = probe(video_path)
    true_fps = float(cfg.fps) if cfg.fps else info.fps  # differs from info.fps for slow motion
    model_path, model_name, warnings = resolve_model(cfg.model, quiet=not verbose)
    for w in warnings:
        print("WARNING:", w, file=sys.stderr)

    cam = None
    cam_mode = cfg.camera_motion
    if cam_mode != "off":
        cam = CameraMotionEstimator(info.width, info.height,
                                    model="homography" if cam_mode == "homography" else "similarity")
    P = max(1, int(cfg.num_poses))
    frames, times, Hs, inl = [], [], [], []
    c_img, c_vis, c_pres, c_world = [], [], [], []

    est = PoseEstimator(model_path, P, cfg.min_detection_confidence,
                        cfg.min_presence_confidence, cfg.min_tracking_confidence)
    t_start = time.time()
    try:
        for n, (fi, frame) in enumerate(iter_frames(video_path, cfg.start_s, cfg.end_s, cfg.stride)):
            h, w = frame.shape[:2]
            t_video = fi / info.fps       # playback time (what the tracker sees)
            t_real = fi / true_fps        # physical time used for all kinematics
            people = est.detect(resize_max_side(frame, cfg.max_side), t_video * 1000.0)
            ci = np.full((P, N_LANDMARKS, 2), np.nan)
            cv = np.full((P, N_LANDMARKS), np.nan)
            cp = np.full((P, N_LANDMARKS), np.nan)
            cw = np.full((P, N_LANDMARKS, 3), np.nan)
            boxes = []
            for k, p in enumerate(people[:P]):
                px = p["norm"][:, :2] * np.array([w, h])
                ci[k], cv[k], cp[k], cw[k] = px, p["vis"], p["pres"], p["world"]
                boxes.append(_bbox(px))
            H, n_in = cam.update(frame, boxes) if cam is not None else (np.eye(3), 0)
            frames.append(fi); times.append(t_real); Hs.append(H); inl.append(n_in)
            c_img.append(ci); c_vis.append(cv); c_pres.append(cp); c_world.append(cw)
            if verbose and n % 25 == 0:
                el = time.time() - t_start
                msg = f"\r  pose: frame {fi}" + (f" / {info.n_frames}" if info.n_frames else "")
                print(msg + f"  ({(n + 1) / max(el, 1e-6):.1f} frames/s)", end="", file=sys.stderr, flush=True)
    finally:
        est.close()
    if verbose:
        print(f"\r  pose: {len(frames)} frames in {time.time() - t_start:.1f}s" + " " * 24, file=sys.stderr)
    if not frames:
        raise RuntimeError("No frames were read from the video (check --start/--end).")

    H_all = np.array(Hs)
    extent = motion_extent(H_all, info.width, info.height)
    static = extent["max_shift_frac"] < 0.004 and extent["max_rotation_deg"] < 0.3
    if cam is None:
        cam_state = "off"
    elif cam_mode == "auto" and static:
        H_all = np.repeat(np.eye(3)[None], len(frames), axis=0)
        cam_state = "static (no compensation needed)"
    else:
        cam_state = "compensated"
    meta = {
        "model": model_name,
        "model_warnings": warnings,
        "true_fps": true_fps,
        "stride": cfg.stride,
        "camera": {"state": cam_state, **extent,
                   "keyframes": cam.n_keyframes if cam else 0,
                   "failures": cam.n_failures if cam else 0},
    }
    raw = RawTrack(video=info, fps=true_fps / max(cfg.stride, 1), frame_idx=np.array(frames),
                   t=np.array(times), cand_img=np.array(c_img), cand_vis=np.array(c_vis),
                   cand_pres=np.array(c_pres), cand_world=np.array(c_world), H=H_all,
                   cam_inliers=np.array(inl), meta=meta)
    return raw
