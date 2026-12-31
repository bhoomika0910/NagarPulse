"""Synthetic demo with a separate, switchable workspace in each browser."""

import asyncio
import json
import os
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager, contextmanager, suppress
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import workflow as wf

HOSTED = os.environ.get("NAGARPULSE_HOSTED") == "1" or os.environ.get("RENDER") == "true"
BASE = Path(__file__).resolve().parent
DB = os.getenv("NAGARPULSE_DB", str(BASE.parent / "nagarpulse-v2.db"))


def clock():
    return int(time.time())


@contextmanager
def store():
    db = sqlite3.connect(DB, timeout=8)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()


def init():
    with store() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, session TEXT, data TEXT)"
        )
        db.execute("CREATE INDEX IF NOT EXISTS workspace ON cases(session)")
        db.execute("CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, data TEXT)")
        if not db.execute("SELECT 1 FROM history LIMIT 1").fetchone():
            db.executemany(
                "INSERT INTO history VALUES (?,?)",
                [(c["id"], json.dumps(c)) for c in wf.samples(clock())],
            )


def save(db, c):
    c["revision"] += 1
    db.execute("UPDATE cases SET data=? WHERE id=?", (json.dumps(c), c["id"]))


def sweep():
    with store() as db:
        now = clock()
        for row in db.execute("SELECT data FROM cases").fetchall():
            c = json.loads(row[0])
            if wf.escalate(c, now + c["offset"]):
                save(db, c)


async def monitor():
    while True:
        await asyncio.to_thread(sweep)
        await asyncio.sleep(10)


@asynccontextmanager
async def lifespan(_):
    init()
    task = asyncio.create_task(monitor())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(
    title="NagarPulse",
    version="2.1",
    lifespan=lifespan,
    openapi_url=None if HOSTED else "/openapi.json",
)
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


@app.middleware("http")
async def workspace(req: Request, call_next):
    if HOSTED and req.method == "POST":
        length = req.headers.get("content-length", "")
        if not length.isascii() or not length.isdecimal() or len(length) > 5 or int(length) > 16384:
            return JSONResponse({"detail": "Use a short text-only demo request."}, status_code=413)
        if (
            req.headers.get("content-type", "").partition(";")[0].strip().lower()
            != "application/json"
        ):
            return JSONResponse({"detail": "Send a JSON request."}, status_code=415)
    sid = req.cookies.get("np_demo")
    fresh = not sid or len(sid) != 43
    req.state.sid = secrets.token_urlsafe(32) if fresh else sid
    if req.method == "POST" and req.headers.get("sec-fetch-site") == "cross-site":
        return JSONResponse({"detail": "Open this action from the local app."}, status_code=403)
    resp = await call_next(req)
    if fresh and req.url.path != "/healthz" and not req.url.path.startswith("/static/"):
        resp.set_cookie(
            "np_demo",
            req.state.sid,
            httponly=True,
            secure=HOSTED,
            samesite="lax",
            max_age=86400 if HOSTED else 2592000,
        )
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        if HOSTED
        else "frame-ancestors 'none'"
    )
    resp.headers["Cache-Control"] = "no-store" if req.url.path.startswith("/api/") else "no-cache"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


@app.get("/healthz", include_in_schema=False)
def health():
    with store() as db:
        db.execute("SELECT id FROM history LIMIT 1").fetchone()
    return {"status": "ok"}


@app.get("/")
def index():
    return FileResponse(BASE / "static" / "index.html")


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Filing(Input):
    category: Literal["Streetlight", "Waste", "Road", "Water"]
    ward: str = Field(pattern=r"^Ward [1-4]$")
    asset: str = Field(pattern=r"^[A-Z]{1,5}-[0-9]{1,6}$")
    description: str = Field(min_length=10, max_length=500)


class Change(Input):
    revision: int = Field(ge=0)


class Work(Change):
    order: str = Field(max_length=24)
    asset: str = Field(max_length=16)
    note: str = Field(max_length=500)
    image: str | None = Field(default=None, max_length=2700000)


