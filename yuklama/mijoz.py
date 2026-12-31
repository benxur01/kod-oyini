"""Brauzerdagi mijozning aynan o'zi, faqat ekransiz: frontend/src/game (client, model, clock), src/student/answers.ts
va src/api/http.ts dan ko'chirilgan. U yerda qayta ulanish yoki qayta yuborish o'zgarsa, bu fayl ham o'zgaradi."""
import asyncio
import json
import random
import time

import aiohttp

from muhit import ORIGIN, PORT

BASE = f"http://127.0.0.1:{PORT}"
WS = f"ws://127.0.0.1:{PORT}/ws"


class ApiError(Exception):
    def __init__(self, status, code, retry_after=0):
        super().__init__(f"{status} {code}")
        self.status, self.code, self.retry_after = status, code, retry_after


class NetworkError(Exception):
    """own: aloqani mijozning o'z interneti uzdi, server emas."""

    def __init__(self, text, own=False):
        super().__init__(text)
        self.own = own


def is_transient(error):
    return isinstance(error, NetworkError) or error.status >= 500 or error.status == 429


class Stats:
    def __init__(self):
        self.rest = []      # (nom, ms, natija, vaqt)
        self.gaps = 0
        self.lag = []       # yuklama dasturining o'z kechikishi, ms


class Device:
    """Bitta telefon yoki kompyuter: soati, interneti va brauzer xotirasi (localStorage)."""

    def __init__(self, stats, skew=0.0):
        self.stats, self.skew = stats, skew
        self.storage = {}
        self.network = True     # internet bor
        self.on_line = True     # navigator.onLine: tarmoqdan uzilganini brauzer biladi
        self.restored_at = 0.0
        self._requests = set()
        self._cut = set()
        self._sockets = set()
        self._http = None

    def local(self):
        return time.time() + self.skew

    def _session(self):
        if self._http is None or self._http.closed:
            self._http = aiohttp.ClientSession(
                connector=aiohttp.TCPConnector(limit=6, keepalive_timeout=30), headers={"Origin": ORIGIN})
        return self._http

    async def request(self, name, method, path, body=None, headers=None, timeout=10, accept="application/json"):
        if not self.network:
            raise NetworkError("internet yo'q", own=True)
        task = asyncio.ensure_future(self._send(name, method, path, body, headers or {}, timeout, accept))
        self._requests.add(task)
        try:
            return await task
        except asyncio.CancelledError:
            if task in self._cut:
                raise NetworkError("internet uzildi", own=True) from None
            task.cancel()
            raise
        finally:
            self._requests.discard(task)
            self._cut.discard(task)

    async def _send(self, name, method, path, body, headers, timeout, accept):
        started = time.perf_counter()
        outcome = "?"
        try:
            async with self._session().request(method, BASE + path, json=body, headers={"Accept": accept, **headers},
                                               timeout=aiohttp.ClientTimeout(total=timeout)) as response:
                raw = await response.read()
                outcome = response.status
                if response.status < 400:
                    return (json.loads(raw) if raw else None) if accept == "application/json" else raw
                try:
                    outcome = f"{response.status} {json.loads(raw).get('code')}"
                except ValueError:
                    pass
                raise ApiError(response.status, outcome.split()[-1], int(response.headers.get("Retry-After") or 0))
        except (aiohttp.ClientError, OSError, TimeoutError) as e:
            outcome = "vaqt tugadi" if isinstance(e, TimeoutError) else "ulanmadi"
            raise NetworkError(outcome) from e
        except asyncio.CancelledError:
            outcome = None
            raise
        finally:
            if outcome is not None:
                self.stats.rest.append((name, (time.perf_counter() - started) * 1000, str(outcome), time.time()))

    async def socket(self):
        if not self.network:
            raise NetworkError("internet yo'q", own=True)
        try:
            ws = await self._session().ws_connect(WS, protocols=("v12.stomp",), compress=15, autoping=True,
                                                  timeout=aiohttp.ClientWSTimeout(ws_close=0.2))
        except (aiohttp.ClientError, OSError, TimeoutError) as e:
            raise NetworkError("ws ulanmadi") from e
        self._sockets.add(ws)
        if not self.network:
            self.drop(ws)
            raise NetworkError("internet uzildi", own=True)
        return ws

    def drop(self, ws):
        """TCP ni xayrlashmasdan uzadi."""
        self._sockets.discard(ws)
        connection = ws._response.connection
        if connection and connection.transport:
            connection.transport.abort()

    def down(self, wifi):
        """wifi: brauzer tarmoqdan uzilganini biladi, server esa bilmaydi (TCP jim qoladi)."""
        self.network = False
        if wifi:
            self.on_line = False
            for ws in list(self._sockets):
                self._sockets.discard(ws)
                if ws._response.connection and ws._response.connection.transport:
                    ws._response.connection.transport.pause_reading()
                asyncio.get_running_loop().call_later(random.uniform(8, 40), self.drop, ws)
        else:
            for ws in list(self._sockets):
                self.drop(ws)
        for task in list(self._requests):
            self._cut.add(task)
            task.cancel()

    def up(self):
        self.network = self.on_line = True
        self.restored_at = time.time()

    async def close(self):
        for ws in list(self._sockets):
            self.drop(ws)
        if self._http:
            await self._http.close()


