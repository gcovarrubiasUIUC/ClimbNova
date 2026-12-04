# ClimbSight

Rock-climbing movement analysis from an ordinary video. Point it at a clip of a climb and it
measures, for every frame, where each limb is in 3D (X/Y/Z in metres), how that changes, how
fast and in which direction each limb moves, and every joint angle. On top of that it detects
holds, moves, dynamic moves and fluency metrics, and writes an interactive report.

```
climbsight analyze my_climb.mp4 --height 1.75
```

## What you get

| File | Contents |
|---|---|
| `report.html` | Interactive report: replay with the skeleton on the wall plane, hold/move timeline, limb speed, centre-of-mass height/speed, XYZ explorer, joint angles, route map, every move. Charts are synced to the replay; click any chart to jump there. |
| `annotated.mp4` | The video with skeleton, limb trails, velocity arrows, joint angles and a live readout. |
| `limbs.csv` | One row per frame: position, change since last frame, velocity (vX, vY, vZ), speed, acceleration, direction of motion and confidence for both hands, feet, elbows, knees, shoulders, the hip centre and the centre of mass. |
| `landmarks.csv` | The same measures for all 33 pose landmarks and derived points (long format). |
| `angles.csv` | Elbow, shoulder, hip, knee, ankle and wrist angles and their angular velocities; torso lean/pitch, hip and shoulder turn relative to the wall, arm/leg extension. |
| `moves.csv` | One row per move: limb, timing, distance, direction, peak/mean speed, smoothness, dynamic or static. |
| `holds.csv` | One row per still period of each hand/foot, grouped into holds (H1, H2, ... in order of first use). |
| `summary.json` | Clip-level metrics, calibration and a tracking-quality rating with warnings. |
| `DATA_DICTIONARY.md` | Every column and convention. |

### Coordinate system

| Axis | Direction |
|---|---|
| **X** | along the wall, + to the right as seen from the camera |
| **Y** | vertical, + up |
| **Z** | depth relative to the climber's mid-hip, + towards the camera (away from the wall when filmed from behind) |

X/Y start at the hip position in the first frame. *Left/right* are the climber's own.
Direction of motion (`heading_deg`) is measured in the wall plane: 0° = moving right,
90° = straight up, ±180° = left, −90° = down. `elevation_deg` is the angle out of the wall plane.
Joint angles are 3D; 180° means fully straight.

## Install

Python 3.9–3.12 (the versions MediaPipe ships wheels for). No GPU needed.

```
cd climbsight
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -e .
```

The first run downloads the pose model (MediaPipe Pose Landmarker "heavy", about 30 MB) to
`~/.cache/climbsight/models`. To fetch it ahead of time: `climbsight download-model heavy`.
Offline machines can pass `--model /path/to/pose_landmarker_heavy.task`.

## Usage

```
climbsight analyze VIDEO [-o OUTDIR] [options]
```

| Option | What it does |
|---|---|
| `--height 1.75` | Climber height in metres. Sets the absolute scale of all distances and speeds. |
| `--calib X1,Y1,X2,Y2,M` | Instead of height: two pixel points in the first frame and the real distance between them (a volume edge, a tape mark). Most accurate. |
| `--start 3 --end 41` | Analyse part of the video (seconds). |
| `--fps 240` | True capture rate for slow-motion clips, so speeds are in real time. |
| `--select X,Y` | A pixel on the climber (first frame they appear) if other people are in view and the wrong person gets picked. |
| `--facing wall\|camera\|auto` | Which way the climber faces the camera. Default `wall` (filmed from behind). |
| `--camera-motion auto\|off\|similarity\|homography` | Camera-motion compensation. `auto` detects a fixed camera and skips it. |
| `--model heavy\|full\|lite` | Pose model size: heavy is most accurate, lite is fastest. |
| `--cutoff 5 --depth-cutoff 2.5` | Smoothing cut-off frequencies (Hz) for X/Y and Z. |
| `--no-video`, `--no-report` | Skip the slower outputs. |

Pose estimation is cached in `raw_pose.npz`, so re-running with different analysis settings
(height, thresholds, cut-offs) takes seconds.

### Python

```python
from climbsight import analyze_video, Config

res = analyze_video("climb.mp4", "climb_out", Config(height_m=1.75))
tables = res.tables()            # pandas DataFrames: limbs, landmarks, angles, moves, holds
tables["limbs"][["time_s", "right_hand_vY_mps"]]
res.summary["com"]["height_gain_m"]
```

