"""Extract wall-aligned hand tracks and fit a hold-matching baseline."""

import argparse
import json
from pathlib import Path

import numpy as np


HANDS = {"L": (15, 17, 19), "R": (16, 18, 20)}
FEATURES = ["bias", "distance_per_hold_radius", "distance_per_wall_height", "relative_y"]


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def load_trial(path):
    trial = read_json(path)
    if not trial.get("trial") or not trial.get("holds"):
        raise ValueError("A trial ID and at least one hold are required.")
    for hold_id, hold in trial["holds"].items():
        if len(hold["center"]) != 2 or not all(0 <= x <= 1 for x in hold["center"]):
            raise ValueError(f"Invalid center for {hold_id}.")
        if not 0 < hold["radius"] < 1:
            raise ValueError(f"Invalid radius for {hold_id}.")
    ends = {}
    for contact in trial.get("contacts", []):
        hand, hold = contact["hand"], contact["hold"]
        if hand not in HANDS or hold not in trial["holds"]:
            raise ValueError(f"Invalid contact: {hand}, {hold}.")
        if contact["window_s"] is None:
            continue
        start, end = contact["window_s"]
        if not 0 <= start < end or start < ends.get(hand, 0):
            raise ValueError(f"Invalid or overlapping {hand} contact window: {start}–{end}.")
        ends[hand] = end
    return trial


class WallAlignment:
    def __init__(self, cv, photo_path):
        self.cv = cv
        photo = cv.imdecode(np.fromfile(photo_path, dtype=np.uint8), cv.IMREAD_COLOR)
        if photo is None:
            raise ValueError(f"Cannot decode reference photo: {photo_path}")
        photo = self.resize(photo, 1200)
        self.height, self.width = photo.shape[:2]
        self.sift = cv.SIFT_create(nfeatures=2400)
        self.matcher = cv.BFMatcher(cv.NORM_L2)
        hsv = cv.cvtColor(photo, cv.COLOR_BGR2HSV)
        hue, sat, val = cv.split(hsv)
        red = ((hue < 12) | (hue > 168)) & (sat > 175) & (val > 150)
        mask = 255 - cv.dilate(red.astype(np.uint8) * 255, np.ones((9, 9), np.uint8))
        self.points, self.descriptors = self.sift.detectAndCompute(
            cv.cvtColor(photo, cv.COLOR_BGR2GRAY), mask
        )
        if self.descriptors is None or len(self.descriptors) < 16:
            raise ValueError("Too few static features in the reference photo.")

    def resize(self, image, height):
        if image.shape[0] <= height:
            return image
        return self.cv.resize(
            image, (round(image.shape[1] * height / image.shape[0]), height),
            interpolation=self.cv.INTER_AREA,
        )

    def register(self, frame):
        cv = self.cv
        points, descriptors = self.sift.detectAndCompute(cv.cvtColor(frame, cv.COLOR_BGR2GRAY), None)
        if descriptors is None or len(descriptors) < 2:
            return None, 0
        pairs = self.matcher.knnMatch(descriptors, self.descriptors, k=2)
        matches = [pair[0] for pair in pairs if len(pair) == 2 and pair[0].distance < 0.76 * pair[1].distance]
        if len(matches) < 14:
            return None, 0
        source = np.float32([points[m.queryIdx].pt for m in matches])
        dest = np.float32([self.points[m.trainIdx].pt for m in matches])
        transform, mask = cv.findHomography(source, dest, cv.RANSAC, 4.0)
        if transform is None or mask is None:
            return None, 0
        selected = mask.ravel().astype(bool)
        count = int(selected.sum())
        if count < 14 or count / len(matches) < 0.30:
            return None, count
        span = np.ptp(source[selected], axis=0)
        height, width = frame.shape[:2]
        if span[0] < 0.22 * width or span[1] < 0.22 * height:
            return None, count
        return transform, count

    def hand_points(self, pose, frame, transform):
        height, width = frame.shape[:2]
        hands = {}
        for hand, indices in HANDS.items():
            landmarks = [pose[i] for i in indices]
            visible = [p for p in landmarks if p.visibility >= 0.45]
            if len(visible) < 2 or not (0 <= landmarks[0].x <= 1 and 0 <= landmarks[0].y <= 1):
                continue
            xy = np.float32([[[p.x * width, p.y * height] for p in visible]])
            wall = self.cv.perspectiveTransform(xy, transform)[0] / [self.width, self.height]
            center = wall.mean(axis=0)
            if np.isfinite(center).all() and ((0 <= center) & (center <= 1)).all():
                hands[hand] = {"xy": center.round(5).tolist()}
        return hands


