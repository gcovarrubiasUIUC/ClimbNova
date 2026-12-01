import csv
import json
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.api import MAX_BYTES, SESSIONS, create_app
from backend.heart_rate import InvalidExport, analyze, read_samples

FIXTURE = Path(__file__).resolve().parents[1] / "examples/synthetic-watch.json"


def export(*records):
    return {"sections": [{"dataType": "Heart Rate", "records": list(records)}]}


def record(date, bpm):
    return {"date": date, "value": bpm, "unit": "bpm"}


class FeatureTests(unittest.TestCase):
    def test_real_time_window_raw_peaks_and_singleton_sd(self):
        report = analyze(read_samples(json.loads(FIXTURE.read_text())))
        self.assertEqual([r["smoothedBpm"] for r in report["samples"]], [90, 100, 120])
        self.assertEqual([r["tSec"] for r in report["samples"]], [0, 20, 25])
        first, second = report["minutes"]
        self.assertEqual((first["hr_mean_bpm"], first["hr_max_bpm"]), (100, 110))
        self.assertAlmostEqual(first["hr_sd_bpm"], 200 ** 0.5)
        self.assertIsNone(second["hr_sd_bpm"])

    def test_offsets_duplicates_gaps_and_simultaneous_samples(self):
        body = export(record("2026-01-01T01:03:00+01:00", 110),
                      record("2026-01-01T00:00:00Z", 100),
                      record("2026-01-01T01:00:00+01:00", 100),
                      record("2026-01-01T00:00:00Z", 80))
        body["sections"].append({"dataType": "Workouts", "workouts": []})
        report = analyze(read_samples(body))
        self.assertEqual([s["smoothedBpm"] for s in report["samples"]], [90, 90, 110])
        self.assertEqual([m["hr_sample_count"] for m in report["minutes"]], [2, 1])
        self.assertEqual(report["summary"]["durationSec"], 180)

    def test_malformed_data(self):
        for bad in [record("yesterday", 100), record("2026-01-01T12:00:00", 80),
                    *[record("2026-01-01T00:00:00Z", v) for v in [True, 0, -1, "100", float("inf"), float("nan")]],
                    {"date": "2026-01-01T00:00:00Z", "value": 90, "unit": "kcal"}]:
            with self.subTest(bad=bad), self.assertRaises(InvalidExport):
                read_samples(export(bad))


class ApiTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "heart-rate.db"
        self.auth = {"Authorization": "Bearer test-token"}
        self.client = self.enterContext(TestClient(create_app(self.db, "test-token")))
        self.path = SESSIONS + "/" + str(uuid4())
        self.data = json.loads(FIXTURE.read_text())

    def put(self):
        return self.client.put(self.path, json=self.data, headers=self.auth)

    def test_persist_read_export_retry_delete(self):
        first = self.put()
        self.assertEqual(first.status_code, 201)
        self.data["sections"][0]["records"].reverse()
        self.assertEqual(self.put().status_code, 200)
        with TestClient(create_app(self.db, "test-token")) as restarted:
            self.assertEqual(restarted.get(SESSIONS, headers=self.auth).json(), [first.json()])
            result = restarted.get(self.path, headers=self.auth).json()
            self.assertEqual(result["summary"]["maxBpm"], 130)
            csv_response = restarted.get(self.path + "/minutes.csv", headers=self.auth)
            self.assertEqual(csv_response.status_code, 200)
            rows = list(csv.DictReader(csv_response.text.splitlines()))
            self.assertEqual([r["hr_sample_count"] for r in rows], ["2", "1"])
            self.assertEqual(rows[1]["hr_sd_bpm"], "")
        self.data["sections"][0]["records"][0]["value"] = 180
        self.assertEqual(self.put().status_code, 409)
        self.assertEqual(self.client.get(self.path, headers=self.auth).json(), result)
        self.assertEqual(self.client.delete(self.path, headers=self.auth).status_code, 204)
        self.assertEqual(self.client.get(self.path, headers=self.auth).status_code, 404)
        self.assertEqual(self.client.get(SESSIONS, headers=self.auth).json(), [])

    def test_atomic_validation_and_size_limit(self):
        for body, status in [(b'{"sections":[]}', 422), (b'{}xxx', 422), (b" " * (MAX_BYTES + 1), 413)]:
            result = self.client.put(self.path, content=body,
                                     headers={**self.auth, "Content-Type": "application/json"})
            self.assertEqual(result.status_code, status)
        self.data["sections"][0]["records"].append({})
        self.assertEqual(self.put().status_code, 422)
        self.assertEqual(self.client.put(self.path, content=b"wrong type", headers=self.auth).status_code, 415)
        self.assertEqual(self.client.get(SESSIONS, headers=self.auth).json(), [])

    def test_auth_on_every_data_route(self):
        for method, path in [("GET", SESSIONS), ("GET", self.path), ("PUT", self.path),
                             ("GET", self.path + "/minutes.csv"), ("DELETE", self.path)]:
            self.assertEqual(self.client.request(method, path).status_code, 401)
        self.assertEqual(self.client.get(SESSIONS, headers={"Authorization": "Bearer wrong"}).status_code, 401)
        self.assertEqual(self.client.get("/health").status_code, 200)

    def test_parallel_retries(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            statuses = list(pool.map(lambda _: self.put().status_code, range(4)))
        self.assertEqual(sorted(statuses), [200, 200, 200, 201])