`res.points[name]` holds (T, 3) positions for every landmark and derived point, `res.kin[name]`
the velocity/speed/acceleration/direction series, `res.angles` the joint angles.

## Filming tips

These matter more than any setting:

* **Tripod or steady hands, camera square to the wall**, far enough back that the whole climb
  stays in frame. A moving camera is compensated, but a fixed one is more accurate.
* **Film from behind the climber**, roughly at mid-height of the problem.
* **The climber should be large in the frame** (at least a third of the frame height).
  The report warns when they are too small.
* 30 fps is fine; 60 fps helps for fast dynamic moves. Good light reduces motion blur.
* Pass `--height` (or `--calib`) for accurate metres and m/s. Angles, directions, timing and
  move detection do not depend on it.

## How it works

1. **3D pose per frame** with MediaPipe Pose Landmarker (BlazePose GHUM 3D): 33 landmarks, each
   with image coordinates, a visibility score and a metric 3D "world" position.
2. **Climber selection.** Everyone the model sees is kept; a Viterbi pass picks the person who
   looks like the climber (hands raised, large, visible) and moves continuously.
3. **Camera-motion compensation.** Wall texture outside the climber is tracked with optical
   flow; every frame is registered to the first, so positions are relative to the wall.
4. **Cleaning.** Left/right label swaps are repaired from frame-to-frame continuity (whole-body
   mirror flips also fix the depth sign); spikes are removed with a Hampel filter; each coordinate
   is smoothed with a zero-lag Rauch–Tung–Striebel smoother whose measurement noise follows the
   landmark's visibility, so occluded stretches lean on the motion model. With full visibility
   the response is |H(f)| = 1 / (1 + (f / 5 Hz)^6); depth uses 2.5 Hz.
5. **Metres.** The 2D skeleton is compared with the model's 3D skeleton to put X/Y (from the
   image) and Z (from the 3D model) on one scale, which the climber's height fixes absolutely.
6. **Kinematics.** Velocities and accelerations by central differences, direction of motion,
   3D joint angles, and the centre of mass from a 14-segment body model (Dempster via Winter).
7. **Climbing analysis.** A hand or foot that stays inside a small box (7 cm hands, 10 cm feet)
   for at least 0.3 s is still, usually on a hold (a flagging foot also counts as still).
   Relocations beyond 10 cm (hands) / 15 cm (feet) are moves; a move is dynamic when the centre
   of mass exceeds 0.9 m/s during it. Contacts within 12 cm are grouped into holds. Fluency
   metrics: immobility ratio (share of time the centre of mass is nearly still) and the
   geometric index of entropy (log2 of twice the path length over the convex-hull perimeter;
   Cordier et al.).

All thresholds live in `climbsight/config.py`.

## Accuracy and limits

* **The maths is verified against synthetic climbs with known motion** (`tests/`): with 1 px
  landmark noise, scale is recovered within 0.2 %, peak speeds within 4 %, directions within
  1.2°, joint angles within 0.5°, move distances within 1 mm.
* **On real video the pose model sets the accuracy.** X/Y are the most reliable (typically a few
  cm); Z comes from a single camera and is best read as relative (roughly ±10–15 cm).
* Occluded limbs (a hand behind the head, a leg behind the body) are estimated and marked
  with low `confidence`; they are excluded from move detection and peak speeds.
* Hard cases: roofs and inverted positions, climbers small in the frame, heavy motion blur,
  several people overlapping. The tracking-quality rating in `summary.json` and the report
  flags these.
* The scale assumes the climber stays at a roughly constant distance from the camera (a
  vertical wall filmed square-on). Strongly angled shots distort distances.

## Tests

```
python -m pytest tests        # or: python tests/test_synthetic.py
```

## Layout

```
climbsight/
  cli.py          command line
  analysis.py     pipeline orchestration, Result object
  extract.py      video pass: pose + camera motion, cached raw track
  pose.py         MediaPipe backend and model download
  tracking.py     choosing the climber among detected people
  stabilize.py    camera-motion compensation
  clean.py        left/right repair, spike removal, smoothing
  calibrate.py    metres and the wall coordinate frame
  kinematics.py   velocity, acceleration, direction, joint angles
  climbing.py     holds, moves, fluency metrics, summary
  skeleton.py     landmarks, body-segment model
  export.py       CSV/JSON + data dictionary
  render.py       annotated video
  report.py       interactive HTML report (templates/report.html)
tests/            synthetic ground-truth tests
```