def extract(args):
    import cv2 as cv
    import mediapipe as mp

    trial = load_trial(args.trial)
    if args.sample_hz <= 0:
        raise ValueError("--sample-hz must be positive.")
    wall = WallAlignment(cv, args.photo)
    cv.setNumThreads(2)
    capture = cv.VideoCapture(str(args.video))
    if not capture.isOpened():
        raise ValueError(f"Cannot open video: {args.video}")
    capture.set(cv.CAP_PROP_ORIENTATION_AUTO, 1)
    fps = capture.get(cv.CAP_PROP_FPS)
    if not np.isfinite(fps) or fps <= 0:
        capture.release()
        raise ValueError("Cannot determine the video frame rate.")
    options = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.pose_model)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
    )
    frames, index, next_sample = [], 0, 0.0
    try:
        with mp.tasks.vision.PoseLandmarker.create_from_options(options) as detector:
            while True:
                ok, image = capture.read()
                if not ok:
                    break
                reported = capture.get(cv.CAP_PROP_POS_MSEC) / 1000
                time = reported if reported > 0 else index / fps
                index += 1
                if time + 0.5 / fps < next_sample:
                    continue
                next_sample = time + 1 / args.sample_hz
                frame = wall.resize(image, 900)
                transform, inliers = wall.register(frame)
                rgb = cv.cvtColor(frame, cv.COLOR_BGR2RGB)
                result = detector.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), round(time * 1000))
                hands = {}
                if result.pose_landmarks and transform is not None:
                    hands = wall.hand_points(result.pose_landmarks[0], frame, transform)
                frames.append({"time_s": round(time, 4), "wall_inliers": inliers, "aligned": transform is not None, "hands": hands})
    finally:
        capture.release()
    if not frames:
        raise ValueError("The video opened, but no frames could be decoded.")
    write_json(args.output, {
        "trial": trial["trial"], "photo_aspect": wall.width / wall.height,
        "video_fps": fps, "sample_hz": args.sample_hz, "frames": frames,
    })
    print(f"{len(frames)} sampled frames, {sum(f['aligned'] for f in frames)} aligned, "
          f"{sum(bool(f['hands']) for f in frames)} with at least one wall-aligned hand.")


def feature_matrix(xy, holds, aspect):
    centers = np.array([hold["center"] for hold in holds])
    radius = np.array([hold["radius"] for hold in holds])
    dx = (xy[0] - centers[:, 0]) * aspect
    dy = xy[1] - centers[:, 1]
    distance = np.hypot(dx, dy)
    return np.column_stack((np.ones(len(holds)), np.minimum(distance / radius, 8), np.minimum(distance * 20, 8), np.clip(dy / radius, -5, 5)))


def sigmoid(z):
    return 1 / (1 + np.exp(-np.clip(z, -40, 40)))


def reference_samples(trial, tracks):
    if trial["trial"] != tracks["trial"]:
        raise ValueError("Trial ID does not match its extracted tracks.")
    for contact in trial.get("contacts", []):
        if contact["window_s"] is None:
            continue
        start, end = contact["window_s"]
        padding = min(0.15, (end - start) * 0.2)
        for frame in tracks["frames"]:
            if start + padding <= frame["time_s"] <= end - padding:
                yield contact, frame["hands"].get(contact["hand"])


