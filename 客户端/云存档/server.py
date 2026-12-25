"""文明求索 2 云存档。只接收本机 nginx 的请求，身份由 Cup 逐次确认。"""

import http.client
import json
import logging
import os
import re
import sqlite3
import threading
import time
from collections import OrderedDict
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ENDPOINT = "/wenming2/api/save"
ORIGIN = "https://3swordsmen.com"
MAX_BODY = 4 * 1024 * 1024
CUP_ADDRESS = ("127.0.0.1", 8133)
DATABASE = Path("/var/lib/wenming2-save/saves.sqlite3")


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False,
                      separators=(",", ":")).encode("utf-8")


class Rejected(Exception):
    def __init__(self, status, code, message):
        super().__init__(code)
        self.status = status
        self.body = {"code": code, "error": message}


def unauthorized():
    return Rejected(401, "UNAUTHORIZED", "请先登录 Cup 账号")


def cup_user(authorization):
    if not authorization or len(authorization) > 4096 or not re.fullmatch(
            r"(?i:Bearer) [a-zA-Z0-9._~+/-]+=*", authorization):
        raise unauthorized()
    # 固定上游，不跟随重定向，不转发 Cookie 或用户提交的身份字段。
    try:
        with closing(http.client.HTTPConnection(*CUP_ADDRESS, timeout=3)) as cup:
            cup.request("GET", "/api/me", headers={
                "Authorization": authorization, "Accept": "application/json"})
            with cup.getresponse() as result:
                if result.status in (401, 403):
                    raise unauthorized()
                if result.status != 200:
                    raise ValueError
                raw = result.read(65537)
                if len(raw) > 65536:
                    raise ValueError
                data = json.loads(raw.decode("utf-8"))
                account = data["user"]
                uid, name = account["id"], account["name"]
                if (data.get("ok") is False or type(uid) not in (str, int)
                        or not str(uid).strip() or not isinstance(name, str)):
                    raise ValueError
                return {"id": str(uid), "name": name}
    except (OSError, http.client.HTTPException, ValueError, TypeError, KeyError, RecursionError):
        raise Rejected(503, "CUP_UNAVAILABLE", "Cup 暂时无法验证登录状态") from None


def decode_save(raw):
    try:
        data = json.loads(raw.decode("utf-8"))
        revision, save = data["revision"], data["save"]
        if (type(revision) is not int or not 0 <= revision < 2**53
                or type(save["version"]) is not int or save["version"] != 1
                or type(save["seed"]) not in (int, str)
                or not isinstance(save["game"], dict)
                or not isinstance(save["chart"], dict)):
            raise ValueError
        payload = encode(save)
    except (KeyError, ValueError, TypeError, RecursionError):
        raise Rejected(400, "INVALID_SAVE", "存档格式或版本不正确") from None
    if len(payload) > MAX_BODY:
        raise Rejected(413, "TOO_LARGE", "存档超过 4 MiB")
    return revision, payload


def initialize(path):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("""CREATE TABLE IF NOT EXISTS saves (
            account TEXT PRIMARY KEY NOT NULL,
            revision INTEGER NOT NULL,
            saved_at INTEGER NOT NULL,
            payload BLOB NOT NULL,
            previous_revision INTEGER,
            previous_saved_at INTEGER,
            previous_payload BLOB
        )""")


def read_save(path, uid):
    with closing(sqlite3.connect(path)) as db:
        row = db.execute("SELECT revision,saved_at,payload FROM saves WHERE account=?",
                         (uid,)).fetchone()
    if not row:
        return {"revision": 0, "savedAt": 0, "save": None}
    return {"revision": row[0], "savedAt": row[1], "save": json.loads(row[2])}


def write_save(path, uid, revision, payload):
    now = time.time_ns() // 1_000_000
    # 版本比较、轮换上一份备份和更新内容在同一条 SQL 完成。
    with closing(sqlite3.connect(path)) as db, db:
        if revision == 0:
            result = db.execute("""INSERT INTO saves(account,revision,saved_at,payload)
                VALUES (?,1,?,?) ON CONFLICT(account) DO NOTHING""", (uid, now, payload))
        else:
            result = db.execute("""UPDATE saves SET previous_revision=revision,
                previous_saved_at=saved_at,previous_payload=payload,
                revision=revision+1,saved_at=?,payload=?
                WHERE account=? AND revision=?""", (now, payload, uid, revision))
        if result.rowcount != 1:
            raise Rejected(409, "CONFLICT", "云端已有新存档，请先读取最新进度")
    return {"revision": revision + 1, "savedAt": now}


