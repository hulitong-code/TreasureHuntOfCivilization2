"""本地端到端测试。使用随机回环端口、模拟 Cup 和临时数据库。"""

import http.client
import json
import secrets
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

import server


def document(seed="伊洛", revision=0):
    return {"revision": revision, "save": {
        "version": 1, "seed": seed, "game": {"time": 83.5},
        "chart": {"seen": [1, 2, 3]}, "extra": ["保留扩展字段"]}}


class MockCup(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.paths.append(self.path)
        account = self.server.accounts.get(self.headers.get("Authorization"))
        status, body = self.server.response or (
            (200, {"ok": True, "user": account}) if account else (401, {"ok": False}))
        self.send_response(status)
        self.end_headers()
        self.wfile.write(body if isinstance(body, bytes) else server.encode(body))

    def log_message(self, *args):
        pass


class SaveTests(unittest.TestCase):
    def start(self, application):
        self.addCleanup(application.server_close)
        worker = threading.Thread(target=application.serve_forever, args=(.01,), daemon=True)
        worker.start()
        self.addCleanup(worker.join)
        self.addCleanup(application.shutdown)
        return application

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name, "private", "saves.sqlite3")
        self.alice, self.bob = ("Bearer " + secrets.token_hex(24) for _ in range(2))
        self.cup = ThreadingHTTPServer(("127.0.0.1", 0), MockCup)
        self.cup.paths = []
        self.cup.response = None
        self.cup.accounts = {
            self.alice: {"id": 11, "name": "河畔", "role": "admin", "email": "private"},
            self.bob: {"id": "12", "name": "河畔"}}
        self.start(self.cup)
        cup_address = patch.object(server, "CUP_ADDRESS", self.cup.server_address)
        cup_address.start()
        self.addCleanup(cup_address.stop)
        self.api = self.start(server.SaveServer(self.path, 0))

    def call(self, method="GET", body=None, account=None, status=200,
             path=server.ENDPOINT, headers=None):
        h = {"Origin": server.ORIGIN, "Sec-Fetch-Site": "same-origin",
             "Content-Type": "application/json; charset=utf-8"}
        if account != "":
            h["Authorization"] = account or self.alice
        h.update(headers or {})
        if body is not None and not isinstance(body, bytes):
            body = server.encode(body)
        with closing(http.client.HTTPConnection(*self.api.server_address, timeout=10)) as req:
            req.request(method, path, body=body, headers=h)
            with req.getresponse() as res:
                data = json.loads(res.read())
                self.assertIsNone(res.getheader("Access-Control-Allow-Origin"))
                self.assertIn("no-store", res.getheader("Cache-Control"))
                if status is not None:
                    self.assertEqual(res.status, status)
                if res.status != 200:
                    self.assertTrue(data["error"])
                    self.assertNotIn("save", data)
                return (res.status, data) if status is None else data

    def test_identity_isolation_and_revocation(self):
        self.assertEqual(self.call(), {"user": {"id": "11", "name": "河畔"},
                                      "revision": 0, "savedAt": 0, "save": None})
        doc = document()
        doc["user"] = {"id": "12"}
        out = self.call("PUT", doc)
        self.assertEqual(set(out), {"revision", "savedAt"})
        self.assertGreater(out["savedAt"], 10**12)
        self.assertEqual(out["revision"], 1)
        self.assertEqual(self.call()["save"], doc["save"])
        self.assertIsNone(self.call(account=self.bob)["save"])
        self.call("PUT", document(999), account=self.bob)
        self.assertEqual(self.call(account=self.bob)["save"]["seed"], 999)
        self.assertEqual(self.call()["save"]["seed"], "伊洛")
        del self.cup.accounts[self.alice]
        self.call(status=401)
        self.call("PUT", document(111, 1), status=401)
        self.assertEqual(set(self.cup.paths), {"/api/me"})
        for path in self.path.parent.iterdir():
            contents = path.read_bytes()
            self.assertFalse(any(value.split()[1].encode() in contents
                                 for value in (self.alice, self.bob)))

    def test_atomic_revision_and_one_backup(self):
        for revision in range(3):
            barrier = threading.Barrier(2)

            def submit(seed):
                barrier.wait(timeout=4)
                return self.call("PUT", document(seed, revision), status=None)[0]

            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(submit, [revision * 2, revision * 2 + 1]))
            self.assertEqual(sorted(results), [200, 409])
            got = self.call()
            self.assertEqual(got["revision"], revision + 1)
            self.assertEqual(got["save"]["seed"], revision * 2 + results.index(200))
            if revision:
                with closing(sqlite3.connect(self.path)) as db:
                    rows = db.execute("SELECT previous_revision, previous_saved_at, "
                                      "previous_payload FROM saves").fetchall()
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0][:2], (previous["revision"], previous["savedAt"]))
                self.assertEqual(json.loads(rows[0][2]), previous["save"])
            previous = got
        self.call("PUT", document(4, 10), status=409)
        server.initialize(self.path)
        self.assertEqual(self.call(), previous)

    def test_no_auth_cross_origin_and_errors(self):
        self.call(account="", status=401)
        self.call(account="Basic invalid", status=401)
        self.call("PUT", document(), headers={"Origin": "https://other.invalid"}, status=403)
        self.call(headers={"Sec-Fetch-Site": "cross-site"}, status=403)
        self.call("OPTIONS", status=405)
        self.call("DELETE", status=405)
        self.call(path=server.ENDPOINT + "/extra", status=404)
        self.assertFalse(self.cup.paths)
        for self.cup.response in ((500, {}), (200, b"unexpected"),
                                  (200, {"user": {"id": True, "name": "x"}}),
                                  (200, {"ok": False}), (302, {})):
            self.call(status=503)
            self.call("PUT", document(), status=503)
        self.cup.response = None
        self.assertIsNone(self.call()["save"])

    def test_reject_invalid_data_before_update(self):
        for body in [b"", b"\xff", b"{", b"[]", {}, {"save": None, "revision": 0},
                     document(1, True), document(1, -1), document(1, 1.5),
                     document([]), document(False)]:
            self.call("PUT", body, status=400)
        for key, value in (("game", []), ("chart", None), ("version", True),
                           ("version", 2), ("version", 1.0)):
            doc = document()
            doc["save"][key] = value
            self.call("PUT", doc, status=400)
        self.call("PUT", document(), headers={"Content-Type": "text/plain"}, status=415)
        self.assertIsNone(self.call()["save"])

    def test_exact_size_limit(self):
        doc = document()
        doc["save"]["padding"] = ""
        doc["save"]["padding"] = "x" * (server.MAX_BODY - len(server.encode(doc)))
        raw = server.encode(doc)
        self.call("PUT", raw)
        # 只发送超限的长度头，验证服务无需等待正文便能拒绝超大请求。
        self.call("PUT", headers={"Content-Length": str(len(raw) + 1)}, status=413)
        self.assertEqual(self.call()["revision"], 1)

    def test_rate_limit(self):
        for _ in range(60):
            self.api.limits.check(("writer", "11"), 60)
        self.call("PUT", document(), status=429)
        self.call("PUT", document(), account=self.bob)
        self.assertIsNone(self.call()["save"])


if __name__ == "__main__":
    unittest.main()
