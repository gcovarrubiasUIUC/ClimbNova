"""Video reading helpers."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterator

import cv2
import numpy as np


@dataclass
class VideoInfo:
    path: str
    width: int
    height: int
    fps: float          # frame rate stored in the container
    n_frames: int
    duration_s: float

    def to_dict(self) -> dict:
        return asdict(self)


def probe(path: str | Path) -> VideoInfo:
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise IOError(f"Could not open video: {path}")
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or not np.isfinite(fps) or fps <= 0:
        fps = 30.0
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    ok, frame = cap.read()  # decoded size already includes rotation metadata
    cap.release()
    if not ok:
        raise IOError(f"Could not decode any frame from: {path}")
    h, w = frame.shape[:2]
    return VideoInfo(str(path), int(w), int(h), float(fps), n, n / fps if n else 0.0)


def iter_frames(path: str | Path, start_s: float | None = None, end_s: float | None = None,
                stride: int = 1) -> Iterator[tuple[int, np.ndarray]]:
    """Yield (frame_index, BGR frame). Frame indices refer to the original video."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise IOError(f"Could not open video: {path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    first = int(round(start_s * fps)) if start_s else 0
    last = int(round(end_s * fps)) if end_s else None
    stride = max(1, int(stride))
    i = 0
    try:
        while True:
            if last is not None and i >= last:
                break
            if i < first or (i - first) % stride:
                if not cap.grab():
                    break
                i += 1
                continue
            ok, frame = cap.read()
            if not ok:
                break
            yield i, frame
            i += 1
    finally:
        cap.release()


def resize_max_side(frame: np.ndarray, max_side: int | None) -> np.ndarray:
    if not max_side:
        return frame
    h, w = frame.shape[:2]
    s = max_side / max(h, w)
    if s >= 1.0:
        return frame
    return cv2.resize(frame, (int(round(w * s)), int(round(h * s))), interpolation=cv2.INTER_AREA)