def train(args):
    examples, labels, groups = [], [], []
    seen = set()
    annotated = 0
    for trial_path, tracks_path in args.sample:
        trial, tracks = load_trial(trial_path), read_json(tracks_path)
        if trial["trial"] in seen:
            raise ValueError(f"Duplicate training trial: {trial['trial']}.")
        seen.add(trial["trial"])
        hold_ids = list(trial["holds"])
        for contact, point in reference_samples(trial, tracks):
            annotated += 1
            if point is None:
                continue
            hold = hold_ids.index(contact["hold"])
            features = feature_matrix(point["xy"], list(trial["holds"].values()), tracks["photo_aspect"])
            truth = np.arange(len(hold_ids)) == hold
            examples.append(features)
            labels.append(truth)
            groups.append((features, hold))
    if not examples:
        raise ValueError("No training windows contain a visible, wall-aligned hand.")
    x, y = np.concatenate(examples), np.concatenate(labels).astype(float)
    if y.min() == y.max():
        raise ValueError("Training requires both the true hold and alternative holds.")
    balance = np.where(y > 0, 0.5 / y.mean(), 0.5 / (1 - y.mean()))
    weights = np.zeros(x.shape[1])
    for _ in range(1500):
        gradient = x.T @ ((sigmoid(x @ weights) - y) * balance) / len(y)
        gradient[1:] += 0.005 * weights[1:]
        weights -= 0.12 * gradient
    fitted = sum(int(np.argmax(features @ weights)) == hold for features, hold in groups)
    stats = {
        "annotated_hand_samples": annotated, "usable_hand_samples": len(groups),
        "training_top1_correct": fitted, "training_top1": fitted / len(groups),
        "independent_validation": False,
    }
    write_json(args.output, {
        "training_trials": sorted(seen), "feature_names": FEATURES,
        "weights": weights.tolist(), "stats": stats,
    })
    print(f"Fitted on {len(groups)} usable hand samples from {len(seen)} trial(s). "
          f"Same-data top-1: {fitted}/{len(groups)} (not independent validation).")


def stable_segments(frames, sample_hz):
    segments = []
    max_gap = 2.1 / sample_hz
    for hand in HANDS:
        run = []
        for frame in [*frames, None]:
            candidate = frame["hands"].get(hand) if frame else None
            if run and (not candidate or candidate["hold"] != run[-1][1]["hold"] or frame["time_s"] - run[-1][0] > max_gap):
                if len(run) >= 3:
                    segments.append({
                        "hand": hand, "hold": run[0][1]["hold"],
                        "first_prediction_s": run[0][0], "last_prediction_s": run[-1][0],
                        "samples": len(run),
                    })
                run = []
            if candidate:
                run.append((frame["time_s"], candidate))
    return sorted(segments, key=lambda event: (event["first_prediction_s"], event["hand"]))


def predict(args):
    trial, tracks, model = load_trial(args.trial), read_json(args.tracks), read_json(args.model)
    if trial["trial"] != tracks["trial"]:
        raise ValueError("Trial ID does not match its extracted tracks.")
    if model["feature_names"] != FEATURES:
        raise ValueError("The model expects different input features.")
    hold_ids, holds = list(trial["holds"]), list(trial["holds"].values())
    weights = np.array(model["weights"])
    predictions = []
    for frame in tracks["frames"]:
        hands = {}
        for hand, point in frame["hands"].items():
            scores = sigmoid(feature_matrix(point["xy"], holds, tracks["photo_aspect"]) @ weights)
            best = int(np.argmax(scores))
            runner_up = sorted(scores)[-2] if len(scores) > 1 else 0.0
            if scores[best] >= args.min_score and scores[best] - runner_up >= args.min_margin:
                hands[hand] = {"hold": hold_ids[best], "score": round(float(scores[best]), 3)}
        predictions.append({"time_s": frame["time_s"], "hands": hands})
    segments = stable_segments(predictions, tracks["sample_hz"])
    write_json(args.output, {
        "trial": trial["trial"],
        "seen_during_training": trial["trial"] in model["training_trials"],
        "segments": segments, "frames": predictions,
    })
    print(f"{len(segments)} candidate holding segments. Contact and release times require verification.")