def parse(text):
    """ISO vaqt -> soniya."""
    from datetime import datetime
    return None if text is None else datetime.fromisoformat(text).timestamp()


class Clock:
    """clock.ts"""

    def __init__(self, local):
        self._local, self._offset = local, None

    def now(self):
        return self._local() + (self._offset or 0)

    def sample(self, server_time, sent, received):
        server = parse(server_time)
        low, high = server - received, server - sent
        self._offset = (low + high) / 2 if self._offset is None else min(high, max(low, self._offset))

    def sample_event(self, server_time, received):
        low = parse(server_time) - received
        if self._offset is None or low > self._offset:
            self._offset = low


def from_response(r):
    final = r["status"] in ("PODIUM", "FINISHED")
    task = r["task"] if r["task"] and "id" in r["task"] else None
    state = {"status": r["status"], "index": r["index"], "total": r["total"], "locked": r["locked"], "seq": r["seq"], "phaseSeq": r["seq"],
             "startsAt": parse(r["startsAt"]), "endsAt": parse(r["endsAt"]), "task": task, "me": None, "host": None}
    if r["me"]:
        me = r["me"]
        state["me"] = {"playerId": me["playerId"], "score": me["score"], "streak": me["streak"],
                       "submitted": me["submitted"], "round": None if final else me["result"],
                       "podium": me["result"] if final else None}
    if r["host"]:
        host = r["host"]
        state["host"] = {"players": host["players"], "submitted": host["submitted"], "graded": host["gradedCount"],
                         "reveal": host["reveal"], "scoreboard": None if final else host["scoreboard"],
                         "podium": host["scoreboard"] if final else None, "joinCode": host["joinCode"]}
    return state


