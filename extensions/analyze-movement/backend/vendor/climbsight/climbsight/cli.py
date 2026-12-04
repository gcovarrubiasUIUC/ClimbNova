"""Command-line interface: ``climbsight analyze video.mp4``."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from . import __version__
from .config import Config


def _floats(s: str, n: int, what: str):
    try:
        v = tuple(float(x) for x in s.split(","))
    except ValueError:
        raise argparse.ArgumentTypeError(f"{what}: expected {n} comma-separated numbers")
    if len(v) != n:
        raise argparse.ArgumentTypeError(f"{what}: expected {n} comma-separated numbers")
    return v


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="climbsight", description="Rock-climbing movement analysis from video.")
    p.add_argument("--version", action="version", version=f"climbsight {__version__}")
    sub = p.add_subparsers(dest="cmd", required=True)

    a = sub.add_parser("analyze", help="analyse a climbing video",
                       formatter_class=argparse.ArgumentDefaultsHelpFormatter)
    a.add_argument("video", help="input video file")
    a.add_argument("-o", "--out", help="output folder (default: <video name>_climbsight next to the video)")
    g = a.add_argument_group("climber & calibration")
    g.add_argument("--height", type=float, help="climber height in metres (sets the absolute scale)")
    g.add_argument("--calib", type=lambda s: _floats(s, 5, "--calib"), metavar="X1,Y1,X2,Y2,METRES",
                   help="two pixel points in the first frame and their real distance, e.g. a volume edge")
    g.add_argument("--mpp", type=float, help="metres per pixel (manual scale)")
    g.add_argument("--facing", choices=["wall", "camera", "auto"], default="wall",
                   help="which way the climber faces the camera; 'wall' = filmed from behind")
    g.add_argument("--select", type=lambda s: _floats(s, 2, "--select"), metavar="X,Y",
                   help="pixel on the climber (first frame they appear) when other people are in view")
    g = a.add_argument_group("video")
    g.add_argument("--start", type=float, help="start time (s)")
    g.add_argument("--end", type=float, help="end time (s)")
    g.add_argument("--stride", type=int, default=1, help="analyse every Nth frame")
    g.add_argument("--fps", type=float, help="true capture frame rate, e.g. 240 for slow-motion clips")
    g.add_argument("--camera-motion", choices=["auto", "off", "similarity", "homography"], default="auto",
                   help="compensate a moving camera")
    g = a.add_argument_group("model & processing")
    g.add_argument("--model", default="heavy", help="pose model: lite, full, heavy, or a .task file")
    g.add_argument("--people", type=int, default=2, help="max people detected per frame")
    g.add_argument("--cutoff", type=float, default=5.0, help="smoothing cut-off (Hz) for X/Y")
    g.add_argument("--depth-cutoff", type=float, default=2.5, help="smoothing cut-off (Hz) for Z")
    g.add_argument("--smoother", choices=["kalman", "butterworth"], default="kalman")
    g = a.add_argument_group("outputs")
    g.add_argument("--no-video", action="store_true", help="skip the annotated video")
    g.add_argument("--no-report", action="store_true", help="skip the HTML report")
    g.add_argument("--no-cache", action="store_true", help="re-run pose estimation even if cached")
    g.add_argument("-q", "--quiet", action="store_true")

    d = sub.add_parser("download-model", help="download a pose model into the local cache")
    d.add_argument("name", nargs="?", default="heavy", choices=["lite", "full", "heavy"])
    return p


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    if args.cmd == "download-model":
        from .pose import download_model
        print(download_model(args.name))
        return 0

    video = Path(args.video)
    out = Path(args.out) if args.out else video.with_name(video.stem + "_climbsight")
    cfg = Config(
        model=args.model, num_poses=args.people, start_s=args.start, end_s=args.end,
        stride=args.stride, fps=args.fps, height_m=args.height, facing=args.facing,
        metres_per_pixel=args.mpp, calib_points=args.calib, select_xy=args.select,
        camera_motion=args.camera_motion, cutoff_hz=args.cutoff, depth_cutoff_hz=args.depth_cutoff,
        smoother=args.smoother, render_video=not args.no_video, report=not args.no_report,
    )
    from .analysis import analyze_video
    try:
        res = analyze_video(video, out, cfg, reuse=not args.no_cache, verbose=not args.quiet)
    except (FileNotFoundError, IOError, RuntimeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    if not args.quiet:
        _print_summary(res.summary)
    return 0


def _print_summary(s: dict) -> None:
    def f(v, unit="", nd=2):
        return "--" if v is None or v != v else f"{v:.{nd}f}{unit}"
    com = s.get("com", {})
    q = s.get("tracking_quality", {})
    lines = [
        "",
        f"  duration        {f(s['duration_s'], ' s', 1)}   frames {s['frames']} @ {s['fps']:.1f} fps",
        f"  tracking        {q.get('rating', '?')}  (pose found in {q.get('pose_detected_frac', 0):.0%} of frames)",
        f"  scale           {s['calibration']['source']}",
        f"  height gained   {f(com.get('height_gain_m'), ' m')}   COM peak speed {f(com.get('peak_speed_mps'), ' m/s')}",
        f"  moves           {s['moves']['hand']} hand, {s['moves']['foot']} foot, {s['moves']['dynamic']} dynamic",
        f"  immobility      {f(com.get('immobility_ratio', float('nan')) * 100, '%', 0)} of the time COM nearly still",
    ]
    for limb, d in s["limbs"].items():
        lines.append(f"  {limb:<15} peak {f(d['peak_speed_xy_mps'], ' m/s')}, path {f(d['path_length_m'], ' m', 1)},"
                     f" {d['moves']} moves")
    for w in q.get("warnings", []):
        lines.append(f"  ! {w}")
    print("\n".join(lines), file=sys.stderr)


if __name__ == "__main__":
    sys.exit(main())