class Decision(Change):
    accept: bool = Field(strict=True)
    reason: str = Field(default="", max_length=400)


def session(req: Request):
    return req.state.sid


@app.get("/api/desk")
def desk(sid: Annotated[str, Depends(session)]):
    sweep()
    with store() as db:
        cases = db.execute(
            "SELECT data FROM cases WHERE session=? ORDER BY rowid DESC", (sid,)
        ).fetchall()
        return {
            "hosted": HOSTED,
            "now": clock(),
            "cases": [json.loads(r[0]) for r in cases],
            "services": wf.SERVICES,
        }


@app.get("/api/public")
def public():
    sweep()
    with store() as db:
        rows = [
            wf.public_case(json.loads(r[0]))
            for r in db.execute("SELECT data FROM cases ORDER BY rowid DESC")
        ]
        rows.extend(
            json.loads(r[0]) for r in db.execute("SELECT data FROM history ORDER BY id DESC")
        )
        return {"cases": rows, "departments": wf.scorecard(rows)}


@app.post("/api/cases", status_code=201)
def file_case(item: Filing, sid: Annotated[str, Depends(session)]):
    with store() as db:
        n = db.execute("SELECT COUNT(*) FROM cases").fetchone()[0]
        if HOSTED:
            count = db.execute("SELECT count(*) FROM cases WHERE session=?", (sid,)).fetchone()[0]
            if count >= 12 or n >= 500:
                raise HTTPException(429, "Demo capacity reached. Review one of the existing cases.")
        c = wf.new_case(f"NP-{1033 + n}", **item.model_dump(), now=clock())
        db.execute("INSERT INTO cases VALUES (?,?,?)", (c["id"], sid, json.dumps(c)))
        return c


def transition(cid, sid, version, fn):
    with store() as db:
        row = db.execute("SELECT data FROM cases WHERE id=? AND session=?", (cid, sid)).fetchone()
        if not row:
            raise HTTPException(404, "Case not found in this demo workspace.")
        c = json.loads(row["data"])
        if c["revision"] != version:
            raise HTTPException(
                409, "Case updated elsewhere. Refresh and check the latest decision."
            )
        now = clock() + c["offset"]
        wf.escalate(c, now)
        try:
            fn(c, now)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        save(db, c)
        return c


@app.post("/api/cases/{cid}/dispatch")
def dispatch(cid: str, item: Change, sid: Annotated[str, Depends(session)]):
    return transition(cid, sid, item.revision, wf.dispatch)


@app.post("/api/cases/{cid}/advance")
def advance(cid: str, item: Change, sid: Annotated[str, Depends(session)]):
    def skip(c, now):
        if c["status"] not in wf.ACTIVE:
            raise ValueError("No active deadline to advance.")
        # Advance only this demo clock. The normal monitor rules decide escalation.
        jump = c["due"] - now + 60
        c["offset"] += jump
        wf.record(c, now + jump, "demo", "Simulation", "Clock moved past deadline")
        wf.escalate(c, now + jump)

    return transition(cid, sid, item.revision, skip)


@app.post("/api/cases/{cid}/evidence")
def evidence(cid: str, item: Work, sid: Annotated[str, Depends(session)]):
    if HOSTED and item.image is not None:
        raise HTTPException(422, "Photo uploads are disabled on the public demo.")

    def submit(c, t):
        if HOSTED and len(c["attempts"]) >= 8:
            raise HTTPException(429, "Use another demo case after eight visits.")
        wf.request_check(c, t, **item.model_dump(exclude={"revision"}))

    return transition(cid, sid, item.revision, submit)


@app.post("/api/cases/{cid}/review")
def review(cid: str, item: Decision, sid: Annotated[str, Depends(session)]):
    return transition(
        cid, sid, item.revision, lambda c, t: wf.review(c, t, item.accept, item.reason)
    )