class Model:
    """model.ts: hodisalar va GET /state bitta holatga keltiriladi."""

    def __init__(self):
        self.state, self.gap, self.buffer, self.kicked = None, False, None, False

    def fetch(self):
        self.buffer = []

    def fetch_failed(self):
        self.buffer = None

    def snapshot(self, response):
        fresh, buffered = from_response(response), self.buffer or []
        self.buffer = None
        if self.state and not self.gap and fresh["seq"] < self.state["seq"]:
            return
        self.state, self.gap = fresh, False
        for channel, event in buffered:
            self._on_event(channel, event)

    def submitted(self, task_id):
        if self.state and self.state["me"] and self.state["task"] and self.state["task"]["id"] == task_id:
            self.state["me"]["submitted"] = True

    def event(self, channel, event):
        self._on_event(channel, event)
        if self.buffer is not None:
            self.buffer.append((channel, event))

    def _on_event(self, channel, event):
        if channel == "result" and event["type"] == "KICKED":
            self.kicked = True
            return
        state = self.state
        if not state or self.gap:
            self.gap = True
            return
        if channel == "game":
            if event["seq"] <= state["seq"]:
                return
            if event["seq"] > state["seq"] + 1:
                self.gap = True
                return
            state["seq"] = event["seq"]
            self._game(state, event["type"], event["data"])
        elif event["seq"] > state["seq"]:
            self.gap = True
        elif event["seq"] >= state["phaseSeq"]:
            (self._host if channel == "host" else self._result)(state, event["type"], event["data"])

    @staticmethod
    def _game(state, kind, data):
        me, host = state["me"], state["host"]
        if kind == "LOBBY":
            state["locked"] = data["locked"]
            return
        state["status"], state["phaseSeq"] = kind, state["seq"]
        if kind == "COUNTDOWN":
            state.update(index=data["index"], total=data["total"], task=None, startsAt=parse(data["startsAt"]), endsAt=None)
            if me:
                me.update(submitted=False, round=None, podium=None)
            if host:
                host.update(submitted=0, graded=0, reveal=None, scoreboard=None, podium=None)
        elif kind == "QUESTION":
            state.update(index=data["index"], total=data["total"], task=data["task"], startsAt=parse(data["startsAt"]),
                         endsAt=parse(data["endsAt"]))
        elif kind == "REVEAL":
            state.update(startsAt=None, endsAt=None)
        elif kind == "SCOREBOARD":
            state["task"] = None
            if host:
                host.update(reveal=None, scoreboard=data)
        elif kind in ("PODIUM", "FINISHED"):
            state.update(task=None, startsAt=None, endsAt=None)
            if me:
                me["round"] = None
            if host and kind == "PODIUM":
                host.update(reveal=None, scoreboard=None, podium=data)

    @staticmethod
    def _host(state, kind, data):
        host = state["host"]
        if not host:
            return
        if kind == "LOBBY":
            host["players"] = data["players"]
        elif kind == "ANSWER_COUNT":
            host["submitted"] = data["submitted"]
        elif kind == "GRADING":
            host.update(graded=data["graded"], submitted=data["submitted"])
        elif kind == "REVEAL":
            host["reveal"] = data

    @staticmethod
    def _result(state, kind, data):
        me = state["me"]
        if me and kind == "REVEAL":
            me.update(score=data["score"], streak=data["streak"], round=data)
        elif me and kind == "PODIUM":
            me.update(score=data["score"], podium=data)


TICK, RETRY, OVERDUE, GRACE = 0.5, 2.0, 1.5, 2.0
SETTLE = (2.0, 8.0)
RECONNECT, MAX_RECONNECT, CONNECT_TIMEOUT, HEARTBEAT = 0.5, 5.0, 8.0, 10.0
DESTINATIONS = {"game": "/topic/game/{}", "host": "/topic/game/{}/host", "result": "/user/queue/result"}


