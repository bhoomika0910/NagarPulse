"""Regression tests. Every test has an independent temporary database."""

import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main, workflow
from evaluate import call, file, fixture, succeed


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for item in [
            patch.object(main, "DB", str(Path(tmp.name) / "test.db")),
            patch.object(main, "clock", return_value=1800000000),
        ]:
            self.now = item.start()
            self.addCleanup(item.stop)
        main.init()
        self.api = TestClient(main.app)
        self.addCleanup(self.api.close)
        self.c = file(self.api, "Streetlight")
        self.order = {"order": "WO-1002", "asset": "L-17", "note": "Replaced and tested lamp."}

    def step(self, action, **payload):
        self.c = succeed(call(self.api, self.c, action, **payload))

    def get(self):
        return self.api.get("/api/desk").json()["cases"][0]

    def test_assignment_preserves_deadline(self):
        due = self.c["due"]
        self.now.return_value += 180
        self.step("dispatch")
        self.assertEqual(self.c["due"], due)
        self.assertEqual(self.c["events"][-1]["kind"], "handoff")

    def test_monitor_without_demo_button(self):
        self.now.return_value = self.c["due"]
        main.sweep()
        main.sweep()
        self.assertEqual(self.get()["status"], "Escalated")
        self.assertEqual(len(self.get()["notices"]), 1)

    def test_complete_demo_and_metrics(self):
        self.step("dispatch")
        self.step("advance")
        self.step("evidence", **{**self.order, "asset": "L-18"})
        self.assertEqual(call(self.api, self.c, "review", accept=True).status_code, 422)
        self.assertEqual(call(self.api, self.c, "review", accept=False).status_code, 422)
        self.step("review", accept=False, reason="Wrong lamp. Try again.")
        self.assertEqual(self.c["cycle"], 2)
        self.assertEqual(self.c["status"], "Reopened")
        self.step("dispatch")
        self.assertEqual(call(self.api, self.c, "evidence", **self.order).status_code, 422)
        self.step("evidence", **{**self.order, "order": "WO-1003"})
        self.step("review", accept=True)
        self.assertEqual(self.get()["status"], "Verified")
        self.assertEqual(self.get()["attempts"][0]["decision"], "Reopened")
        self.assertEqual(len(self.get()["notices"]), 1)
        top = self.api.get("/api/public").json()["departments"][0]
        self.assertTrue(top["chronic"])
        self.assertEqual(
            [top[k] for k in ("missed", "total", "verified", "requests", "rejected")],
            [6, 9, 6, 9, 2],
        )

    def test_stale_action(self):
        stale = self.c
        self.step("dispatch")
        self.assertEqual(call(self.api, stale, "dispatch").status_code, 409)

    def test_concurrent_dispatch_is_serialized(self):
        def send(_):
            return call(self.api, self.c, "dispatch").status_code

        with ThreadPoolExecutor(2) as threads:
            self.assertEqual(sorted(threads.map(send, [1, 2])), [200, 409])
        self.assertEqual(sum(e["kind"] == "handoff" for e in self.get()["events"]), 1)

    def test_each_reopened_cycle_can_escalate_once(self):
        self.step("advance")
        self.step("evidence", **self.order)
        self.step("review", accept=False, reason="Lamp still dark")
        self.assertEqual(self.get()["status"], "Reopened")
        self.step("advance")
        self.assertEqual(len({n["ref"] for n in self.get()["notices"]}), 2)
        self.assertEqual(self.api.get("/api/public").json()["cases"][0]["missed"], True)

    def test_verified_state_is_terminal(self):
        self.step("dispatch")
        self.step("evidence", **self.order)
        self.step("review", accept=True)
        for act, opts in [
            ("review", {"accept": True}),
            ("dispatch", {}),
            ("advance", {}),
            ("evidence", self.order),
        ]:
            self.assertEqual(call(self.api, self.c, act, **opts).status_code, 422)

    def test_waiting_on_citizen_does_not_breach(self):
        self.step("dispatch")
        self.step("evidence", **self.order)
        self.now.return_value += 10 * 86400
        self.assertEqual(self.get()["notices"], [])

    def test_no_early_closure(self):
        self.assertEqual(call(self.api, self.c, "review", accept=True).status_code, 422)
        self.assertEqual(call(self.api, self.c, "evidence", **self.order).status_code, 422)

    def test_public_is_minimal(self):
        self.step("dispatch")
        self.step("evidence", **self.order, image=fixture())
        self.step("review", accept=False, reason="Behind the green shop")
        body = self.api.get("/api/public").text.lower()
        for field in (
            "ward",
            "l-17",
            "behind the green shop",
            "wo-1002",
            "replaced",
            "photo",
            "school gate",
            "data:image",
        ):
            self.assertNotIn(field, body)

    def test_isolation(self):
        stranger = TestClient(main.app)
        self.addCleanup(stranger.close)
        self.assertEqual(stranger.get("/api/desk").json()["cases"], [])
        self.assertEqual(call(stranger, self.c, "dispatch").status_code, 404)
        self.assertEqual(stranger.get("/api/public").json()["cases"][0]["id"], self.c["id"])

    def test_images_reencoded(self):
        self.step("dispatch")
        self.step("evidence", **self.order, image=fixture())
        self.assertTrue(self.get()["attempts"][0]["photo"].startswith("data:image/jpeg;base64,"))

    def test_intake_rules_and_hindi(self):
        form = {
            "category": "Waste",
            "asset": "B-11",
            "ward": "Ward 3",
            "description": "कचरा उठाने कोई नहीं आया है।",
        }
        for overrides in (
            {"category": "Other"},
            {"asset": "bad"},
            {"description": " " * 10},
            {"ward": "Ward 9"},
            {"status": "Verified"},
        ):
            self.assertEqual(
                self.api.post("/api/cases", json={**form, **overrides}).status_code, 422
            )
        self.assertEqual(
            self.api.post("/api/cases", json=form).json()["description"], form["description"]
        )

    def test_persistence_and_seed_idempotence(self):
        self.step("dispatch")
        main.init()
        self.assertEqual(self.get()["owner"], "Electrical crew")
        self.assertEqual(len(self.api.get("/api/public").json()["cases"]), 33)

    def test_flag_threshold(self):
        for size, missed, expected in (
            (4, 4, False),
            (5, 2, False),
            (5, 3, True),
            (10, 4, True),
            (11, 4, False),
        ):
            data = [
                {
                    "department": "Street lighting",
                    "status": "Open",
                    "missed": i < missed,
                    "requests": 0,
                    "rejected": 0,
                }
                for i in range(size)
            ]
            self.assertEqual(workflow.scorecard(data)[0]["chronic"], expected)


if __name__ == "__main__":
    unittest.main()
