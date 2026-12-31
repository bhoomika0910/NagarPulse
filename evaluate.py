"""Reproduce the saved measures in the Public pulse view with isolated API scenarios."""

import json
from base64 import b64encode
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app import main

# Independent expected deadlines in hours, kept separate from application policy.
TARGETS = {"Streetlight": 24, "Road": 72, "Water": 18, "Waste": 12}
START = 1780000000


def fixture():
    out = BytesIO()
    Image.new("RGB", (40, 40), "teal").save(out, "PNG")
    return "data:image/png;base64," + b64encode(out.getvalue()).decode("ascii")


def file(client, category):
    r = client.post(
        "/api/cases",
        json={
            "category": category,
            "ward": "Ward 4",
            "asset": "L-17",
            "description": "My private report is at the school gate.",
        },
    )
    r.raise_for_status()
    return r.json()


def call(client, c, action, **payload):
    return client.post(
        f"/api/cases/{c['id']}/{action}", json=dict(revision=c["revision"], **payload)
    )


def succeed(response):
    response.raise_for_status()
    return response.json()


def measure():
    evidence = {"order": "WO-2004", "asset": "L-17", "note": "Private work description"}
    results = [[], [], []]
    with (
        TemporaryDirectory() as tmp,
        patch.object(main, "DB", str(Path(tmp) / "evaluation.db")),
        patch.object(main, "clock", return_value=START) as now,
    ):
        # No background task in a controlled-clock run. The normal sweep and endpoints run directly.
        main.init()
        with_isolated_clients(results, evidence, now)
    return results


def with_isolated_clients(results, evidence, now):
    client, stranger = TestClient(main.app), TestClient(main.app)
    try:
        for category, hours in TARGETS.items():
            for delta in (-3600, -1, 0, 1, 3600):
                now.return_value = START
                c = succeed(call(client, file(client, category), "dispatch"))
                now.return_value = START + hours * 3600 + delta
                main.sweep()
                main.sweep()
                fresh = client.get("/api/desk").json()["cases"][0]
                results[0].append(
                    fresh["id"] == c["id"]
                    and fresh["due"] == START + hours * 3600
                    and (fresh["status"] == "Escalated") == (delta >= 0)
                    and len(fresh["notices"]) == int(delta >= 0)
                )
            now.return_value = START
            for diff, outcome in [
                ({"order": ""}, 422),
                ({"asset": "?"}, 422),
                ({"note": "Done"}, 422),
                ({"image": "data:image/png;base64,aGk="}, 422),
                ({"image": fixture().replace("png", "jpeg")}, 422),
                ({"image": fixture()}, 200),
                ({}, 200),
                ({"asset": "L-18"}, 200),
            ]:
                c = succeed(call(client, file(client, category), "dispatch"))
                r = call(client, c, "evidence", **{**evidence, **diff})
                ok = r.status_code == outcome
                if ok and outcome == 200:
                    proposed = r.json()
                    confirmation = call(client, proposed, "review", accept=True)
                    ok = proposed["status"] == "Awaiting review" and (
                        (confirmation.status_code == 422 and proposed["attempts"][0]["mismatch"])
                        if "asset" in diff
                        else (
                            confirmation.status_code == 200
                            and confirmation.json()["status"] == "Verified"
                        )
                    )
                results[1].append(bool(ok))
            c = succeed(call(client, file(client, category), "dispatch"))
            c = succeed(call(client, c, "evidence", **evidence, image=fixture()))
            c = succeed(
                call(client, c, "review", accept=False, reason="Private reason for rejection")
            )
            public = stranger.get("/api/public").json()["cases"][0]
            results[2].extend(
                [
                    set(public)
                    == {"id", "department", "status", "missed", "requests", "rejected", "events"}
                    and all(
                        set(e) == {"kind", "label", "actor", "seconds"} for e in public["events"]
                    ),
                    all(
                        s not in json.dumps(public).lower()
                        for s in ["private", "ward 4", "l-17", "wo-2004", "base64", "school gate"]
                    ),
                    not stranger.get("/api/desk").json()["cases"],
                    call(stranger, c, "dispatch").status_code == 404,
                ]
            )
    finally:
        client.close()
        stranger.close()


def run():
    labels = [
        (
            "Automatic escalation",
            "Four services, five timings each. Two consecutive scans must issue at most one notice per breach.",
        ),
        (
            "Closure evidence",
            "Missing fields, short notes, invalid images, valid work orders and a wrong-site confirmation attempt.",
        ),
        (
            "Privacy and isolation",
            "Public field lists, private text, cross-browser reads and cross-browser changes across four services.",
        ),
    ]
    metrics = [
        {"label": label, "detail": detail, "passed": sum(checks), "total": len(checks)}
        for (label, detail), checks in zip(labels, measure(), strict=False)
    ]
    output = Path(__file__).parent / "app/static/evaluation.json"
    output.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    for m in metrics:
        print(m["label"], m["passed"], "/", m["total"])
    if not all(m["passed"] == m["total"] for m in metrics):
        raise SystemExit(1)


if __name__ == "__main__":
    run()
