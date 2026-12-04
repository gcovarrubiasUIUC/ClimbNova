"""Choosing the climber among the people the pose model detects.

Gyms are busy: spectators, belayers and other climbers often appear in the
frame. Every detected person is kept during extraction; afterwards a Viterbi
pass picks one person per frame that (a) looks like a climber - hands
raised, large in frame, well visible - and (b) moves continuously, with a
cost for jumping between people.
"""
from __future__ import annotations

import warnings

import numpy as np


def _climber_score(img: np.ndarray, vis: np.ndarray, size: np.ndarray, size_ref: float) -> np.ndarray:
    """Per-candidate emission score. img (P,33,2), vis (P,33), size (P,)."""
    ok = np.isfinite(img[:, 0, 0])
    nose_y = img[:, 0, 1]
    sh_y = img[:, [11, 12], 1].mean(axis=1)
    wr_y = img[:, [15, 16], 1]
    raised = ((wr_y < sh_y[:, None]).sum(axis=1)) / 2.0          # 0, 0.5, 1 (image y points down)
    above_head = ((wr_y < nose_y[:, None]).sum(axis=1)) / 2.0
    rel_size = np.clip(size / max(size_ref, 1.0), 0, 2)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        v = np.nanmean(vis, axis=1)
    score = 1.0 + 0.4 * raised + 0.4 * above_head + 0.5 * rel_size + 0.3 * np.nan_to_num(v)
    return np.where(ok, score, -np.inf)


def select_climber(cand_img: np.ndarray, cand_vis: np.ndarray, hint_xy=None,
                   switch_cost: float = 2.0, none_cost: float = 0.6) -> np.ndarray:
    """Return (T,) index of the chosen candidate per frame (-1 = nobody).

    cand_img: (T,P,33,2) pixels (NaN for empty slots); cand_vis: (T,P,33).
    hint_xy: optional (x, y) pixel near the climber's hips in the first frame
    where they are visible; strongly favours the matching person.
    """
    T, P = cand_img.shape[:2]
    hips = cand_img[:, :, [23, 24]].mean(axis=2)                      # (T,P,2)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)               # empty candidate slots
        lo = np.nanmin(cand_img, axis=2)
        hi = np.nanmax(cand_img, axis=2)
        size = np.nanmax(hi - lo, axis=2)                              # (T,P)
    size_ref = float(np.nanmedian(size)) if np.isfinite(size).any() else 1.0

    # states 0..P-1 = candidates, P = nobody
    S = P + 1
    emis = np.full((T, S), -np.inf)
    for t in range(T):
        emis[t, :P] = _climber_score(cand_img[t], cand_vis[t], np.nan_to_num(size[t]), size_ref)
        emis[t, P] = 0.0
    if hint_xy is not None:
        first = next((t for t in range(T) if np.isfinite(hips[t, :, 0]).any()), None)
        if first is not None:
            d = np.linalg.norm(hips[first] - np.asarray(hint_xy, float), axis=1) / size_ref
            k = int(np.nanargmin(np.where(np.isfinite(d), d, np.inf)))
            emis[first, :P] = np.where(np.arange(P) == k, emis[first, :P] + 50.0, -np.inf)

    score = emis[0].copy()
    back = np.zeros((T, S), dtype=np.int16)
    last_pos = np.where(np.isfinite(hips[0]), hips[0], np.nan)         # position per state (P,2)
    last_pos = np.vstack([last_pos, [[np.nan, np.nan]]])
    for t in range(1, T):
        new = np.full(S, -np.inf)
        new_pos = np.full((S, 2), np.nan)
        for j in range(S):
            if not np.isfinite(emis[t, j]):
                continue
            best, arg = -np.inf, 0
            for i in range(S):
                if not np.isfinite(score[i]):
                    continue
                if j == P:
                    trans = none_cost if i != P else 0.0
                else:
                    trans = none_cost if i == P else 0.0
                    if np.isfinite(last_pos[i, 0]):
                        d = np.linalg.norm(hips[t, j] - last_pos[i]) / size_ref
                        trans += switch_cost * max(0.0, d - 0.15)
                v = score[i] - trans
                if v > best:
                    best, arg = v, i
            new[j] = best + emis[t, j]
            back[t, j] = arg
            # remember the last known position along the best path into state j
            new_pos[j] = hips[t, j] if j < P else last_pos[arg]
        score, last_pos = new, new_pos
    path = np.empty(T, dtype=int)
    path[-1] = int(np.argmax(score))
    for t in range(T - 1, 0, -1):
        path[t - 1] = back[t, path[t]]
    path[path == P] = -1
    return path
