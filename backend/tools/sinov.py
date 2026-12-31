#!/usr/bin/env python3
"""Ishlab turgan serverda bitta to'liq o'yin: 1 o'qituvchi, 3 o'quvchi, 2 kod savoli, 1 test va 1 to'g'ri/noto'g'ri.

Har yangi versiyadan oldin ishga tushiriladi. Odatda dev profilidagi soxta tekshiruvchiga tayanadi (APP_JUDGE=fake).
--real-judge: haqiqiy tekshiruvchi (APP_JUDGE=redis va ishlab turgan judge/) bilan. Yechimlar kutubxonadagidan
boshqacha yozilgan, shuning uchun matn solishtirish bilan o'tib bo'lmaydi.
Bazada sinov o'qituvchisi va o'yini qoladi, shuning uchun haqiqiy bazada ishlatmang.

  python3 backend/tools/sinov.py
  python3 backend/tools/sinov.py --restart "docker compose restart backend"
  python3 backend/tools/sinov.py --real-judge
  python3 backend/tools/sinov.py --real-judge --url https://sinov.example.uz     HTTPS proksi orqali (docs/server.md)
"""
import argparse
import base64
import json
import os
import shlex
import socket
import ssl
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

args = argparse.ArgumentParser()
args.add_argument("--host", default="127.0.0.1")
args.add_argument("--port", type=int, default=8080)
args.add_argument("--url", help="saytning to'liq manzili, --host va --port o'rniga")
args.add_argument("--restart", help="1-savol o'rtasida bajariladigan qayta ishga tushirish buyrug'i")
args.add_argument("--real-judge", action="store_true", help="haqiqiy tekshiruvchi bilan")
args = args.parse_args()
BASE = (args.url or f"http://{args.host}:{args.port}").rstrip("/")
SITE = urllib.parse.urlsplit(BASE)


def call(method, path, body=None, headers=None, expect=200, accept="application/json"):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(BASE + path, data=data, method=method, headers={
        "Content-Type": "application/json", "Accept": accept, **(headers or {})})
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            status, raw = response.status, response.read()
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read()
    assert status == expect, f"{method} {path}: {status}, kutilgan {expect}: {raw[:300]!r}"
    if accept != "application/json":
        return raw
    return json.loads(raw) if raw else None


class Stomp:
    """Kichik WebSocket + STOMP mijozi, qo'shimcha kutubxonasiz."""

    def __init__(self, headers, destinations):
        self.events = []
        self.sock = socket.create_connection((SITE.hostname, SITE.port or (443 if SITE.scheme == "https" else 80)), 10)
        if SITE.scheme == "https":
            self.sock = ssl.create_default_context().wrap_socket(self.sock, server_hostname=SITE.hostname)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET /ws HTTP/1.1\r\nHost: {SITE.netloc}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n"
                           "Sec-WebSocket-Protocol: v12.stomp\r\n\r\n").encode())
        self.buffer = b""
        while b"\r\n\r\n" not in self.buffer:
            self.buffer += self._recv()
        head, self.buffer = self.buffer.split(b"\r\n\r\n", 1)
        assert b" 101 " in head.split(b"\r\n")[0], head[:200]
        self._frame("CONNECT", {"accept-version": "1.2", "host": SITE.hostname, "heart-beat": "0,0", **headers})
        assert self._read().startswith("CONNECTED")
        for i, destination in enumerate(destinations):
            self._frame("SUBSCRIBE", {"id": str(i), "destination": destination})
        self.sock.settimeout(None)
        threading.Thread(target=self._listen, daemon=True).start()
        time.sleep(0.5)

    def _recv(self):
        data = self.sock.recv(65536)
        if not data:
            raise ConnectionError("ulanish yopildi")
        return data

    def _frame(self, command, headers):
        payload = (command + "\n" + "".join(f"{k}:{v}\n" for k, v in headers.items()) + "\n\0").encode()
        size = len(payload)
        head = b"\x81" + (bytes([0x80 | size]) if size < 126 else b"\xfe" + size.to_bytes(2, "big"))
        mask = os.urandom(4)
        self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def _take(self, n):
        while len(self.buffer) < n:
            self.buffer += self._recv()
        out, self.buffer = self.buffer[:n], self.buffer[n:]
        return out

    def _read(self):
        text = b""
        while True:
            first, second = self._take(2)
            size = second & 0x7F
            if size == 126:
                size = int.from_bytes(self._take(2), "big")
            elif size == 127:
                size = int.from_bytes(self._take(8), "big")
            data = self._take(size)
            if first & 0x0F == 8:
                raise ConnectionError("ulanish yopildi")
            if first & 0x0F in (9, 10):
                continue
            text += data
            if first & 0x80:
                return text.decode()

    def _listen(self):
        try:
            while True:
                frame = self._read()
                if frame.startswith("MESSAGE"):
                    self.events.append(json.loads(frame.split("\n\n", 1)[1].rstrip("\0\n")))
        except (OSError, ConnectionError):
            pass

    def wait(self, kind, seconds=15, **match):
        end = time.time() + seconds
        while time.time() < end:
            for event in list(self.events):
                if event["type"] == kind and all(event["data"].get(k) == v for k, v in match.items()):
                    return event["data"]
            time.sleep(0.05)
        raise AssertionError(f"{kind} {match} kelmadi. Kelganlari: {[e['type'] for e in self.events]}")


