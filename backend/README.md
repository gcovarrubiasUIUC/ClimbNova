# ClimbNova heart-rate API

Import one climbing workout’s Apple Watch heart-rate export, retrieve the measured and smoothed time series, and export the one-minute features used in SE 498 Assignment 2. The API runs locally with Python 3.11+ and SQLite. The Expo demo screens use their existing sample data. A typed client for measured sessions is available in [the wearable service](../src/services/heartRateWearable/api.ts).

To track a workout directly in the app, use the [live Apple Watch workflow](../docs/apple-watch.md). It runs on the paired devices without a file import or API token.

## Start on Windows (PowerShell)

Run these commands from the ClimbNova repository root.

```powershell
py -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
$env:CLIMBNOVA_HR_TOKEN = .\.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(32))"
.\.venv\Scripts\python -m uvicorn backend.api:app --host 127.0.0.1 --port 8000
```

On macOS or Linux, use the same working directory.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
export CLIMBNOVA_HR_TOKEN="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))')"
.venv/bin/python -m uvicorn backend.api:app --host 127.0.0.1 --port 8000
```

## Try an import

1. Open <http://127.0.0.1:8000/docs>. Click **Authorize** and enter the token from your launch shell. To display it locally in PowerShell, stop the server with Ctrl+C, run `$env:CLIMBNOVA_HR_TOKEN`, then rerun the Uvicorn command in the same shell.
2. Expand **PUT /v1/heart-rate/sessions/{session_id}** and select **Try it out**. For the example, use session ID `0241bb21-8382-47d9-bdf5-b8c43bd75626`. Paste the contents of [synthetic-watch.json](examples/synthetic-watch.json) into the request body and select **Execute**.
3. Expect three readings, a mean of 110 BPM and a maximum of 130 BPM. Use **GET** with that ID for the traces and minute features, or the **minutes.csv** route for a spreadsheet.
4. For a real import, use a new UUID for each workout. Submit the watch report JSON itself (`sections[].dataType = "Heart Rate"` with `records[].date`, `unit: "bpm"`, and numeric `value`). Choose an export spanning the intended workout. Import processes all heart-rate records in the file. It ignores workout metadata and other measurement sections.

## Endpoints

All data endpoints require `Authorization: Bearer <token>`. Use `Content-Type: application/json` on import.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/health` | Service status |
| PUT | `/v1/heart-rate/sessions/{uuid}` | Create a session (201). An identical normalized import returns 200. A conflicting import returns 409. |
| GET | `/v1/heart-rate/sessions` | Session summaries, newest first |
| GET | `/v1/heart-rate/sessions/{uuid}` | Summary, timestamped samples and minute features |
| GET | `/v1/heart-rate/sessions/{uuid}/minutes.csv` | CSV of the same minute features |
| DELETE | `/v1/heart-rate/sessions/{uuid}` | Remove the stored session (204) |

Imports are atomic. Invalid heart-rate rows return 422 with the row number when applicable. The body limit is 8 MiB. SQLite persists across restarts at `data/raw/heart-rate.sqlite3` by default. Set `CLIMBNOVA_HR_DB` to select a different local file. Keep private exports in `data/raw/` or outside the checkout. Only normalized readings and derived features are stored.

## Assignment 2 processing

| Output | Definition |
| --- | --- |
| Raw trace | Sort offset-aware timestamps in UTC. Collapse duplicate (instant, BPM) pairs. Distinct simultaneous readings are retained. |
| Smoothed trace | Average all readings in the trailing 25 seconds, excluding the left boundary and including the current instant. Each observation has equal weight. A gap ages old samples out of the filter. |
| Minute features | Group raw readings by UTC clock minute. Return sample count, arithmetic mean, raw maximum and sample standard deviation (denominator n − 1). |
| Sparse data | Include partial observed minutes. A single-reading minute has null standard deviation (blank in CSV). Empty minutes are omitted and no readings are interpolated. |
| Time reference | Each chart point has its UTC timestamp and `tSec` relative to the first imported reading. Video alignment requires a separate video start timestamp. |

The input bound of (0, 1000] BPM is a format sanity check. The API retains peaks and supplies descriptive workout statistics. Active-energy prediction, climbing-effort labels and live watch capture are outside this heart-rate import workflow.

## Calling from the app

Import `createHeartRateClient` from `src/services/heartRateWearable`. Pass the API URL and the single-user token at runtime. `importExport(sessionId, jsonText)` imports a workout. `get(sessionId)` returns its chart data, `list()` returns summaries, `minutesCsv(sessionId)` exports features and `remove(sessionId)` deletes a workout.

Loopback is local to each device. The default setup supports clients on the computer running the API. For Expo web on a different origin, set `CLIMBNOVA_HR_ORIGINS` to the exact browser origin before startup (comma-separated for multiple origins). A physical phone needs a reachable API address. Use a private HTTPS connection before transmitting real readings or the token across a network. One token grants access to all sessions in this local instance.

## Run tests

Use the virtual environment’s Python from the repository root.

```sh
python -m pip install -r backend/requirements-test.txt
python -m unittest discover -s backend/tests -v
```

Tests use synthetic readings and temporary databases. They cover sampling gaps, duplicate readings, one-sample minutes, authorization, persistence, CSV, concurrent retries and atomic rejection of invalid imports.
