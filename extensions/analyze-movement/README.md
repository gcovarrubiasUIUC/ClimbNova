# Analyze movement

This extension adds a local video-analysis workflow to ClimbNova. It prepares an independent preview from the original app revision. The repository's existing app files remain available for the original demo and Apple Watch workflows.

## Run the preview on Windows

Use a Git clone of this repository, Node.js 24, and 64-bit Python 3.12. From the repository root in PowerShell, download the MediaPipe Pose Landmarker Full model and prepare the preview in a new sibling folder.

```powershell
Invoke-WebRequest -Uri 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task' -OutFile "$env:TEMP\pose_landmarker_full.task"
py -3.12 .\extensions\analyze-movement\prepare.py --pose-model "$env:TEMP\pose_landmarker_full.task" --output ..\ClimbNova-movement-preview
Set-Location ..\ClimbNova-movement-preview
```

Install the preview's dependencies, build the web app, and start the local analyzer.

```powershell
py -3.12 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r .\climbing\requirements.txt
npm.cmd ci
npx.cmd expo export --platform web --output-dir climbing/desktop-preview/web
$env:CLIMBNOVA_MODEL_DIR = (Resolve-Path .\climbing).Path
$env:CLIMBNOVA_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
node .\climbing\desktop-preview\serve.cjs
```

Open the `http://127.0.0.1:…` address printed in the terminal. The server runs on your computer and reads your videos locally. If preparation reports a missing base commit in a shallow clone, fetch the full history before retrying.

## Try one clip

1. Go to **Analyze → Choose from library** and select a climb up to five minutes. The analysis page carries the selected video forward.
2. On **Climb Analysis**, enter your height and weight if available, then click **Analyze movement**. The report shows estimated hand and foot movements, tracking quality, and a timeline that seeks to each movement. Open the detail tabs for the centre-of-mass trajectory, movement speed, relative movement intensity, and joint angle ranges. Entering height enables distance and speed estimates in metres and metres per second.
3. To analyze specific holds, upload a wall photo or click **Mark holds on a video frame**. Set the four start contacts and the finish, then confirm the route. The same video is also used for wall tracking. Use **Review finish** to check a finish the model did not confirm.
4. Open **Calories** for a rough range based on your weight and the full video duration, including pauses. The calculation uses [adult climbing activity reference values](https://pacompendium.com/sports/).
5. **Generate simulated report** opens the demo for the same clip. Its movement scores are simulated. The report marks Apple Watch heart-rate data as unavailable and respiratory rate as unrecorded.

Movement counts describe relocations between resting positions. Wall tracking describes hand-contact intervals at selected holds. These counts can differ for the same climb. The real reports are estimates from the clip and can miss occluded limbs.

The motion engine is the team-supplied ClimbSight 0.1.0 package. The extension contains its code, the ClimbNova integration, and the trained handhold-matching weights. Use your own video and wall photo for the preview.
