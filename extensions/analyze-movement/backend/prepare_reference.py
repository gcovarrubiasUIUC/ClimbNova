"""Prepare a wall photo or a video frame and suggest holds by color."""

import argparse
from io import BytesIO
from math import pi, sqrt
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from climb import write_json

COLORS = {
    "green": [(35, 100)],
    "blue": [(98, 135)],
    "purple": [(130, 164)],
    "pink": [(150, 178)],
    "red": [(0, 12), (170, 179)],
    "yellow": [(18, 38)],
    "orange": [(6, 23)],
    "black": [],
}


def normalize_photo(source):
    if source.suffix.lower() in {".heic", ".heif"}:
        from pillow_heif import register_heif_opener
        register_heif_opener(thumbnails=False)
    try:
        with Image.open(source) as original:
            width, height = original.size
            if min(width, height) < 300 or width * height > 40_000_000:
                raise ValueError("Choose a clear wall photo between 300 pixels per side and 40 megapixels.")
            image = ImageOps.exif_transpose(original).convert("RGB")
            image.thumbnail((1440, 1440), Image.Resampling.LANCZOS)
            return image
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise ValueError("Could not read this wall photo. Choose a clear JPEG, PNG, or HEIC photo.") from error


def reference_video_frame(source):
    capture = cv2.VideoCapture(str(source))
    try:
        capture.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
        ok, frame = capture.read()
    finally:
        capture.release()
    if not ok or min(frame.shape[:2]) < 300:
        raise ValueError("Could not read a clear starting frame from this video.")
    image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
    image.thumbnail((1440, 1440), Image.Resampling.LANCZOS)
    return image


def has_black_surface(contour, bounds, black_core):
    x, y, width, height = bounds
    interior = np.zeros((height, width), dtype=np.uint8)
    cv2.drawContours(interior, [contour], 0, 1, -1, offset=(-x, -y))
    # Permit chalk and highlights, but require a meaningful dark neutral core.
    return cv2.mean(black_core[y:y + height, x:x + width], mask=interior)[0] >= 0.22


def color_candidates(image):
    rgb = np.asarray(image)
    height, width = rgb.shape[:2]
    image_area = height * width
    hue, saturation, value = cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV))
    lightness, lab_a, lab_b = cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2Lab))
    black_core = ((lightness <= 57) & (lab_a >= 123) & (lab_a <= 136) &
                  (lab_b >= 118) & (lab_b <= 139)).astype(np.uint8)
    output = {}
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    for color, ranges in COLORS.items():
        if color == "black":
            selected = (value < 77) & (saturation < 160)
        else:
            selected = np.zeros(hue.shape, dtype=bool)
            for low, high in ranges:
                selected |= (hue >= low) & (hue <= high)
            selected &= (saturation > (114 if color in {"yellow", "orange"} else 65)) & (value >= 50)
        mask = cv2.morphologyEx(selected.astype(np.uint8), cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        holds = []
        for contour in contours:
            area = cv2.contourArea(contour)
            bounds = cv2.boundingRect(contour)
            x, y, w, h = bounds
            if not 0.00022 * image_area <= area <= 0.052 * image_area or min(w, h) < 9:
                continue
            if x <= 1 or y <= 1 or x + w >= width - 1 or y + h >= height - 1:
                continue
            if color == "black" and not has_black_surface(contour, bounds, black_core):
                continue
            moments = cv2.moments(contour)
            if not moments["m00"]:
                continue
            radius = min(0.065, max(0.014, sqrt(area / pi) / height))
            holds.append((area, [
                round(moments["m10"] / moments["m00"] / width, 4),
                round(moments["m01"] / moments["m00"] / height, 4),
                round(radius, 4),
            ]))
        largest = sorted(holds, key=lambda h: h[0], reverse=True)[:36]
        output[color] = sorted((point for _, point in largest), key=lambda point: (-point[1], point[0]))
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("source", "photo", "result"):
        parser.add_argument(f"--{argument}", type=Path, required=True)
    parser.add_argument("--from-video", action="store_true")
    args = parser.parse_args()
    try:
        image = reference_video_frame(args.source) if args.from_video else normalize_photo(args.source)
        # Encode normalized pixels into a fresh file to discard source metadata.
        encoded = BytesIO()
        Image.fromarray(np.asarray(image)).save(encoded, format="JPEG", quality=90)
        args.photo.write_bytes(encoded.getvalue())
        write_json(args.result, {
            "width": image.width, "height": image.height,
            "suggestions": color_candidates(image),
        })
    except ValueError as error:
        parser.exit(2, f"INPUT_ERROR: {error}\n")


if __name__ == "__main__":
    main()