def evaluate(args):
    trial, predictions = load_trial(args.trial), read_json(args.predictions)
    if trial["trial"] != predictions["trial"]:
        raise ValueError("Trial ID does not match its predictions.")
    if predictions["seen_during_training"] and not args.allow_training_clip:
        raise ValueError("This video was used for training. Supply a held-out video, or use --allow-training-clip for a diagnostic.")
    counts = {"correct": 0, "wrong_hold": 0, "no_prediction": 0}
    by_hand = {hand: counts.copy() for hand in HANDS}
    windows_checked = 0
    for contact in trial.get("contacts", []):
        if contact["window_s"] is None:
            continue
        start, end = contact["window_s"]
        windows_checked += 1
        for frame in predictions["frames"]:
            if not start <= frame["time_s"] <= end:
                continue
            hand = contact["hand"]
            predicted = frame["hands"].get(hand)
            if predicted is None:
                key = "no_prediction"
            else:
                key = "correct" if predicted["hold"] == contact["hold"] else "wrong_hold"
            counts[key] += 1
            by_hand[hand][key] += 1
    total = sum(counts.values())
    if not total:
        raise ValueError("The predictions contain no samples inside the labeled contact windows.")
    write_json(args.output, {
        "trial": trial["trial"],
        "seen_during_training": predictions["seen_during_training"],
        "labeled_windows_checked": windows_checked,
        "labeled_hand_samples": total,
        "counts": counts,
        "correct_including_missing": counts["correct"] / total,
        "by_hand": by_hand,
        "scope": "Hold labels inside reviewed grip windows. Does not assess release times or false contacts outside labeled windows.",
    })
    print(f"Reviewed windows: {counts['correct']} correct, {counts['wrong_hold']} wrong holds, "
          f"{counts['no_prediction']} without a prediction, out of {total} labeled hand samples.")


def export_timeline(args):
    trial = load_trial(args.trial)
    predictions = read_json(args.predictions)
    if trial["trial"] != predictions["trial"]:
        raise ValueError("Trial ID does not match its predictions.")
    if not 0 < args.duration <= 300:
        raise ValueError("The video duration must be between 0 and 300 seconds.")
    events = []
    for segment in predictions["segments"]:
        hand, hold = segment["hand"], segment["hold"]
        start, end = segment["first_prediction_s"], segment["last_prediction_s"]
        if hand not in HANDS or hold not in trial["holds"] or not 0 <= start <= end <= args.duration:
            raise ValueError(f"Invalid prediction segment: {segment}")
        events.append({
            "hand": hand, "holdId": hold, "startSec": start, "endSec": end,
        })
    write_json(args.output, {
        "schemaVersion": 1, "trialId": trial["trial"], "videoName": trial["video"],
        "videoDurationSec": args.duration, "source": "model", "events": events,
    })
    print(f"Exported {len(events)} predicted hand-hold events.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest="command", required=True)
    extraction = subs.add_parser("extract", help="Read the raw video and align visible hands to the photo.")
    for item in ("trial", "photo", "video", "pose-model", "output"):
        extraction.add_argument(f"--{item}", type=Path, required=True)
    extraction.add_argument("--sample-hz", type=float, default=8)
    extraction.set_defaults(run=extract)
    training = subs.add_parser("train", help="Fit a hold matcher using reviewed grip windows.")
    training.add_argument("--sample", nargs=2, action="append", required=True, metavar=("TRIAL_JSON", "TRACKS_JSON"))
    training.add_argument("--output", type=Path, required=True)
    training.set_defaults(run=train)
    prediction = subs.add_parser("predict", help="Use the fitted matcher to suggest stable hold segments.")
    for item in ("trial", "tracks", "model", "output"):
        prediction.add_argument(f"--{item}", type=Path, required=True)
    prediction.add_argument("--min-score", type=float, default=0.55)
    prediction.add_argument("--min-margin", type=float, default=0.08)
    prediction.set_defaults(run=predict)
    evaluation = subs.add_parser("evaluate", help="Compare hold suggestions with reviewed grip windows.")
    for item in ("trial", "predictions", "output"):
        evaluation.add_argument(f"--{item}", type=Path, required=True)
    evaluation.add_argument("--allow-training-clip", action="store_true")
    evaluation.set_defaults(run=evaluate)
    timeline = subs.add_parser("timeline", help="Export predicted hand holds for the ClimbNova timeline.")
    for item in ("trial", "predictions", "output"):
        timeline.add_argument(f"--{item}", type=Path, required=True)
    timeline.add_argument("--duration", type=float, required=True, help="Original video duration in seconds.")
    timeline.set_defaults(run=export_timeline)
    args = parser.parse_args()
    try:
        args.run(args)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Error: {error}\n")


if __name__ == "__main__":
    main()
