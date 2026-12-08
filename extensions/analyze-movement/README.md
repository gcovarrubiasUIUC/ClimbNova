# Analyze movement

The main ClimbNova app can send a selected video to ClimbSight on your computer. Picking a clip opens the movement screen. Tapping **Analyze movement** uploads it for frame-by-frame pose tracking.

## Test on iPhone with Expo Go

In PowerShell, open the **ClimbNova Git repository** that contains `package.json`. Stop any previous Expo server with Ctrl+C. Use Node.js 24, Git, and Expo Go with SDK 58 support. Run each command after the preceding one succeeds.

```powershell
git pull --ff-only
npm.cmd ci
npm.cmd run movement:setup
npm.cmd run movement:phone
```

Setup detects a 64-bit Python 3.11 or 3.12 interpreter, installs the analyzer in a dedicated virtual environment, and downloads and verifies the pose model. If setup reports that Python is missing, run `winget install --exact --id Python.Python.3.12`, reopen PowerShell in the repository, then repeat the last two commands. If WinGet is unavailable, use the 64-bit Python 3.12 Windows installer from python.org. The main app runs directly from the repository.

Keep the phone and computer on the same trusted Wi-Fi. If the launcher lists multiple network addresses, find the Wi-Fi adapter’s IPv4 address with `ipconfig` and run `npm.cmd run movement:phone -- 192.168.1.50`, substituting that address. Allow Node through Windows Firewall on your private network if prompted. Scan the new QR code with the iPhone Camera, then choose **Analyze → Choose from library → Analyze movement**. Keep the terminal open. The analyzer accepts one video at a time, up to 150 MiB and five minutes. Apple Watch capture requires the separate signed native app.

### Save and review a climb

Enter the climb name and optional grade before starting. A completed run saves the report with the video on this device. The saved review opens automatically with an efficiency rating, move count and **What to improve next**. Each placement cue links to a timestamp. Directions refer to the camera view, and cues require usable limb tracking. When you also analyze marked handholds, the review can identify a matching hand contact at the end of a reach.

Open the middle **Sessions → Saved climbs** tab to search and reopen reports or rename a climb. Reopening a saved report works with the analyzer offline. Rerunning the same selected clip updates its record. Each newly selected video is a separate attempt. Video and report storage is limited by space on the device.

### Reading the report

Enter the filmed climber’s height before analysis to calibrate the image. The route still uses the first video frame and highlights a suggested hand sequence and a supporting foothold per reach when available. Use **Adjust height or holds** to compare heights, select a route color or tap the start, finish and missing holds. **Save route plan** keeps those edits locally. This 2D estimate cannot measure grip, wall depth or individual reach. For an older saved report, use **Generate updated movement review** once. Single-climber tracking is the default. Enable the multiple-people option when other people are visible.

The report shows the clip name, estimated hand and foot moves, tracking quality, and a timeline you can tap to check each estimate against the video. Path efficiency compares straight-line displacement from the start to the highest tracked body position with total tracked body travel in the image. For example, a 1.5 m displacement across a 2 m path gives 75%. A traverse, intentional downclimb, or drop after the finish can lower this number. Compare attempts on the same route with similar framing and trim the clip to the climb.

A whole-clip rating requires a confidently tracked body centre in at least 90% of sampled frames, gaps of at most half a second, and displacement of at least one tenth of a body height. A position jump faster than three body heights per second splits the track. If a whole-clip rating is unavailable, the review uses the longest qualifying section of at least two seconds and shows its timestamps. With insufficient reliable movement it shows **Unrated**. Limb tracking has its own quality warnings. Those are prototype display thresholds. Path efficiency describes the geometry of the clip. Technique and physical effort require independent validation. Home and Progress still summarize demo sessions. The sample climb and YouTube preview can generate explicitly simulated reports.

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

Open the `http://127.0.0.1:…` address printed in the terminal. The server runs on your computer and reads your videos locally. The default base is the current Git commit (HEAD). Re-run preparation into a new folder after pulling updates.

## Try one clip

1. Go to **Analyze → Choose from library** and select a climb up to five minutes. The analysis page carries the selected video forward.
2. On **Climb Analysis**, enter your height and weight if available, then click **Analyze movement**. The report shows estimated hand and foot movements, tracking quality, and a timeline that seeks to each movement. Open the detail tabs for the centre-of-mass trajectory, movement speed, relative movement intensity, and joint angle ranges. Entering height enables distance and speed estimates in metres and metres per second.
3. To analyze specific holds, upload a wall photo or click **Mark holds on a video frame**. Set the four start contacts and the finish, then confirm the route. The same video is also used for wall tracking. Use **Review finish** to check a finish the model did not confirm.
4. Open **Calories** for a rough range based on your weight and the full video duration, including pauses. The calculation uses [adult climbing activity reference values](https://pacompendium.com/sports/).

Movement counts describe relocations between resting positions. Wall tracking describes hand-contact intervals at selected holds. These counts can differ for the same climb. The real reports are estimates from the clip and can miss occluded limbs.

The motion engine is the team-supplied ClimbSight 0.1.0 package. The extension contains its code, the ClimbNova integration, and the trained handhold-matching weights. Use your own video and wall photo for the preview.
