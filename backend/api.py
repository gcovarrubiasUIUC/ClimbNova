"""Single-user, local heart-rate API. Launch from the repository root."""
import csv
import hmac
import io
import json
import os
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from starlette.concurrency import run_in_threadpool

from .heart_rate import InvalidExport, analyze, read_samples

MAX_BYTES = 8 * 1024 * 1024
SESSIONS = "/v1/heart-rate/sessions"
bearer = HTTPBearer(auto_error=False)


def create_app(database=None, token=None):
    path = Path(database or os.getenv("CLIMBNOVA_HR_DB", "data/raw/heart-rate.sqlite3"))
    key = token if token is not None else os.getenv("CLIMBNOVA_HR_TOKEN", "")

    @asynccontextmanager
    async def lifespan(_app):
        if not key or not key.isascii():
            raise RuntimeError("Set CLIMBNOVA_HR_TOKEN to a nonempty ASCII token.")
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path)) as conn:
            conn.execute("""CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY, started_at TEXT NOT NULL,
                summary TEXT NOT NULL, report TEXT NOT NULL
            )""")
            conn.commit()
        yield

    def authorize(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
        if credentials is None or not hmac.compare_digest(credentials.credentials.encode(), key.encode()):
            raise HTTPException(401, "A valid bearer token is required.", headers={"WWW-Authenticate": "Bearer"})

    app = FastAPI(title="ClimbNova heart rate", version="1", lifespan=lifespan)

    origins = [value.strip() for value in os.getenv("CLIMBNOVA_HR_ORIGINS", "").split(",") if value.strip()]
    if origins:
        app.add_middleware(CORSMiddleware, allow_origins=origins,
                           allow_methods=["GET", "PUT", "DELETE"],
                           allow_headers=["Authorization", "Content-Type"])

    @app.get("/health")
    def health():
        return {"status": "ok"}

    def persist(session_id, body):
        try:
            analysis = analyze(read_samples(json.loads(body)))
        except (ValueError, UnicodeError, RecursionError) as error:
            detail = str(error) if isinstance(error, InvalidExport) else "Invalid JSON export."
            raise HTTPException(422, detail) from None
        report = json.dumps(analysis, separators=(",", ":"), allow_nan=False)
        summary = analysis["summary"]
        with closing(sqlite3.connect(path)) as conn, conn:
            inserted = conn.execute(
                "INSERT INTO sessions VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
                (session_id, summary["firstSampleAt"], json.dumps(summary), report),
            ).rowcount
            if not inserted:
                previous = conn.execute("SELECT report FROM sessions WHERE id=?", (session_id,)).fetchone()[0]
                if previous != report:
                    raise HTTPException(409, "This session ID already contains different readings.")
        return {"id": session_id, **summary}, bool(inserted)

    @app.put(SESSIONS + "/{session_id}", status_code=201, dependencies=[Depends(authorize)],
             responses={200: {"description": "Existing identical import"},
                        409: {"description": "Session contains different readings"}}, openapi_extra={
        "requestBody": {"required": True, "content": {"application/json": {
            "schema": {"type": "object", "required": ["sections"], "properties": {
                "sections": {"type": "array", "items": {"type": "object"}}
            }}
        }}}
    })
    async def put(session_id: UUID, request: Request, response: Response):
        if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            raise HTTPException(415, "Use application/json.")
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > MAX_BYTES:
                raise HTTPException(413, "Export exceeds 8 MiB.")
            body.extend(chunk)
        summary, inserted = await run_in_threadpool(persist, str(session_id), body)
        response.status_code = 201 if inserted else 200
        return summary

    @app.get(SESSIONS, dependencies=[Depends(authorize)])
    def sessions():
        with closing(sqlite3.connect(path)) as conn:
            rows = conn.execute("SELECT id, summary FROM sessions ORDER BY started_at DESC, id")
            return [{"id": sid, **json.loads(summary)} for sid, summary in rows]

    def load(session_id):
        with closing(sqlite3.connect(path)) as conn:
            row = conn.execute("SELECT report FROM sessions WHERE id=?", (str(session_id),)).fetchone()
        if row is None:
            raise HTTPException(404, "Session not found.")
        return json.loads(row[0])

    @app.get(SESSIONS + "/{session_id}", dependencies=[Depends(authorize)])
    def get(session_id: UUID):
        return {"id": str(session_id), **load(session_id)}

    @app.get(SESSIONS + "/{session_id}/minutes.csv", dependencies=[Depends(authorize)])
    def export_minutes(session_id: UUID):
        minutes = load(session_id)["minutes"]
        output = io.StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=minutes[0].keys())
        writer.writeheader()
        writer.writerows(minutes)
        return Response(output.getvalue(), media_type="text/csv", headers={
            "Content-Disposition": f'attachment; filename="{session_id}-minutes.csv"'
        })

    @app.delete(SESSIONS + "/{session_id}", status_code=204, dependencies=[Depends(authorize)])
    def delete(session_id: UUID):
        with closing(sqlite3.connect(path)) as conn, conn:
            if not conn.execute("DELETE FROM sessions WHERE id=?", (str(session_id),)).rowcount:
                raise HTTPException(404, "Session not found.")
        return Response(status_code=204)

    return app


app = create_app()
