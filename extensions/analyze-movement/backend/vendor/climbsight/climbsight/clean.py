"""Signal cleaning: left/right label fixes, spike removal, gap filling, smoothing."""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.signal import butter, sosfiltfilt

from .skeleton import PAIRS_ALL, PAIRS_ARMS, PAIRS_LEGS


# ---------------------------------------------------------------------------
# Left / right consistency
# ---------------------------------------------------------------------------
def _swap(arrays, t, pairs):
    for arr in arrays:
        for a, b in pairs:
            arr[t, [a, b]] = arr[t, [b, a]]


def _pair_cost(img, t, prev, pairs, swapped):
    c = 0.0
    for a, b in pairs:
        if swapped:
            c += np.linalg.norm(img[t, b] - img[prev, a]) + np.linalg.norm(img[t, a] - img[prev, b])
        else:
            c += np.linalg.norm(img[t, a] - img[prev, a]) + np.linalg.norm(img[t, b] - img[prev, b])
    return c


def fix_left_right(img, world, vis, pres, detected, max_gap_frames: int, facing: str = "wall"):
    """Correct left/right label swaps.

    1. Frame-to-frame continuity: if swapping labels makes the skeleton much
       closer to the previous frame, swap (whole body, then arms, then legs).
       A whole-body flip means the model changed its belief about which way
       the climber faces, so the depth axis is mirrored as well.
    2. Facing prior: climbing footage is usually filmed from behind. With
       ``facing='wall'`` the labelling is made consistent with that for the
       whole clip (``'camera'`` for the opposite, ``'auto'`` trusts the model).
    """
    img, world, vis, pres = img.copy(), world.copy(), vis.copy(), pres.copy()
    arrays = (img, world, vis, pres)
    counts = {"body_flips": 0, "arm_swaps": 0, "leg_swaps": 0, "global_flip": False}
    prev = None
    torso_pairs = [(11, 12), (23, 24)]
    for t in range(len(img)):
        if not detected[t]:
            continue
        if prev is not None and t - prev <= max_gap_frames:
            sc = np.linalg.norm(img[prev, [11, 12]].mean(0) - img[prev, [23, 24]].mean(0))
            sc = sc if np.isfinite(sc) and sc > 1 else 50.0
            keep = _pair_cost(img, t, prev, torso_pairs, False)
            swp = _pair_cost(img, t, prev, torso_pairs, True)
            if swp < 0.5 * keep and keep - swp > 0.25 * sc:
                _swap(arrays, t, PAIRS_ALL)
                world[t, :, 2] *= -1.0
                counts["body_flips"] += 1
            for key, pairs in (("arm_swaps", PAIRS_ARMS), ("leg_swaps", PAIRS_LEGS)):
                keep = _pair_cost(img, t, prev, pairs, False)
                swp = _pair_cost(img, t, prev, pairs, True)
                if swp < 0.5 * keep and keep - swp > 0.3 * sc:
                    _swap(arrays, t, pairs)
                    counts[key] += 1
        prev = t

    # Facing prior (decided on frames where the shoulders are clearly separated).
    d = detected
    sw = img[d, 12, 0] - img[d, 11, 0]   # >0: climber's left shoulder is image-left (back view)
    torso = np.linalg.norm(img[d][:, [11, 12]].mean(1) - img[d][:, [23, 24]].mean(1), axis=1)
    clear = np.abs(sw) > 0.35 * torso
    frac_away = float(np.mean(sw[clear] > 0)) if clear.sum() >= 5 else np.nan
    counts["frac_frames_back_view"] = frac_away
    want_away = {"wall": True, "camera": False}.get(facing)
    if want_away is not None and np.isfinite(frac_away):
        wrong = frac_away < 0.35 if want_away else frac_away > 0.65
        if wrong:
            for t in np.where(d)[0]:
                _swap(arrays, t, PAIRS_ALL)
            world[:, :, 2] *= -1.0
            counts["global_flip"] = True
    return img, world, vis, pres, counts


# ---------------------------------------------------------------------------
# Spike removal, gap filling, low-pass filtering (all along axis 0 = time)
# ---------------------------------------------------------------------------
def _as2d(a):
    shp = a.shape
    return a.reshape(shp[0], -1), shp


