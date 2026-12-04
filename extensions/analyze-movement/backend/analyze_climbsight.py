"""Run the supplied ClimbSight engine and return movement events for ClimbNova."""

import argparse
import json
import math
from pathlib import Path
import sys

import cv2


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
    config = Config(
        model=str(args.model.resolve()), stride=max(1, round(info.fps / 15)),
        max_side=960, render_video=False, report=False,
    )
    result = analyze_video(args.video, config=config, verbose=False)
    quality = result.summary["tracking_quality"]
    report = {
        "source": "climbsight",
        "videoName": args.name,
        "durationSec": info.duration_s,
        "frames": result.summary["frames"],
        "sampleFps": result.summary["fps"],
        "poseCoverage": quality["pose_detected_frac"],
        "quality": quality["rating"],
        "warnings": quality["warnings"],
        "moves": [
            {"limb": move["limb"], "startSec": move["start_s"], "endSec": move["end_s"]}
            for move in result.climb["moves"]
        ],
    }
    args.output.write_text(json.dumps(report, allow_nan=False) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("video", "model", "engine", "output"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    parser.add_argument("--name", required=True)
    try:
        analyze(parser.parse_args())
    except ImportError:
        parser.exit(2, "INPUT_ERROR: Movement analysis dependencies are missing. Open the updated desktop app.\n")
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(2, f"INPUT_ERROR: {error}\n")


if __name__ == "__main__":
    main()
