"""Check the deployment profile with HTTPS cookies and temporary storage."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main
from evaluate import call, file, fixture, succeed


class HostedTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for setting in [
            patch.object(main, "HOSTED", True),
            patch.object(main, "DB", str(Path(temp.name) / "hosted.db")),
        ]:
            setting.start()
            self.addCleanup(setting.stop)
        main.init()
        self.client = TestClient(main.app, base_url="https://testserver")
        self.addCleanup(self.client.close)

    def test_readiness_and_session(self):
        health = self.client.get("/healthz")
        self.assertEqual(health.json(), {"status": "ok"})
        self.assertNotIn("set-cookie", health.headers)
        home = self.client.get("/")
        self.assertIn("secure", home.headers["set-cookie"].lower())
        self.assertTrue(self.client.get("/api/desk").json()["hosted"])

    def test_text_only_workflow(self):
        c = succeed(call(self.client, file(self.client, "Streetlight"), "dispatch"))
        c = succeed(call(self.client, c, "advance"))
        proof = {"order": "WO-1234", "asset": "L-17", "note": "The lamp now works."}
        self.assertEqual(
            call(self.client, c, "evidence", **proof, image=fixture()).status_code, 422
        )
        c = succeed(call(self.client, c, "evidence", **proof))
        c = succeed(call(self.client, c, "review", accept=True))
        self.assertEqual(c["status"], "Verified")

    def test_body_limits(self):
        self.assertEqual(
            self.client.post("/api/cases", json={"description": "A" * 17000}).status_code, 413
        )
        self.assertEqual(self.client.post("/api/cases", content="abc").status_code, 415)

    def test_case_cap(self):
        for _ in range(12):
            file(self.client, "Waste")
        r = self.client.post(
            "/api/cases",
            json={
                "category": "Water",
                "asset": "P-17",
                "description": "Synthetic sample",
                "ward": "Ward 1",
            },
        )
        self.assertEqual(r.status_code, 429)
