"""Run the supplied ClimbSight engine and return movement events for ClimbNova."""

import argparse
import json
import math
from pathlib import Path
import sys

from movement_coaching import placement_suggestions
from route_still import make_route_still

import cv2
import numpy as np


def efficiency_metrics(result):
    """Full-clip score, or the longest continuous scored section with enough travel."""
    xy = result.points["com"][:, :2] / result.calib["climber_height_m"]
    valid = result.detected & (result.confidence["com"] >= max(.6, result.config.min_confidence))
    indices = np.flatnonzero(valid & np.isfinite(xy).all(axis=1))
    if len(indices) < 5:
        return None, None
    dt = np.diff(result.t[indices])
    steps = np.linalg.norm(np.diff(xy[indices], axis=0), axis=1)
    breaks = np.flatnonzero((dt > .5) | (dt <= 0) | (steps > 3 * dt)) + 1
    sections = sorted(np.split(indices, breaks), key=lambda ix: result.t[ix[-1]] - result.t[ix[0]], reverse=True)
    for ix in sections:
        if len(ix) < 5 or len(ix) < .9 * (ix[-1] - ix[0] + 1):
            continue
        pts = xy[ix]
        distances = np.linalg.norm(pts - pts[0], axis=1)
        if distances.max() < .1:
            continue
        ratio = float(min(1, distances[np.argmax(pts[:, 1])] / np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()))
        t0, t1 = float(result.t[ix[0]]), float(result.t[ix[-1]])
        if len(ix) == len(indices) and len(ix) >= .9 * len(xy) and max(t0-result.t[0], result.t[-1]-t1) <= .5:
            return ratio, None
        if t1 - t0 >= 2:
            return None, {"ratio": ratio, "startSec": t0, "endSec": t1}
    return None, None


def path_efficiency(result):
    return efficiency_metrics(result)[0]


def movement_details(result):
    from climbsight.skeleton import END_EFFECTORS, JOINT_ANGLES

    height = result.calib["climber_height_m"]
    threshold = result.config.min_confidence
    observed = result.detected

    def reliable_speed(point):
        metres_per_second = result.kin[point]["speed_xy"]
        valid = observed & (result.confidence[point] >= threshold)
        valid &= np.isfinite(metres_per_second) & (metres_per_second <= 10)
        return np.where(valid, metres_per_second / height, np.nan)

    limb_speeds = {limb: reliable_speed(limb) for limb in END_EFFECTORS}
    tracked = np.stack(list(limb_speeds.values()))
    counts = np.isfinite(tracked).sum(axis=0)
    mean_limb_speed = np.nansum(tracked, axis=0) / np.maximum(counts, 1)
    mean_limb_speed[counts < 2] = np.nan
    credible_speeds = mean_limb_speed[np.isfinite(mean_limb_speed)]
    scale = float(np.percentile(credible_speeds, 95)) if credible_speeds.size else 0
    intensity = np.clip(100 * mean_limb_speed / max(scale, 0.01), 0, 100)

    body_speed = reliable_speed("com")
    centre = result.points["com"][:, :2] / height
    valid_centre = observed & (result.confidence["com"] >= threshold) & np.isfinite(centre).all(axis=1)
    if valid_centre.any():
        centre = centre - centre[np.flatnonzero(valid_centre)[0]]

    def rounded(value):
        return round(float(value), 4) if np.isfinite(value) else None

    stride = max(1, math.ceil(result.fps / 5), math.ceil(len(result.t) / 350))
    samples = [
        {
            "tSec": rounded(result.t[index]),
            "x": rounded(centre[index, 0]) if valid_centre[index] else None,
            "y": rounded(centre[index, 1]) if valid_centre[index] else None,
            "bodySpeed": rounded(body_speed[index]),
            "intensity": rounded(intensity[index]),
        }
        for index in range(0, len(result.t), stride)
    ]
    joint_ranges = {}
    for joint, landmarks in JOINT_ANGLES.items():
        valid = observed.copy()
        for point in landmarks:
            valid &= result.confidence[point] >= threshold
        angles = result.angles[joint]
        visible = angles[valid & np.isfinite(angles)]
        if visible.size >= max(5, round(result.fps * 0.5)):
            joint_ranges[joint] = [rounded(value) for value in np.percentile(visible, [5, 95])]

    moves = []
    for move in result.climb["moves"]:
        limb = move["limb"]
        segment = (result.t >= move["start_s"]) & (result.t <= move["end_s"])
        speeds = limb_speeds[limb][segment]
        speeds = speeds[np.isfinite(speeds)]
        moves.append({
            "limb": limb,
            "startSec": move["start_s"],
            "endSec": move["end_s"],
            "meanSpeed": rounded(speeds.mean()) if speeds.size >= 2 else None,
        })
    return moves, {
        "samples": samples, "intervalSec": stride / result.fps,
        "jointRanges": joint_ranges, "heightM": result.config.height_m,
    }


def analyze(args):
    # Pass the existing local MediaPipe model so ClimbSight never needs to download one.
    if not args.model.is_file():
        raise RuntimeError("The local pose model is missing. Open the packaged desktop app.")
    sys.path.insert(0, str(args.engine))
    from climbsight import Config, analyze_video
    from climbsight.video import probe

    cv2.setNumThreads(2)
    info = probe(args.video)
    if not math.isfinite(info.duration_s) or not 0 < info.duration_s <= 300:
        raise ValueError("Choose a readable video up to five minutes long.")
    if args.height_cm is not None and not 80 <= args.height_cm <= 250:
        raise ValueError("Enter a height between 80 and 250 cm.")
    config = Config(
        model=str(args.model.resolve()), stride=max(1, round(info.fps / 15)),
        height_m=args.height_cm / 100 if args.height_cm is not None else None,
        num_poses=2 if args.multi_person else 1, max_side=960, render_video=False, report=False,
    )
    result = analyze_video(args.video, config=config, verbose=False)
    quality = result.summary["tracking_quality"]
    moves, details = movement_details(result)
    efficiency, section = efficiency_metrics(result)
    report = {
        "source": "climbsight",
        "videoName": args.name,
        "durationSec": info.duration_s,
        "frames": result.summary["frames"],
        "sampleFps": result.summary["fps"],
        "poseCoverage": quality["pose_detected_frac"],
        "quality": quality["rating"],
        "pathEfficiency": efficiency,
        "efficiencySection": section,
        "routeStill": make_route_still(args.video, result),
        "multiPerson": args.multi_person,
        "warnings": quality["warnings"],
        "moves": moves,
        "suggestions": placement_suggestions(result.climb["moves"], result.calib["climber_height_m"], quality["pose_detected_frac"]),
        "details": details,
    }
    args.output.write_text(json.dumps(report, allow_nan=False) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("video", "model", "engine", "output"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    parser.add_argument("--multi-person", action="store_true")
    parser.add_argument("--name", required=True)
    parser.add_argument("--height-cm", type=float)
    try:
        analyze(parser.parse_args())
    except ImportError:
        parser.exit(2, "INPUT_ERROR: Movement analysis dependencies are missing. Open the updated desktop app.\n")
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(2, f"INPUT_ERROR: {error}\n")


if __name__ == "__main__":
    main()