def hampel(arr: np.ndarray, window: int, k: float, min_dev: np.ndarray | float) -> np.ndarray:
    """Return a boolean mask of outliers (same shape as arr).

    A sample is an outlier if it deviates from the centred rolling median by
    more than k * 1.4826 * MAD *and* by more than ``min_dev`` (a scalar or a
    per-frame (T,) array).
    """
    x, shp = _as2d(arr)
    window = max(3, int(window) | 1)
    df = pd.DataFrame(x)
    med = df.rolling(window, center=True, min_periods=window // 2 + 1).median()
    dev = (df - med).abs()
    mad = dev.rolling(window, center=True, min_periods=window // 2 + 1).median()
    md = np.asarray(min_dev, float)
    md = md.reshape(-1, 1) if md.ndim == 1 else md
    thr = np.maximum(k * 1.4826 * mad.to_numpy(), md)
    with np.errstate(invalid="ignore"):
        out = (dev.to_numpy() > thr) & np.isfinite(x)
    return out.reshape(shp)


def interpolate_gaps(arr: np.ndarray, max_gap: int) -> tuple[np.ndarray, np.ndarray]:
    """Linearly fill interior NaN runs of length <= max_gap. Returns (filled, was_filled)."""
    x, shp = _as2d(arr.astype(float, copy=True))
    filled = np.zeros_like(x, dtype=bool)
    T = x.shape[0]
    idx = np.arange(T)
    for j in range(x.shape[1]):
        col = x[:, j]
        bad = ~np.isfinite(col)
        if not bad.any() or bad.all():
            continue
        # run-length encode NaN runs
        edges = np.diff(np.concatenate([[0], bad.astype(int), [0]]))
        starts, ends = np.where(edges == 1)[0], np.where(edges == -1)[0]
        good = ~bad
        for s, e in zip(starts, ends):
            if s == 0 or e == T or (e - s) > max_gap:
                continue
            col[s:e] = np.interp(idx[s:e], idx[good], col[good])
            filled[s:e, j] = True
        x[:, j] = col
    return x.reshape(shp), filled.reshape(shp)


def _runs(mask: np.ndarray):
    edges = np.diff(np.concatenate([[0], mask.astype(int), [0]]))
    return list(zip(np.where(edges == 1)[0], np.where(edges == -1)[0]))


def robust_noise_std(z: np.ndarray, w: np.ndarray | None = None) -> np.ndarray:
    """Per-signal measurement-noise estimate from second differences.

    For white noise of std s, the second difference has std s*sqrt(6). The
    median absolute deviation makes the estimate insensitive to the (sparse)
    frames where the climber actually accelerates hard.
    """
    x, shp = _as2d(z)
    d2 = x[2:] - 2 * x[1:-1] + x[:-2]
    if w is not None:
        ww, _ = _as2d(w)
        good = (ww[2:] > 0.6) & (ww[1:-1] > 0.6) & (ww[:-2] > 0.6)
        d2 = np.where(good, d2, np.nan)
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        mad = np.nanmedian(np.abs(d2 - np.nanmedian(d2, axis=0)), axis=0)
    s = 1.4826 * mad / np.sqrt(6.0)
    fallback = np.nanmedian(s) if np.isfinite(s).any() else 1.0
    s = np.where(np.isfinite(s) & (s > 0), s, fallback)
    return s.reshape(shp[1:])


def kalman_smooth(z: np.ndarray, w: np.ndarray, t: np.ndarray, cutoff_hz: float,
                  sigma: np.ndarray, chunk: int = 64) -> np.ndarray:
    """Visibility-weighted Rauch-Tung-Striebel smoother (zero lag).

    Each signal is modelled as a constant-acceleration process driven by
    white jerk, observed with noise std ``sigma / w`` (``w`` = landmark
    visibility; w <= 0 or NaN observation = missing). With constant weights
    the smoother is the Wiener filter |H(f)| = 1 / (1 + (f / cutoff)^6), so
    ``cutoff_hz`` has the usual meaning; frames where the model reports the
    landmark as occluded are trusted less and bridged by the motion model.

    z, w: (T, ...) arrays of the same shape; sigma: shape z.shape[1:].
    Returns smoothed positions with the same shape as z.
    """
    x_in, shp = _as2d(z.astype(float))
    w_in, _ = _as2d(np.broadcast_to(w, z.shape).astype(float))
    sig = np.broadcast_to(np.asarray(sigma, float), shp[1:]).reshape(-1)
    T, N = x_in.shape
    out = np.full_like(x_in, np.nan)
    if T < 3:
        return z.copy()
    dts = np.diff(t)
    dts = np.where(dts > 0, dts, np.median(dts[dts > 0]) if (dts > 0).any() else 1.0)
    wc6 = (2 * np.pi * cutoff_hz) ** 6
    for c0 in range(0, N, chunk):
        cols = slice(c0, min(N, c0 + chunk))
        zc, wc, sc = x_in[:, cols], w_in[:, cols], sig[cols]
        n = zc.shape[1]
        valid = np.isfinite(zc) & np.isfinite(wc) & (wc > 0)
        R = np.where(valid, (sc[None, :] / np.clip(np.nan_to_num(wc, nan=1.0), 0.05, 1.0)) ** 2, np.inf)
        dt0 = float(np.median(dts))
        q = sc ** 2 * dt0 * wc6                                     # jerk spectral density
        # state init: first valid observation, large velocity / acceleration uncertainty
        first = np.argmax(valid, axis=0)
        x = np.zeros((n, 3))
        x[:, 0] = np.where(valid.any(axis=0), zc[first, np.arange(n)], 0.0)
        P = np.zeros((n, 3, 3))
        P[:, 0, 0] = sc ** 2 * 1e2
        P[:, 1, 1] = (sc * 2 * np.pi * cutoff_hz) ** 2 * 1e4
        P[:, 2, 2] = (sc * (2 * np.pi * cutoff_hz) ** 2) ** 2 * 1e4
        xf = np.empty((T, n, 3)); Pf = np.empty((T, n, 3, 3))
        xp = np.empty((T, n, 3)); Pp = np.empty((T, n, 3, 3))
        Fs = []
        for k in range(T):
            if k > 0:
                dt = dts[k - 1]
                F = np.array([[1, dt, dt * dt / 2], [0, 1, dt], [0, 0, 1]])
                Qn = np.array([[dt ** 5 / 20, dt ** 4 / 8, dt ** 3 / 6],
                               [dt ** 4 / 8, dt ** 3 / 3, dt ** 2 / 2],
                               [dt ** 3 / 6, dt ** 2 / 2, dt]])
                x = x @ F.T
                P = F @ P @ F.T + q[:, None, None] * Qn
                Fs.append(F)
            xp[k], Pp[k] = x, P
            # measurement update (scalar observation of position)
            S = P[:, 0, 0] + R[k]
            ok = np.isfinite(S)
            if ok.any():
                K = P[ok, :, 0] / S[ok, None]
                innov = zc[k, ok] - x[ok, 0]
                x[ok] = x[ok] + K * innov[:, None]
                P[ok] = P[ok] - K[:, :, None] * K[:, None, :] * S[ok, None, None]
            xf[k], Pf[k] = x, P
        xs = xf[-1].copy()
        Ps = Pf[-1].copy()
        res = np.empty((T, n))
        res[-1] = xs[:, 0]
        for k in range(T - 2, -1, -1):
            F = Fs[k]
            Ppk = Pp[k + 1]
            C = Pf[k] @ F.T @ np.linalg.inv(Ppk)
            xs = xf[k] + np.einsum("nij,nj->ni", C, xs - xp[k + 1])
            res[k] = xs[:, 0]
        # no output outside the observed span of each signal
        last = T - 1 - np.argmax(valid[::-1], axis=0)
        idx = np.arange(T)[:, None]
        res[(idx < first[None, :]) | (idx > last[None, :]) | ~valid.any(axis=0)[None, :]] = np.nan
        out[:, cols] = res
    return out.reshape(shp)


def mask_long_gaps(arr: np.ndarray, observed: np.ndarray, max_gap: int) -> np.ndarray:
    """Set samples to NaN inside unobserved runs longer than max_gap (T, ...)."""
    x, shp = _as2d(arr.copy())
    o, _ = _as2d(np.broadcast_to(observed, arr.shape))
    for j in range(x.shape[1]):
        for s, e in _runs(~o[:, j]):
            if e - s > max_gap:
                x[s:e, j] = np.nan
    return x.reshape(shp)


def lowpass(arr: np.ndarray, fs: float, cutoff: float, order: int = 2) -> np.ndarray:
    """Zero-lag Butterworth low-pass applied to each finite run separately.

    ``order=2`` run forwards and backwards gives the 4th-order zero-lag filter
    that is standard in biomechanics (Winter).
    """
    cutoff = min(cutoff, 0.45 * fs)
    sos = butter(order, cutoff, btype="low", fs=fs, output="sos")
    x, shp = _as2d(arr.astype(float, copy=True))
    for j in range(x.shape[1]):
        col = x[:, j]
        for s, e in _runs(np.isfinite(col)):
            n = e - s
            if n < 5:
                continue
            padlen = min(3 * (2 * len(sos) + 1), n - 1)
            col[s:e] = sosfiltfilt(sos, col[s:e], padlen=padlen)
        x[:, j] = col
    return x.reshape(shp)
