"""Camera-motion compensation.

Climbing clips are often filmed hand-held or with a camera that pans to
follow the climber. To express motion relative to the *wall* rather than the
image, background features (holds, wall texture) are tracked outside the
climber's bounding box and a similarity (or homography) transform from every
frame to the first frame is estimated.

Tracking is keyframe-based: features found in a keyframe are followed with
pyramidal Lucas-Kanade optical flow and each frame is registered directly to
the keyframe, so error only accumulates when a new keyframe is needed.
"""
from __future__ import annotations

import cv2
import numpy as np


def _expand_boxes(boxes, scale, shape, pad_frac=0.15):
    h, w = shape
    out = []
    for x0, y0, x1, y1 in boxes:
        bw, bh = x1 - x0, y1 - y0
        pad = pad_frac * max(bw, bh) + 10
        out.append((int(max(0, (x0 - pad) * scale)), int(max(0, (y0 - pad) * scale)),
                    int(min(w, (x1 + pad) * scale)), int(min(h, (y1 + pad) * scale))))
    return out


def _in_boxes(pts, boxes):
    inside = np.zeros(len(pts), bool)
    for x0, y0, x1, y1 in boxes:
        inside |= (pts[:, 0] >= x0) & (pts[:, 0] <= x1) & (pts[:, 1] >= y0) & (pts[:, 1] <= y1)
    return inside


class CameraMotionEstimator:
    def __init__(self, width: int, height: int, model: str = "similarity",
                 work_width: int = 640, max_corners: int = 600):
        self.scale = min(1.0, work_width / float(width))
        self.model = model
        self.max_corners = max_corners
        S = np.diag([self.scale, self.scale, 1.0])
        self._S, self._S_inv = S, np.linalg.inv(S)
        self._prev_gray = None
        self._kf_pts = np.empty((0, 2), np.float32)
        self._cur_pts = np.empty((0, 2), np.float32)
        self._kf_n0 = 0
        self._H_kf = np.eye(3)     # keyframe -> reference (work resolution)
        self._H_prev = np.eye(3)
        self.n_keyframes = 0
        self.n_failures = 0

    def _new_keyframe(self, gray, boxes, H):
        mask = np.full(gray.shape, 255, np.uint8)
        for x0, y0, x1, y1 in boxes:
            mask[y0:y1, x0:x1] = 0
        b = 6
        mask[:b], mask[-b:], mask[:, :b], mask[:, -b:] = 0, 0, 0, 0
        pts = cv2.goodFeaturesToTrack(gray, self.max_corners, 0.01, 8, mask=mask, blockSize=7)
        pts = pts.reshape(-1, 2).astype(np.float32) if pts is not None else np.empty((0, 2), np.float32)
        self._kf_pts, self._cur_pts = pts, pts.copy()
        self._kf_n0 = len(pts)
        self._H_kf = H.copy()
        self.n_keyframes += 1

    def update(self, frame_bgr: np.ndarray, person_boxes) -> tuple[np.ndarray, int]:
        """Return (H, n_inliers): H maps this frame's pixels to reference-frame pixels."""
        small = cv2.resize(frame_bgr, None, fx=self.scale, fy=self.scale, interpolation=cv2.INTER_AREA) \
            if self.scale < 1 else frame_bgr
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        boxes = _expand_boxes(person_boxes, self.scale, gray.shape)

        if self._prev_gray is None:
            self._new_keyframe(gray, boxes, np.eye(3))
            self._prev_gray = gray
            return np.eye(3), len(self._kf_pts)

        n_in = 0
        H_cur_kf = None
        if len(self._cur_pts) >= 8:
            lk = dict(winSize=(21, 21), maxLevel=3,
                      criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01))
            p1, st1, _ = cv2.calcOpticalFlowPyrLK(self._prev_gray, gray, self._cur_pts, None, **lk)
            p0, st2, _ = cv2.calcOpticalFlowPyrLK(gray, self._prev_gray, p1, None, **lk)
            fb = np.linalg.norm(p0 - self._cur_pts, axis=1)
            good = (st1.ravel() == 1) & (st2.ravel() == 1) & (fb < 1.0)
            good &= ~_in_boxes(p1, boxes)
            self._kf_pts, self._cur_pts = self._kf_pts[good], p1[good]

        if len(self._cur_pts) >= 12:
            if self.model == "homography":
                M, inl = cv2.findHomography(self._cur_pts, self._kf_pts, cv2.RANSAC, 2.0)
            else:
                A, inl = cv2.estimateAffinePartial2D(self._cur_pts, self._kf_pts, method=cv2.RANSAC,
                                                     ransacReprojThreshold=2.0, maxIters=2000,
                                                     confidence=0.995)
                M = None if A is None else np.vstack([A, [0, 0, 1]])
            if M is not None and inl is not None:
                inl = inl.ravel().astype(bool)
                n_in = int(inl.sum())
                if n_in >= 10:
                    H_cur_kf = M
                    self._kf_pts, self._cur_pts = self._kf_pts[inl], self._cur_pts[inl]

        if H_cur_kf is None:
            self.n_failures += 1
            H = self._H_prev
            need_kf = True
        else:
            H = self._H_kf @ H_cur_kf
            need_kf = n_in < max(40, int(0.4 * self._kf_n0))
        if need_kf:
            self._new_keyframe(gray, boxes, H)
        self._prev_gray = gray
        self._H_prev = H
        return self._S_inv @ H @ self._S, n_in


def motion_extent(H_all: np.ndarray, width: int, height: int) -> dict:
    """How far the camera moved: displacement of frame corners under each H."""
    corners = np.array([[0, 0, 1], [width, 0, 1], [0, height, 1], [width, height, 1],
                        [width / 2, height / 2, 1]], float).T
    disp = []
    for H in H_all:
        if not np.all(np.isfinite(H)):
            continue
        p = H @ corners
        p = p[:2] / p[2]
        disp.append(np.linalg.norm(p - corners[:2], axis=0).mean())
    disp = np.array(disp) if disp else np.zeros(1)
    A = H_all[:, :2, :2]
    sc = np.sqrt(np.abs(np.linalg.det(A)))
    rot = np.degrees(np.arctan2(A[:, 1, 0], A[:, 0, 0]))
    return {
        "max_shift_px": float(np.nanmax(disp)),
        "max_shift_frac": float(np.nanmax(disp) / np.hypot(width, height)),
        "max_rotation_deg": float(np.nanmax(np.abs(rot))),
        "scale_range": [float(np.nanmin(sc)), float(np.nanmax(sc))],
    }


def apply_h(H: np.ndarray, pts: np.ndarray) -> np.ndarray:
    """Apply per-frame transforms. H (T,3,3), pts (T,N,2) -> (T,N,2)."""
    ones = np.ones(pts.shape[:-1] + (1,))
    ph = np.concatenate([pts, ones], axis=-1)            # (T,N,3)
    q = np.einsum("tij,tnj->tni", H, ph)
    return q[..., :2] / q[..., 2:3]
