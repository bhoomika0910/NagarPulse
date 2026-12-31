"""Domain rules. Times are epoch seconds on a case-local clock."""

import base64
import binascii
import re
import warnings
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

# Review windows and routing are illustrative, not official city policy.
SERVICES = {
    "Streetlight": ("Street lighting", "Electrical crew", 24),
    "Waste": ("Sanitation", "Collection crew", 12),
    "Road": ("Road maintenance", "Road repair crew", 72),
    "Water": ("Water supply", "Pipeline crew", 18),
}
ACTIVE = {"Open", "In progress", "Reopened"}
ASSET = re.compile(r"[A-Z]{1,5}-[0-9]{1,6}\Z")


def record(c, now, kind, actor, label):
    c["events"].append({"at": now, "kind": kind, "actor": actor, "label": label})


def new_case(cid, category, ward, asset, description, now):
    department, crew, hours = SERVICES[category]
    c = {
        "id": cid,
        "category": category,
        "department": department,
        "crew": crew,
        "asset": asset,
        "ward": ward,
        "description": description,
        "start": now,
        "hours": hours,
        "due": now + hours * 3600,
        "status": "Open",
        "owner": "Intake desk",
        "offset": 0,
        "events": [],
        "notices": [],
        "attempts": [],
        "cycle": 1,
        "revision": 0,
    }
    record(c, now, "filed", "Citizen", "Report filed")
    record(c, now, "assigned", "Router", "Assigned to " + department)
    return c


def dispatch(c, now):
    if c["status"] not in ("Open", "Reopened"):
        raise ValueError("This case cannot be dispatched again.")
    previous = c["owner"]
    c.update(status="In progress", owner=c["crew"])
    record(c, now, "handoff", "Officer", previous + " → " + c["crew"])


def escalate(c, now):
    if c["status"] not in ACTIVE or now < c["due"]:
        return False
    previous = c["owner"]
    c.update(status="Escalated", owner="Duty supervisor")
    c["notices"].append(
        {
            "ref": f"ESC-{c['id'][3:]}-{c['cycle']}",
            "at": now,
            "due": c["due"],
            "previous": previous,
            "department": c["department"],
        }
    )
    record(c, now, "escalated", "SLA monitor", previous + " → Duty supervisor")
    return True


def clean_image(url):
    """Only decoded and re-encoded RGB JPEG pixels are persisted."""
    if url is None:
        return None
    try:
        head, data = url.split(",", 1)
        raw = base64.b64decode(data, validate=True)
        if len(raw) > 2_000_000:
            raise ValueError
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as img:
                if (
                    head != "data:image/" + img.format.lower() + ";base64"
                    or img.width * img.height > 12_000_000
                ):
                    raise ValueError
                img.load()
                img = ImageOps.exif_transpose(img).convert("RGB")
                img.thumbnail((1000, 1000))
                out = BytesIO()
                img.info.clear()
                img.save(out, format="JPEG", quality=83)
        return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")
    except (
        ValueError,
        OSError,
        SyntaxError,
        binascii.Error,
        Image.DecompressionBombWarning,
        Image.DecompressionBombError,
        UnidentifiedImageError,
    ) as error:
        raise ValueError("Select a readable JPEG or PNG under 2 MB and 12 megapixels.") from error


def request_check(c, now, order, asset, note, image=None):
    if c["status"] not in ("In progress", "Escalated"):
        raise ValueError("Dispatch the case before requesting verification.")
    if not re.fullmatch(r"WO-[0-9]{3,8}", order):
        raise ValueError("Enter a work order such as WO-1024.")
    if not ASSET.fullmatch(asset):
        raise ValueError("Enter the serviced location or asset ID, for example L-17.")
    if len(note.strip()) < 12 or not any(ch.isalpha() for ch in note):
        raise ValueError("Describe the work in at least 12 characters.")
    if any(a["order"] == order for a in c["attempts"]):
        raise ValueError("Use a new work order for the second visit.")
    photo = clean_image(image)
    c["attempts"].append(
        {
            "order": order,
            "asset": asset,
            "note": note,
            "photo": photo,
            "at": now,
            "mismatch": asset != c["asset"],
            "decision": None,
            "reason": None,
        }
    )
    c.update(status="Awaiting review", owner="Citizen")
    record(c, now, "evidence", "Officer", "Evidence sent for review")


def review(c, now, accept, reason):
    if c["status"] != "Awaiting review":
        raise ValueError("There is no pending request to review.")
    attempt = c["attempts"][-1]
    if accept:
        if attempt["mismatch"]:
            raise ValueError("The locations differ. Return this request for correction.")
        c.update(status="Verified", owner="Closed")
        record(c, now, "verified", "Citizen", "Repair verified")
    else:
        if len(reason.strip()) < 8:
            raise ValueError("Give a reason in at least 8 characters.")
        attempt["reason"] = reason
        c.update(
            status="Reopened",
            owner="Intake desk",
            cycle=c["cycle"] + 1,
            due=now + c["hours"] * 3600,
        )
        record(c, now, "rejected", "Citizen", "Returned for rework")
    attempt.update(decision=c["status"], decided=now)


def public_case(c):
    # Build the public representation from scratch, including only generated event fields.
    return {
        "id": c["id"],
        "department": c["department"],
        "status": c["status"],
        "missed": bool(c["notices"]),
        "requests": len(c["attempts"]),
        "rejected": sum(a["decision"] == "Reopened" for a in c["attempts"]),
        "events": [
            {
                "kind": e["kind"],
                "label": e["label"],
                "actor": e["actor"],
                "seconds": e["at"] - c["start"],
            }
            for e in c["events"]
        ],
    }


def scorecard(rows):
    result = []
    for dept, _, _ in SERVICES.values():
        cases = [r for r in rows if r["department"] == dept]
        missed = sum(r["missed"] for r in cases)
        result.append(
            {
                "department": dept,
                "total": len(cases),
                "missed": missed,
                "verified": sum(r["status"] == "Verified" for r in cases),
                "requests": sum(r["requests"] for r in cases),
                "rejected": sum(r["rejected"] for r in cases),
                "chronic": len(cases) >= 5 and missed >= 3 and missed / len(cases) >= 0.4,
            }
        )
    return sorted(result, key=lambda r: -r["missed"] / max(1, r["total"]))


def samples(now):
    """Generate actual history through the same domain transitions as new cases."""
    rows = []
    for j, (service, late) in enumerate(zip(SERVICES, [5, 2, 3, 1], strict=False)):
        for i in range(8):
            t = now - (12 + i * 4 + j) * 86400
            c = new_case(
                f"NP-{1001 + j * 8 + i}", service, "Ward 2", f"D-{j * 10 + i}", "Synthetic issue", t
            )
            dispatch(c, t + 600)
            t = c["due"] + 300 if i < late else t + 7200
            escalate(c, t)
            if i or j % 2:
                request_check(
                    c,
                    t + 300,
                    f"WO-{2000 + j * 10 + i}",
                    c["asset"],
                    "Service completed at marked site.",
                )
                if i != j + 2:
                    review(c, t + 600, i != 1 or j == 3, "Repair still incomplete.")
            rows.append(public_case(c))
    return rows