class Limits:
    """限制匿名请求和每账号写入频率。只保留有界计数器，不保存令牌。"""
    def __init__(self):
        self.lock = threading.Lock()
        self.counts = OrderedDict()

    def check(self, key, limit):
        with self.lock:
            now = time.monotonic()
            end, count = self.counts.pop(key, (0, 0))
            if now >= end:
                end, count = now + 60, 0
            self.counts[key] = (end, count + 1)
            if len(self.counts) > 4096:
                self.counts.popitem(last=False)
            if count >= limit:
                raise Rejected(429, "RATE_LIMIT", "请稍后再试")


class SaveHandler(BaseHTTPRequestHandler):
    timeout = 8

    def log_message(self, *args):
        # BaseHTTPRequestHandler 默认会记录原始请求行，禁止写入带参数的地址。
        pass

    def reply(self, status, body):
        wire = encode(body)
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Length", str(len(wire)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(wire)

    def send_error(self, code, message=None, explain=None):
        self.close_connection = True
        self.reply(405 if code == 501 else code,
                   {"code": "BAD_REQUEST", "error": "请求不受支持"})

    def dispatch(self):
        if self.path != ENDPOINT:
            raise Rejected(404, "NOT_FOUND", "没有此接口")
        h = self.headers
        if (h.get_all("Origin", []) not in ([], [ORIGIN], ["https://www.3swordsmen.com"])
                or h.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"])):
            raise Rejected(403, "ORIGIN_DENIED", "不接受跨域请求")
        self.server.limits.check(("ip", h.get("X-Real-IP", self.client_address[0])), 240)
        lengths = h.get_all("Content-Length", [])
        if "Transfer-Encoding" in h or len(lengths) > 1:
            raise Rejected(400, "INVALID_LENGTH", "请求长度无效")
        if self.command == "PUT":
            if h.get_content_type() != "application/json":
                raise Rejected(415, "NOT_JSON", "请提交 JSON 存档")
            if not lengths or not re.fullmatch(r"[0-9]{1,12}", lengths[0]):
                raise Rejected(411, "LENGTH_REQUIRED", "缺少有效的请求长度")
            size = int(lengths[0])
            if size > MAX_BODY:
                raise Rejected(413, "TOO_LARGE", "存档超过 4 MiB")
        if len(h.get_all("Authorization", [])) != 1:
            raise unauthorized()
        user = cup_user(h["Authorization"])
        if self.command == "GET":
            return {"user": user, **read_save(self.server.database, user["id"])}
        self.server.limits.check(("writer", user["id"]), 60)
        body = self.rfile.read(size)
        if len(body) != size:
            raise Rejected(400, "INCOMPLETE", "存档传输不完整")
        return write_save(self.server.database, user["id"], *decode_save(body))

    def do_GET(self):
        try:
            data = self.dispatch()
        except Rejected as exc:
            self.reply(exc.status, exc.body)
        except sqlite3.Error:
            logging.error("云存档数据库读写失败")
            self.reply(503, {"code": "STORAGE_UNAVAILABLE", "error": "存档服务繁忙"})
        else:
            self.reply(200, data)

    do_PUT = do_GET


class SaveServer(ThreadingHTTPServer):
    request_queue_size = 32

    def __init__(self, database=DATABASE, port=8147):
        self.database = database
        initialize(database)
        self.limits = Limits()
        self.slots = threading.BoundedSemaphore(8)
        super().__init__(("127.0.0.1", port), SaveHandler)

    def process_request(self, request, client_address):
        # 满载时让 TCP 队列承担背压，避免每个连接都创建线程。
        self.slots.acquire()
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        logging.warning("云存档请求中断")


if __name__ == "__main__":
    os.umask(0o077)
    with SaveServer() as server:
        server.serve_forever()