class GameClient:
    """client.ts: STOMP hodisalari + GET /state."""

    def __init__(self, device, game_id, channels, headers, recheck, observer):
        self.device, self.game_id, self.channels = device, game_id, channels
        self.headers, self.recheck, self.observer = headers, recheck, observer
        self.clock = Clock(device.local)
        self.model = Model()
        self.connected = False
        self.connected_at = None
        self.gone = False
        self._loading = None
        self._again = False
        self._last_load = 0.0
        self._last_failed = False
        self._settle_at = []
        self._tasks = set()
        self._stomp = None
        self._closed = False

    @property
    def state(self):
        return self.model.state

    @property
    def finished(self):
        return self.gone or self.model.kicked or (self.state is not None and self.state["status"] == "FINISHED")

    @property
    def online(self):
        return self.device.on_line and (self.connected or not self._last_failed)

    def start(self):
        self._connect()
        self.refresh()
        self._spawn(self._ticker())

    def stop(self):
        self._closed = True
        self._disconnect()
        for task in list(self._tasks):
            task.cancel()

    def _spawn(self, coroutine):
        task = asyncio.ensure_future(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._done)
        return task

    def _done(self, task):
        self._tasks.discard(task)
        if not task.cancelled() and task.exception():
            self.observer.crashed(task.exception())

    def refresh(self):
        if self._loading and not self._loading.done():
            self._again = True
        elif not self._closed:
            self._loading = self._spawn(self._load())
        return self._loading

    def mark_submitted(self, task_id):
        self.model.submitted(task_id)

    async def _load(self):
        while True:
            self._again = False
            self.model.fetch()
            sent = self.device.local()
            self._last_load = time.monotonic()
            try:
                response = await self.device.request("GET state", "GET", f"/api/games/{self.game_id}/state",
                                                     headers=await self.headers())
                self.clock.sample(response["serverTime"], sent, self.device.local())
                self._last_failed = False
                self.model.snapshot(response)
                self.observer.changed("state", response["serverTime"])
            except (ApiError, NetworkError) as error:
                self._last_failed = True
                self.gone = not is_transient(error)
                self.model.fetch_failed()
            if not self._again or self._last_failed:
                break
        if self.finished:
            self._disconnect()

    async def _ticker(self):
        await asyncio.sleep(random.uniform(0, TICK))
        while True:
            await asyncio.sleep(TICK)
            if self.finished or not self.device.on_line or (self._loading and not self._loading.done()):
                continue
            now = time.monotonic()
            if (not self._settle_at or now < self._settle_at[0]) and now - self._last_load < self._wait():
                continue
            self._settle_at = [at for at in self._settle_at if at > now]
            self.refresh()

    def _wait(self):
        state, gap = self.state, self.model.gap
        if gap and not self._last_failed:
            return 0
        if not state or gap or self._last_failed or not self.connected:
            return RETRY
        now = self.clock.now()
        overdue = (state["status"] == "COUNTDOWN" and state["startsAt"] and now > state["startsAt"] + OVERDUE) or (
            state["status"] == "QUESTION" and state["endsAt"] and now > state["endsAt"] + GRACE + OVERDUE)
        return RETRY if overdue else self.recheck

    def network_back(self):
        """window 'online' hodisasi."""
        if not self.finished:
            self._disconnect()
            self._connect()
            self.refresh()

    def _connect(self):
        self._stomp = self._spawn(self._stomp_loop())

    def _disconnect(self):
        self.connected = False
        if self._stomp:
            self._stomp.cancel()
            self._stomp = None

    async def _stomp_loop(self):
        self._delay = RECONNECT
        while True:
            ws = None
            try:
                ws = await asyncio.wait_for(self.device.socket(), CONNECT_TIMEOUT)
                await self._stomp_session(ws)
            except (NetworkError, TimeoutError, ConnectionError, aiohttp.ClientError):
                pass
            finally:
                if ws is not None and ws in self.device._sockets:
                    self.device.drop(ws)
            if self.connected:
                self.connected = False
                self.observer.disconnected()
                if not self.finished:
                    self.refresh()
            wait, self._delay = self._delay, min(self._delay * 2, MAX_RECONNECT)
            await asyncio.sleep(wait)

    async def _stomp_session(self, ws):
        headers = {"accept-version": "1.2", "host": "localhost", "heart-beat": "10000,10000", **await self.headers()}
        await ws.send_str(_frame("CONNECT", headers))
        first = await asyncio.wait_for(ws.receive(), CONNECT_TIMEOUT)
        if first.type != aiohttp.WSMsgType.TEXT or not first.data.startswith("CONNECTED"):
            self.refresh()
            raise NetworkError("STOMP rad etdi")
        self._delay = RECONNECT
        for channel in self.channels:
            await ws.send_str(_frame("SUBSCRIBE", {"id": channel, "destination": DESTINATIONS[channel].format(self.game_id)}))
        self.connected = True
        self.connected_at = time.time()
        self.refresh()
        self._settle_at = [time.monotonic() + delay for delay in SETTLE]
        pinger = asyncio.ensure_future(self._ping(ws))
        try:
            while True:
                message = await ws.receive(timeout=random.uniform(2, 3) * HEARTBEAT)
                if message.type != aiohttp.WSMsgType.TEXT:
                    return
                if message.data.startswith("MESSAGE"):
                    head, body = message.data.split("\n\n", 1)
                    channel = head.split("\nsubscription:", 1)[1].split("\n", 1)[0]
                    self._receive(channel, json.loads(body.rstrip("\0\n")))
        finally:
            pinger.cancel()

    async def _ping(self, ws):
        while True:
            await asyncio.sleep(HEARTBEAT)
            if self.device.network:
                try:
                    await ws.send_str("\n")
                except (ConnectionError, aiohttp.ClientError):
                    return

    def _receive(self, channel, event):
        if not self.device.network:
            return
        self.clock.sample_event(event["serverTime"], self.device.local())
        before = self.model.gap
        self.model.event(channel, event)
        self.observer.changed("event", event["serverTime"], channel, event)
        if self.finished:
            if self.model.kicked:
                self._disconnect()
            else:
                self.refresh()
        elif self.model.gap:
            if not before and self.state:
                self.device.stats.gaps += 1
            self.refresh()


