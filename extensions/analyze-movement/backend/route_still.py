"""Build a small wall image and hold candidates in the camera-stabilised frame."""
import base64
import math

import cv2
import numpy as np
from PIL import Image

from prepare_reference import color_candidates


def make_route_still(video, result):
    # The camera transform maps tracked contacts to the first decoded frame.
    capture = cv2.VideoCapture(str(video))
    try:
        ok, frame = capture.read()
    finally:
        capture.release()
    if not ok:
        return None
    height, width = frame.shape[:2]
    factor = min(1, 840 / max(height, width))
    frame = cv2.resize(frame, (round(width * factor), round(height * factor)), interpolation=cv2.INTER_AREA)
    ok, jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 77])
    if not ok:
        return None
    scale = result.calib["metres_per_pixel"]
    if not math.isfinite(scale) or scale <= 0:
        return None
    ox, oy = result.info["origin_ref_px"]
    detected = {}
    # Each marker is a stationary contact projected into this specific image.
    for hold in sorted(result.climb["holds"], key=lambda h: h["start_s"]):
        start, end = hold["start_frame"], hold["end_frame"] + 1
        limb = hold["limb"]
        reliable = result.detected[start:end] & (result.confidence[limb][start:end] >= .5)
        if not hold["hold_id"] or reliable.mean() < .6:
            continue
        x = (ox + hold["X"] / scale) / width
        y = (oy - hold["Y"] / scale) / height
        if not (0 <= x <= 1 and 0 <= y <= 1):
            continue
        kind = "hand" if limb.endswith("hand") else "foot"
        key = hold["hold_id"]
        if key in detected:
            if detected[key]["kind"] != kind:
                detected[key]["kind"] = "both"
        elif len(detected) < 40:
            detected[key] = {"x": round(x, 5), "y": round(y, 5), "kind": kind}
    return {
        "image": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode("ascii"),
        "width": frame.shape[1], "height": frame.shape[0],
        "wallHeightM": scale * height, "calibrationCm": round(result.calib["climber_height_m"] * 100),
        "heightAssumed": result.config.height_m is None,
        "holds": list(detected.values()),
        "colors": color_candidates(Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))),
    }
