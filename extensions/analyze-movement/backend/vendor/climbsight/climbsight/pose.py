"""3D pose estimation backend (MediaPipe Pose Landmarker, BlazePose GHUM 3D).

Each detected person gives 33 landmarks twice:
  * image landmarks: normalised (x, y) in the frame, plus visibility/presence
  * world landmarks: metric 3D coordinates (metres) centred on the mid-hip,
    axes aligned with the camera (x right, y down, z away from the camera).
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

import cv2
import numpy as np

MODEL_URLS = {
    name: ("https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
           f"pose_landmarker_{name}/float16/latest/pose_landmarker_{name}.task")
    for name in ("lite", "full", "heavy")
}
_PREFERENCE = ["heavy", "full", "lite"]


def model_cache_dir() -> Path:
    d = os.environ.get("CLIMBSIGHT_MODEL_DIR")
    return Path(d) if d else Path.home() / ".cache" / "climbsight" / "models"


def _cached_path(name: str) -> Path:
    return model_cache_dir() / f"pose_landmarker_{name}.task"


def download_model(name: str, quiet: bool = False) -> Path:
    if name not in MODEL_URLS:
        raise ValueError(f"Unknown model '{name}'. Choose from {list(MODEL_URLS)} or give a path.")
    dest = _cached_path(name)
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not quiet:
        print(f"Downloading pose model '{name}' -> {dest}", file=sys.stderr)
    fd, tmp = tempfile.mkstemp(dir=dest.parent, suffix=".part")
    os.close(fd)
    try:
        with urllib.request.urlopen(MODEL_URLS[name], timeout=60) as r, open(tmp, "wb") as f:
            shutil.copyfileobj(r, f)
        if os.path.getsize(tmp) < 1_000_000:
            raise IOError("downloaded file is too small to be a model")
        os.replace(tmp, dest)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return dest


def resolve_model(model: str, quiet: bool = False) -> tuple[Path, str, list[str]]:
    """Return (path, model_name, warnings). Downloads on first use.

    If the requested model cannot be downloaded, the best model already in
    the cache is used instead and a warning is returned.
    """
    warnings: list[str] = []
    if os.path.isfile(model):
        return Path(model), Path(model).stem, warnings
    name = model.lower()
    if name not in MODEL_URLS:
        raise ValueError(f"Model '{model}' is neither a file nor one of {list(MODEL_URLS)}")
    path = _cached_path(name)
    if path.is_file() and path.stat().st_size > 1_000_000:
        return path, name, warnings
    try:
        return download_model(name, quiet=quiet), name, warnings
    except Exception as exc:  # network blocked, offline, ...
        for alt in _PREFERENCE:
            p = _cached_path(alt)
            if p.is_file() and p.stat().st_size > 1_000_000:
                warnings.append(f"Could not download the '{name}' pose model ({exc}); "
                                f"using the cached '{alt}' model instead.")
                return p, alt, warnings
        raise RuntimeError(
            f"Could not download the '{name}' pose model: {exc}\n"
            f"Download it manually from {MODEL_URLS[name]}\n"
            f"and either place it at {path} or pass --model /path/to/file.task") from exc


class PoseEstimator:
    """Thin wrapper around MediaPipe's PoseLandmarker in VIDEO (tracking) mode."""

    def __init__(self, model_path: str | Path, num_poses: int = 2,
                 min_detection_confidence: float = 0.4,
                 min_presence_confidence: float = 0.4,
                 min_tracking_confidence: float = 0.4):
        import mediapipe as mp
        from mediapipe.tasks import python as mp_tasks
        from mediapipe.tasks.python import vision

        self._mp = mp
        opts = vision.PoseLandmarkerOptions(
            base_options=mp_tasks.BaseOptions(model_asset_path=str(model_path)),
            running_mode=vision.RunningMode.VIDEO,
            num_poses=int(num_poses),
            min_pose_detection_confidence=float(min_detection_confidence),
            min_pose_presence_confidence=float(min_presence_confidence),
            min_tracking_confidence=float(min_tracking_confidence),
            output_segmentation_masks=False,
        )
        self._landmarker = vision.PoseLandmarker.create_from_options(opts)
        self._last_ts = -1

    def detect(self, frame_bgr: np.ndarray, timestamp_ms: float) -> list[dict]:
        ts = max(int(round(timestamp_ms)), self._last_ts + 1)  # must strictly increase
        self._last_ts = ts
        rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
        image = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        result = self._landmarker.detect_for_video(image, ts)
        people = []
        for lms, wlms in zip(result.pose_landmarks, result.pose_world_landmarks):
            people.append({
                "norm": np.array([[p.x, p.y, p.z] for p in lms], dtype=np.float64),
                "vis": np.array([p.visibility if p.visibility is not None else np.nan for p in lms]),
                "pres": np.array([p.presence if p.presence is not None else np.nan for p in lms]),
                "world": np.array([[p.x, p.y, p.z] for p in wlms], dtype=np.float64),
            })
        return people

    def close(self) -> None:
        try:
            self._landmarker.close()
        except Exception:
            pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
