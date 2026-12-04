"""Run the frozen hand-hold model on an uploaded video and a registered route."""

import argparse
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import cv2

from climb import export_timeline, extract, load_trial, predict, read_json, write_json


def video_duration(video):
    capture = cv2.VideoCapture(str(video))
    try:
        fps = capture.get(cv2.CAP_PROP_FPS)
        frames = capture.get(cv2.CAP_PROP_FRAME_COUNT)
        duration = frames / fps if fps > 0 else 0
    finally:
        capture.release()
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("This video could not be decoded. Try the original MOV, MP4, or WebM.")
    if duration > 300:
        raise ValueError("Choose a video that is five minutes or shorter.")
    return duration


def analyze(args):
    duration = video_duration(args.video)
    route = load_trial(args.route)
    route["trial"] = "local_analysis"
    route["video"] = args.name
    route["contacts"] = []
    route.pop("review_events", None)

    with TemporaryDirectory(dir=args.output.parent, prefix="analysis-") as directory:
        temp = Path(directory)
        trial, tracks, predictions = (temp / name for name in ("route.json", "tracks.json", "predictions.json"))
        write_json(trial, route)
        extract(SimpleNamespace(
            trial=trial, photo=args.photo, video=args.video, pose_model=args.pose_model,
            sample_hz=12, output=tracks,
        ))
        frames = read_json(tracks)["frames"]
        aligned = sum(frame["aligned"] for frame in frames)
        if aligned / len(frames) < 0.45:
            raise ValueError("Could not align this clip to the selected wall photo. Use a clearer photo of the same wall and a video with a similar framing.")
        predict(SimpleNamespace(
            trial=trial, tracks=tracks, model=args.model, output=predictions,
            min_score=0.55, min_margin=0.08,
        ))
        export_timeline(SimpleNamespace(
            trial=trial, predictions=predictions, duration=duration, output=args.output,
        ))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("video", "route", "photo", "pose-model", "model", "output"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    parser.add_argument("--name", required=True)
    args = parser.parse_args()
    try:
        analyze(args)
    except ValueError as error:
        parser.exit(2, f"INPUT_ERROR: {error}\n")


if __name__ == "__main__":
    main()