def ok(text):
    print("  o'tdi:", text, flush=True)


def wait_until_up():
    end = time.time() + 120
    while time.time() < end:
        try:
            if args.url:  # /actuator tashqaridan yopiq, kirmagan odamga esa 401 qaytadi
                call("GET", "/api/auth/me", expect=401)
                return
            if call("GET", "/actuator/health")["status"] == "UP":
                return
        except (OSError, AssertionError):
            pass
        time.sleep(1)
    raise AssertionError("server ko'tarilmadi")


wait_until_up()
session = call("POST", "/api/auth/register", {"email": f"sinov-{uuid.uuid4().hex[:12]}@maktab.example",
                                              "password": uuid.uuid4().hex, "name": "Sinov"}, expect=201)
teacher = {"Authorization": "Bearer " + session["accessToken"]}
library = call("GET", "/api/library/tasks", headers=teacher)
library = library["items"] if isinstance(library, dict) else library
assert len(library) == 50, len(library)
quiz = call("POST", "/api/quizzes", {"title": "Sinov o'yini"}, teacher, 201)["id"]
tasks = call("POST", f"/api/quizzes/{quiz}/tasks/import",
             {"libraryIds": ["49-1"] if args.real_judge else ["49-1", "51-3"]}, teacher, 201)
ok("ro'yxatdan o'tish, 50 topshiriq kutubxonasi, import")

if args.real_judge:
    double = {"title": "Ikki baravar", "statement": "double(n) sonni ikkiga ko'paytirsin", "starterCode": "",
              "sampleCheck": "print(double(4))", "sampleOutput": "8", "solution": "def double(n):\n    return n * 2",
              "hiddenTests": [{"check": "print(double(-3))", "output": "-6"}, {"check": "print(double(0))", "output": "0"},
                              {"check": "print(double(2.5))", "output": "5.0"}], "timeLimitSeconds": 120}
    call("POST", f"/api/quizzes/{quiz}/tasks", double, teacher, 201)
    first_solutions = ("Car = type('Car', (), dict(brand='BMW'))", "class Car:\n    brand = 'B' + 'MW'")
    second_solutions = ("double = lambda n: n + n", "def double(n):\n    return sum([n, n])")
    # Namunaning javobini yozib qo'ygan: 4 testdan faqat bittasi o'tadi
    jasur_second, jasur_result = {"code": "def double(n):\n    return 8"}, "partial"
else:
    first_solutions = (tasks[0]["solution"],) * 2
    second_solutions = (tasks[1]["solution"],) * 2
    jasur_second, jasur_result = {"skip": True}, "skipped"