def _frame(command, headers):
    return command + "\n" + "".join(f"{k}:{v}\n" for k, v in headers.items()) + "\n\0"


def answer_body(code):
    """answers.ts, bodyOf. Test savolida kod o'rnida "javob:2" turadi (javoblar.py)."""
    if code is None:
        return {"skip": True}
    return {"answer": int(code[6:])} if code.startswith("javob:") else {"code": code}


class AnswerBox:
    """answers.ts: javob avval saqlanadi, keyin yetguncha har soniyada qayta yuboriladi."""

    def __init__(self, device, game_id, headers, on_settled):
        self.device, self.game_id, self.headers, self.on_settled = device, game_id, headers, on_settled
        self.answer = device.storage.get("javob")
        self._sending = False
        self._timer = None
        self._closed = False
        self._tasks = set()

    def submit(self, task_id, index, code, auto):
        if self.answer and self.answer["taskId"] == task_id:
            return
        self._set({"taskId": task_id, "index": index, "code": code, "auto": auto, "status": "pending",
                   "pressed": time.time(), "attempts": []})
        self.flush()

    def forget_others(self, task_id):
        if self.answer and self.answer["taskId"] != task_id and self.answer["status"] == "pending":
            self.answer["status"] = "rejected"

    def flush(self):
        if self._timer:
            self._timer.cancel()
            self._timer = None
        if self._closed or self._sending or not self.answer or self.answer["status"] != "pending":
            return
        self._sending = True
        task = asyncio.ensure_future(self._send(self.answer))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _send(self, answer):
        body = {"gameTaskId": answer["taskId"], **answer_body(answer["code"])}
        started, status, result, own = time.time(), "pending", "dastur xatosi", False
        try:
            await self.device.request("POST submissions", "POST", f"/api/games/{self.game_id}/submissions", body,
                                      await self.headers(), timeout=4)
            status, result = "delivered", "202"
        except (ApiError, NetworkError) as error:
            status, result = "pending" if is_transient(error) else "rejected", str(error)
            own = isinstance(error, NetworkError) and error.own
        except asyncio.CancelledError:      # sahifa yopildi
            result, own = "sahifa yopildi", True
            raise
        finally:
            # own: so'rov serverga yetmagan yoki javobi yo'lda qolgan, bunga o'quvchining interneti sabab
            answer["attempts"].append((started, time.time(), result, own))
        self._sending = False
        if self._closed:
            return
        if answer["status"] != "pending":
            return self.flush()     # shu orada keyingi savol ochildi
        if status == "pending":
            self._timer = asyncio.get_running_loop().call_later(1, self.flush)
            return
        answer["status"] = status
        self.on_settled(answer)

    def stop(self):
        self._closed = True
        if self._timer:
            self._timer.cancel()
        for task in self._tasks:
            task.cancel()

    def _set(self, answer):
        self.answer = self.device.storage["javob"] = answer
        self.device.storage.setdefault("hamma", []).append(answer)