saved = call("GET", f"/api/quizzes/{quiz}", headers=teacher)["tasks"][-1]
check = call("POST", f"/api/quizzes/{quiz}/tasks/{saved['id']}/check", headers=teacher)
assert (check["status"], check["passed"]) == ("GRADED", check["total"]), check
if args.real_judge:
    broken = {**saved, "solution": "def double(n):\n    return m"}
    call("PUT", f"/api/quizzes/{quiz}/tasks/{saved['id']}", broken, teacher)
    check = call("POST", f"/api/quizzes/{quiz}/tasks/{saved['id']}/check", headers=teacher)
    assert [t["actual"] for t in check["tests"]] == ["NameError: name 'm' is not defined"] * 4, check
    call("PUT", f"/api/quizzes/{quiz}/tasks/{saved['id']}", {**saved, "version": check["taskVersion"]}, teacher)
ok(f"yechim tekshirildi: {check['total']} ta test")

# Test savollari: ularni backendning o'zi baholaydi, tekshiruvchiga bormaydi
call("POST", f"/api/quizzes/{quiz}/tasks", {
    "type": "QUIZ", "points": "DOUBLE", "statement": "print(type([])) nima chiqaradi?", "codeBlock": "x = []\nprint(type(x))",
    "answers": [{"text": t, "correct": t == "list"} for t in ("tuple", "list", "dict", "set")], "timeLimitSeconds": 60}, teacher, 201)
call("POST", f"/api/quizzes/{quiz}/tasks", {
    "type": "TRUE_FALSE", "statement": "Ro'yxatni o'zgartirsa bo'ladi", "timeLimitSeconds": 60,
    "answers": [{"text": "To'g'ri", "correct": True}, {"text": "Noto'g'ri", "correct": False}]}, teacher, 201)
call("POST", f"/api/quizzes/{quiz}/tasks", {"type": "QUIZ", "statement": "Belgisiz", "timeLimitSeconds": 20,
     "answers": [{"text": "a", "correct": False}, {"text": "b", "correct": False}]}, teacher, 400)

game = call("POST", "/api/games", {"quizId": quiz}, teacher, 201)
gid = game["id"]
call("GET", f"/api/games/pin/{game['pin']}", expect=204)
assert [g["id"] for g in call("GET", "/api/games?state=open", headers=teacher)["items"]] == [gid]
players = {}
for name in ("Madina", "Jasur", "Sevara"):
    joined = call("POST", "/api/games/join", {"pin": game["pin"], "nickname": name}, expect=201)
    players[name] = {"X-Player-Token": joined["token"]}
call("POST", "/api/games/join", {"pin": game["pin"], "nickname": "madina"}, expect=409)
ok("PIN bilan 3 o'quvchi kirdi, band ism rad etildi")


def connect():
    host = Stomp(teacher, [f"/topic/game/{gid}", f"/topic/game/{gid}/host"])
    sevara = Stomp(players["Sevara"], [f"/topic/game/{gid}", "/user/queue/result"])
    return host, sevara


def command(action, status, index, expect=204):
    call("POST", f"/api/games/{gid}/{action}", {"expectedStatus": status, "expectedIndex": index}, teacher, expect)


def answer(name, task_id, **body):
    call("POST", f"/api/games/{gid}/submissions", {"gameTaskId": task_id, **body}, players[name], 202)


host, sevara = connect()
command("start", "LOBBY", -1)
sevara.wait("COUNTDOWN", index=0)
question = sevara.wait("QUESTION", index=0)
assert "solution" not in question["task"] and "hiddenTests" not in question["task"]
first = question["task"]["id"]
answer("Madina", first, code=first_solutions[0])
answer("Jasur", first, code="xato")
host.wait("ANSWER_COUNT", submitted=2)
ok("jonli aloqa: sanoq, savol, javoblar soni; yechim o'quvchiga bormadi")

if args.restart:
    subprocess.run(shlex.split(args.restart), check=True, capture_output=True)
    wait_until_up()
    state = call("GET", f"/api/games/{gid}/state", headers=players["Sevara"])
    assert (state["status"], state["index"]) == ("QUESTION", 0), state
    assert call("GET", f"/api/games/{gid}/state", headers=players["Madina"])["me"]["submitted"]
    host, sevara = connect()
    ok("server savol o'rtasida qayta yondi, o'yin va javoblar joyida")

answer("Sevara", first, code=first_solutions[1])
result = sevara.wait("REVEAL", correct=2) and sevara.wait("REVEAL", status="CORRECT")
assert 500 <= result["points"] <= 1000, result
assert "solution" in host.wait("REVEAL", correct=2) or any(
    "solution" in e["data"] for e in host.events if e["type"] == "REVEAL")
ok(f"baholandi: 2 to'g'ri, Sevara {result['points']} ball")

command("next", "REVEAL", 0)
sevara.wait("SCOREBOARD")
command("next", "REVEAL", 0, expect=409)
command("next", "SCOREBOARD", 0)
second = sevara.wait("QUESTION", index=1)["task"]["id"]
answer("Madina", second, code=second_solutions[0])
answer("Jasur", second, **jasur_second)
command("stop", "QUESTION", 1)
answer("Sevara", second, code=second_solutions[1])
sevara.wait("REVEAL", index=1, correct=2, **{jasur_result: 1})
sevara.wait("REVEAL", status="CORRECT", streakBonus=100)  # shaxsiy natija umumiy xabardan keyin keladi
ok("ikki marta bosish savolni sakratmadi, kechikkan javob 2 soniyada olindi, seriya +100")

for index, right, wrong in ((2, 1, 3), (3, 0, 1)):
    command("next", "REVEAL", index - 1)
    command("next", "SCOREBOARD", index - 1)
    intro = sevara.wait("COUNTDOWN", index=index)["task"]
    assert intro["introSeconds"] == 5 and "answers" not in intro, intro
    question = sevara.wait("QUESTION", index=index)["task"]
    assert "correct" not in json.dumps(question) and all(isinstance(a, str) for a in question["answers"]), question
    answer("Madina", question["id"], answer=right)
    answer("Jasur", question["id"], answer=wrong)
    answer("Jasur", question["id"], answer=right)      # ikkinchisi hisobga olinmaydi
    state = call("GET", f"/api/games/{gid}/state", headers=players["Jasur"])["me"]
    assert state["submitted"] and state["result"] is None, state
    answer("Sevara", question["id"], answer=right)
    sevara.wait("REVEAL", seconds=3, index=index, correct=2, wrong=1)       # tekshiruvchi kutilmaydi
    counts = [a["count"] for a in call("GET", f"/api/games/{gid}/state", headers=teacher)["host"]["reveal"]["answers"]]
    assert counts[right] == 2 and counts[wrong] == 1 and sum(counts) == 3, counts
result = call("GET", f"/api/games/{gid}/state", headers=players["Jasur"])["me"]["result"]
assert (result["status"], result["answer"], result["correctAnswers"]) == ("WRONG", 1, [{"index": 0, "text": "To'g'ri"}]), result
ok("test va to'g'ri/noto'g'ri: matn javoblardan oldin, to'g'ri javob faqat natijadan keyin, birinchi javob qoldi")

command("next", "REVEAL", 3)
command("next", "SCOREBOARD", 3)
podium = sevara.wait("PODIUM")
command("end", "PODIUM", 3)
sevara.wait("FINISHED")
report = call("GET", f"/api/games/{gid}/report", headers=teacher)
csv = call("GET", f"/api/games/{gid}/report", headers=teacher, accept="text/csv")
scores = {p["nickname"]: p for p in report["players"]}
assert scores["Jasur"]["wrong"] == 3 and scores["Jasur"]["score"] == (75 if args.real_judge else 0), scores["Jasur"]
assert call("GET", f"/api/games/{gid}/report?view=tasks", headers=teacher, accept="text/csv").count(b"\r\n") == 5
assert [g["id"] for g in call("GET", "/api/games?state=finished", headers=teacher)["items"]] == [gid]
assert len(report["players"]) == 3 and csv.startswith(b"\xef\xbb\xbf") and b"Madina" in csv
call("GET", f"/api/games/{gid}/report", headers=players["Sevara"], expect=401)
ok("shohsupa, hisobot va CSV: " + ", ".join(f"{p['nickname']} {p['score']}" for p in report["players"]))
print("HAMMASI O'TDI")
