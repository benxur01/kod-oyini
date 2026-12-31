"""Bitta xona: o'qituvchi va o'quvchilar to'liq o'yin o'ynaydi. Hech narsani o'zi baholamaydi, faqat nima bo'lganini
yozib qaytaradi. Tekshiruv: hisob.py."""
import asyncio
import hashlib
import random
import time

import javoblar
from mijoz import AnswerBox, ApiError, answer_body, Device, GameClient, NetworkError, is_transient, parse

STUDENT_RECHECK, TEACHER_RECHECK = 20.0, 10.0
NAMES = ("Madina Jasur Sevara Otabek Dilnoza Aziz Kamola Bekzod Nigora Sardor Zuhra Temur Malika Ulug'bek Shahnoza "
         "Doston Lola Sanjar Feruza Islom Gulnora Rustam Yulduz Farrux Nodira Akmal Barno Jahongir Ziyoda Anvar").split()


def digest(code):
    return hashlib.md5(code.encode()).hexdigest()


class Observer:
    """Ekranda nima va qachon ko'ringani."""

    def __init__(self, on_phase=None):
        self.client = None
        self.on_phase = on_phase
        self.phase = None
        self.screens = []       # holat, savol, ko'ringan vaqt, qayerdan, ulangan vaqt (uzilgan bo'lsa None), server vaqti
        self.rounds, self.podiums, self.boards, self.reveals = [], [], [], []
        self.connections, self.disconnections = [], []
        self.errors = []
        self._seen = {}

    def changed(self, via, server_time, channel=None, event=None):
        client, state = self.client, self.client.state
        if client.connected and (not self.connections or self.connections[-1] != client.connected_at):
            self.connections.append(client.connected_at)
        if not state:
            return
        phase = (state["status"], state["index"])
        if phase != self.phase:
            self.phase = phase
            self.screens.append((*phase, time.time(), via, client.connected_at if client.connected else None, parse(server_time)))
            if self.on_phase:
                self.on_phase(state)
        at = parse(server_time)
        if state["me"]:
            self._keep("round", self.rounds, state["index"], via, at, state["me"]["round"])
            self._keep("podium", self.podiums, state["index"], via, at, state["me"]["podium"])
        if state["host"]:
            self._keep("reveal", self.reveals, state["index"], via, at, state["host"]["reveal"])
            self._keep("scoreboard", self.boards, state["index"], via, at, state["host"]["scoreboard"])
            self._keep("podium", self.podiums, state["index"], via, at, state["host"]["podium"])

    def _keep(self, name, target, index, via, at, value):
        if value is not None and self._seen.get(name) is not value:
            self._seen[name] = value
            target.append((index, via, at, value))

    def disconnected(self):
        self.disconnections.append((time.time(), self.client.device.network))

    def crashed(self, error):
        self.errors.append(repr(error))


class Plan:
    """O'quvchi savollarda nima qilishi, oldindan tanlanadi."""

    def __init__(self, rng, config):
        self.rng, self.burst = rng, config["zarba"]

    def answer(self, library_id, limit):
        rng = self.rng
        if library_id == javoblar.TEST:
            kind = rng.choices(["wrong", "correct", "none"], [30, 60, 0 if self.burst else 10])[0]
            code = None if kind == "none" else rng.choice([c for c, right in javoblar.CHOICES.items() if right == (kind == "correct")])
            at = 6 + rng.uniform(0, 0.3) if self.burst else limit - rng.uniform(0.05, 5) if rng.random() < 0.4 else rng.uniform(0.05, 0.8) * limit
            return {"kind": kind, "base": code, "at": at, "auto": False, "twice": rng.random() < 0.06, "again": rng.random() < 0.08}
        kinds = {"correct": 53, "partial": 14, "wrong": 14, "loop": 3, "skip": 6, "none": 10}
        if self.burst:
            kinds.update(skip=0, none=0)
        kind = rng.choices(list(kinds), kinds.values())[0]
        code = None
        if kind == "loop":
            code = rng.choice(javoblar.LOOPS)
        elif kind not in ("skip", "none"):
            code = rng.choice(javoblar.ANSWERS[library_id][kind])
        if self.burst:
            at = 6 + rng.uniform(0, 0.3)
        elif rng.random() < 0.4:
            at = limit - rng.uniform(0.05, 5)
        else:
            at = rng.uniform(0.2, 0.8) * limit
        auto = not self.burst and kind not in ("skip", "none") and rng.random() < 0.15
        return {"kind": kind, "base": code, "at": at, "auto": auto, "twice": rng.random() < 0.06, "again": rng.random() < 0.08}


class Student:
    def __init__(self, room, number, late):
        self.room, self.number, self.late = room, number, late
        self.rng = random.Random(f"{room.seed}:{number}")
        self.device = Device(room.stats, skew=self.rng.uniform(-120, 120) if self.rng.random() < 0.15 else 0)
        self.nickname = f"{NAMES[number % len(NAMES)]} {number + 1}"
        self.plan = Plan(self.rng, room.config)
        self.observer = Observer(self._on_phase)
        self.client = self.box = self.player = None
        self.join = {"tries": 0, "limited": 0, "started": None, "done": None}
        self.planned, self.returns, self.duplicates, self.drops = {}, [], [], []
        self._online = None
        self._next_check = 0.0
        self._waiting = None
        self.pending_results = 0

    async def headers(self):
        return {"X-Player-Token": self.player["token"]}

    async def enter(self):
        """JoinPage: PIN, keyin taxallus. 429 da Retry-After kutiladi."""
        self.join["started"] = time.time()
        pin, by_link = self.room.pin, self.rng.random() < 0.4
        # QR havolasida PIN bilan birga kirish kodi ham bor, u noto'g'ri PIN lar hisobiga bog'liq emas
        code = {"code": await self.room.join_code()} if by_link else {}
        if not by_link and self.rng.random() < 0.05:
            pin = str(self.rng.randrange(100_000, 1_000_000))
        while True:
            self.join["tries"] += 1
            try:
                if not by_link:
                    await self.device.request("GET pin", "GET", f"/api/games/pin/{pin}")
                    await asyncio.sleep(self.rng.uniform(1, 4))
                player = await self.device.request("POST join", "POST", "/api/games/join",
                                                   {"pin": pin, "nickname": self.nickname, **code})
                break
            except ApiError as e:
                if e.code == "RATE_LIMITED":
                    self.join["limited"] += 1
                    await asyncio.sleep((e.retry_after or 60) + self.rng.uniform(0.5, 3))
                elif e.code == "PIN_NOT_FOUND" and pin != self.room.pin:
                    pin = self.room.pin
                    await asyncio.sleep(self.rng.uniform(2, 4))
                elif e.code == "NICKNAME_TAKEN":
                    # Javobi yo'lda qolgan birinchi urinish: ism band chiqadi, odam boshqasini yozadi.
                    self.nickname = f"{self.nickname[:17]} {self.join['tries']}"
                    await asyncio.sleep(self.rng.uniform(1.5, 3))
                elif is_transient(e):
                    await asyncio.sleep(2)
                else:
                    self.join["refused"] = e.code
                    return
            except NetworkError:
                await asyncio.sleep(self.rng.uniform(1.5, 3))
        self.join["done"] = time.time()
        self.player = player
        self.device.storage["player"] = player
        self.open_page()
        self.room.spawn(self._python_ready())

    def open_page(self):
        """Xotirada faqat token, kod va yuborilgan javob qolgan bo'lsa ham shu yerdan tiklanadi."""
        game_id = self.player["gameId"]
        client = GameClient(self.device, game_id, ("game", "result"), self.headers, STUDENT_RECHECK, self.observer)

        def settled(answer):
            if answer["status"] == "delivered":
                client.mark_submitted(answer["taskId"])
            client.refresh()

        self.client = self.observer.client = client
        self.box = AnswerBox(self.device, game_id, self.headers, settled)
        client.start()
        self.box.flush()

    def close_page(self):
        self.client.stop()
        self.box.stop()

    async def _python_ready(self):
        await asyncio.sleep(self.rng.uniform(1, 4))
        while True:
            try:
                await self.device.request("POST ready", "POST", f"/api/games/{self.player['gameId']}/ready", headers=await self.headers())
                return
            except (ApiError, NetworkError):
                await asyncio.sleep(3)

    def check(self, now):
        """useAnswerDelivery: ulanish o'zgarganda qayta yuborish va vaqt tugaganda o'zi yuborish."""
        if not self.client or now < self._next_check:
            return
        self._next_check = now + 0.2
        client, box = self.client, self.box
        if client._closed:
            return
        if client.online != self._online:
            self._online = client.online
            box.flush()
        state = client.state
        self._result_pending(client, state, now)
        task = state["task"] if state else None
        if not task:
            return
        box.forget_others(task["id"])
        if state["me"]["submitted"] or state["status"] not in ("QUESTION", "GRADING"):
            return
        if box.answer and box.answer["taskId"] == task["id"]:
            return
        code = self.device.storage.get(task["id"])
        if code and (state["status"] == "GRADING" or client.clock.now() >= state["endsAt"]):
            box.submit(task["id"], state["index"], code, True)

    def _result_pending(self, client, state, now):
        """ResultPending: shaxsiy natija 1,5 soniyada kelmasa, holat so'raladi."""
        if not state or state["status"] not in ("REVEAL", "SCOREBOARD") or state["me"]["round"]:
            self._waiting = None
        elif self._waiting is None:
            self._waiting = (client, now)
        elif self._waiting[1] and now - self._waiting[1] >= 1.5:
            self._waiting = (client, None)
            self.pending_results += state["index"] in self.planned
            client.refresh()

    def _on_phase(self, state):
        self.room.on_phase(state)
        if state["status"] == "QUESTION" and state["index"] not in self.planned:
            library_id = self.room.library_ids[state["index"]]
            plan = self.plan.answer(library_id, state["task"]["timeLimitSeconds"])
            self.planned[state["index"]] = {k: plan[k] for k in ("kind", "auto", "base")}
            if plan["kind"] != "none":
                self.room.spawn(self._work(plan, state["task"]["id"], state["index"], state["startsAt"] + plan["at"], state["endsAt"]))

    async def _work(self, plan, task_id, index, at, ends_at):
        """Odam: kodni yozadi, keyin tugma ishlayotgan bo'lsa bosadi."""
        code, choice = plan["base"], plan["base"] in javoblar.CHOICES
        if code is not None and not choice:
            code = f"{code}\n# {self.nickname}\n"
        await asyncio.sleep(max(0, at - 0.3 - self.client.clock.now()))
        if code is not None and not choice:
            self.device.storage[task_id] = code
        if plan["auto"]:
            return
        await asyncio.sleep(max(0, at - self.client.clock.now()))
        while True:
            client, box = self.client, self.box
            state = client.state
            if state and (state["index"] != index or state["status"] not in ("QUESTION", "COUNTDOWN")):
                return
            if box.answer and box.answer["taskId"] == task_id:
                return      # vaqt tugab o'zi ketgan
            if not client._closed and state and state["status"] == "QUESTION" and client.online:
                break
            await asyncio.sleep(0.1)
        if plan["twice"]:
            self.room.spawn(self._duplicate(task_id, code, "birga"))
        box.submit(task_id, index, code, False)
        if plan["again"]:
            answer = box.answer
            while answer["status"] == "pending":
                await asyncio.sleep(0.1)
            if answer["status"] == "delivered":
                await asyncio.sleep(self.rng.uniform(0, 3))
                await self._duplicate(task_id, "javob:0" if choice else "print('ikkinchi oyna')\n", "keyin")

    async def _duplicate(self, task_id, code, when):
        """Ikkinchi oynadan yana yuborildi: birinchi javob qolishi kerak."""
        body = {"gameTaskId": task_id, **answer_body(code)}
        try:
            await self.device.request("POST submissions", "POST", f"/api/games/{self.player['gameId']}/submissions", body,
                                      await self.headers(), timeout=4)
            self.duplicates.append((when, "202"))
        except (ApiError, NetworkError) as e:
            self.duplicates.append((when, str(e)))

    async def interrupt(self, seconds):
        """Internet uziladi va qaytadi, ba'zan sahifa ham qayta ochiladi."""
        if not self.player or not self.device.network:
            return
        wifi, reload = self.rng.random() < 0.5, self.rng.random() < 0.35
        self.drops.append((time.time(), time.time() + seconds))
        self.device.down(wifi)
        if reload:
            self.close_page()
        await asyncio.sleep(seconds)
        self.device.up()
        started = time.time()
        if reload:
            self.open_page()
        elif wifi:
            self.client.network_back()
        client = self.client
        while time.time() - started < 60 and not client.finished and self.device.network:
            if client.connected and client.state and not client.model.gap and client.connected_at > started:
                self.returns.append((started, time.time() - started, "sahifa" if reload else "wifi" if wifi else "aloqa"))
                return
            await asyncio.sleep(0.02)

    def record(self):
        o = self.observer
        answers = [{**a, "code": None if a["code"] is None else digest(a["code"])} for a in self.device.storage.get("hamma", [])]
        return {"nickname": self.nickname, "playerId": self.player and self.player["playerId"], "late": self.late,
                "join": self.join, "planned": self.planned, "answers": answers, "returns": self.returns, "drops": self.drops,
                "duplicates": self.duplicates, "pendingResults": self.pending_results, "screens": o.screens, "rounds": o.rounds, "podiums": o.podiums,
                "connections": o.connections, "disconnections": o.disconnections, "errors": o.errors}


class Room:
    def __init__(self, number, config, stats, notify, barrier):
        self.number, self.config, self.stats, self.notify, self.barrier = number, config, stats, notify, barrier
        self.seed = f"{config['urug']}:{number}"
        self.rng = random.Random(self.seed)
        codes = config["savollar"] - config["testlar"]
        self.library_ids = [javoblar.TASKS[i % len(javoblar.TASKS)] for i in range(codes)]
        # 4-savoldan boshlab: backend birinchi marta aynan shu savol o'rtasida o'ldiriladi
        self.library_ids[3:3] = [javoblar.TEST] * config["testlar"]
        self.device = Device(stats)
        self.observer = Observer(self.on_phase)
        self.students, self.sync, self.commands, self.problems = [], [], [], []
        self.phases = set()
        self.pin = self.token = self.client = self.game_id = None
        self._tasks = set()

    def spawn(self, coroutine):
        task = asyncio.ensure_future(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._done)
        return task

    def _done(self, task):
        self._tasks.discard(task)
        if not task.cancelled() and task.exception():
            self.problems.append(f"yuklama dasturi xatosi: {task.exception()!r}")

    def on_phase(self, state):
        phase = (state["status"], state["index"])
        if phase not in self.phases:
            self.phases.add(phase)
            self.notify(("bosqich", self.number, *phase, state["endsAt"]))

    async def headers(self):
        return {"Authorization": "Bearer " + self.token}

    async def api(self, name, method, path, body=None, accept="application/json"):
        """O'qituvchi amali: aloqa bo'lmasa odam yana bosadi."""
        for _ in range(60):
            try:
                return await self.device.request(name, method, path, body, await self.headers() if self.token else None, accept=accept)
            except (ApiError, NetworkError) as e:
                if not is_transient(e):
                    raise
                await asyncio.sleep(max(1, e.retry_after if isinstance(e, ApiError) else 0))
        raise TimeoutError(name)

    async def prepare(self):
        email = f"yuklama-{self.config['urug']}-{self.number}@maktab.example"
        password = hashlib.sha256(email.encode()).hexdigest()[:32]
        try:
            await self.api("POST register", "POST", "/api/auth/register", {"email": email, "password": password, "name": "Yuklama"})
        except ApiError as e:
            if e.code != "EMAIL_TAKEN":
                raise
        self.token = (await self.api("POST login", "POST", "/api/auth/login", {"email": email, "password": password}))["accessToken"]
        await self.api("GET library", "GET", "/api/library/tasks")
        quiz = (await self.api("POST quizzes", "POST", "/api/quizzes", {"title": f"Yuklama {self.number + 1}"}))["id"]
        tasks = []
        # Bitta import'da topshiriq takrorlanmaydi
        codes = [i for i in self.library_ids if i != javoblar.TEST]
        for start in range(0, len(codes), len(javoblar.TASKS)):
            tasks += await self.api("POST import", "POST", f"/api/quizzes/{quiz}/tasks/import",
                                    {"libraryIds": codes[start:start + len(javoblar.TASKS)]})
        for task in tasks:
            body = {**task, "timeLimitSeconds": self.config["vaqt"]}
            await self.api("PUT task", "PUT", f"/api/quizzes/{quiz}/tasks/{task['id']}", body)
        if self.config["testlar"]:
            order = [t["id"] for t in tasks]
            order[3:3] = [(await self.api("POST tasks", "POST", f"/api/quizzes/{quiz}/tasks",
                                          {**javoblar.TEST_TASK, "timeLimitSeconds": min(self.config["vaqt"], 240)}))["id"]
                          for _ in range(self.config["testlar"])]
            await self.api("PUT order", "PUT", f"/api/quizzes/{quiz}/tasks/order", {"taskIds": order})
        game = await self.api("POST games", "POST", "/api/games", {"quizId": quiz})
        self.pin, self.game_id = game["pin"], game["id"]
        self.open_page()

    def open_page(self):
        self.client = self.observer.client = GameClient(
            self.device, self.game_id, ("game", "host"), self.headers, TEACHER_RECHECK, self.observer)
        self.client.start()

    async def join_code(self):
        """Lobbidagi QR kod: o'qituvchi sahifasi ochilgach ko'rinadi."""
        await self._until(lambda: self.client.state["host"], 30)
        return self.client.state["host"]["joinCode"]

    async def play(self):
        config = self.config
        count = config["oquvchilar"]
        late = set(self.rng.sample(range(count), round(count * 0.05) or 1)) if "kech" in config["uzilishlar"] else set()
        self.students = [Student(self, n, n in late) for n in range(count)]
        checker = self.spawn(self._checks())
        on_time = [s for s in self.students if not s.late]
        await asyncio.gather(*(self._enter(s, s.rng.uniform(0, config["kirish"])) for s in on_time))
        await self._until(lambda: len(self.client.state["host"]["players"]) >= len([s for s in on_time if s.player]), 10)
        await asyncio.sleep(self.rng.uniform(2, 4))
        started = time.time()
        length = config["savollar"] * (config["vaqt"] + 15)
        if "tarmoq" in config["uzilishlar"]:
            for student in self.rng.sample(self.students, round(count * 0.2)):
                for _ in range(self.rng.randint(1, 3)):
                    self.spawn(self._later(self.rng.uniform(0, length), lambda s=student: s.interrupt(s.rng.uniform(1, 15))))
        for student in (s for s in self.students if s.late):
            self.spawn(self._later(self.rng.uniform(5, length * 0.8), student.enter))
        if "oqituvchi" in config["uzilishlar"]:
            for _ in range(2):
                self.spawn(self._later(self.rng.uniform(5, length), self._teacher_interrupt))
        await self._gate()
        await self.press("start", ("LOBBY",))
        for index in range(config["savollar"]):
            await self._until(lambda: self._at(("REVEAL",), index) and self.client.state["host"]["reveal"], config["vaqt"] + 150)
            if self.rng.random() < 0.5:
                await self.api("GET submissions", "GET", f"/api/games/{self.game_id}/tasks/{self.client.state['task']['id']}/submissions")
            await asyncio.sleep(self.rng.uniform(2.5, 4))
            self.check_sync("REVEAL", index)
            double = self.rng.random() < 0.2
            await asyncio.gather(self.press("next", ("REVEAL",)), *([self.press("next", ("REVEAL",))] if double else []))
            await self._until(lambda: self._at(("SCOREBOARD",), index), 30)
            await asyncio.sleep(self.rng.uniform(2, 3))
            self.check_sync("SCOREBOARD", index)
            if index + 1 < config["savollar"]:
                await self._gate()
            await self.press("next", ("SCOREBOARD",))
        await self._until(lambda: self._at(("PODIUM",), config["savollar"] - 1), 30)
        await asyncio.sleep(3)
        self.check_sync("PODIUM", config["savollar"] - 1)
        await self.press("end", ("PODIUM",))
        await self._until(lambda: self.client.finished, 30)
        # Uzilib turganlar ham kutiladi: ular qaytib, yakuniy o'rnini GET /state dan ko'rishi kerak.
        await self._until(lambda: all(s.client.finished for s in self.students if s.player), 60, strict=False)
        report = await self.api("GET report", "GET", f"/api/games/{self.game_id}/report")
        csv = await self.api("GET report csv", "GET", f"/api/games/{self.game_id}/report", accept="text/csv")
        await asyncio.sleep(1)
        checker.cancel()
        return {"room": self.number, "gameId": self.game_id, "libraryIds": self.library_ids, "started": started, "limit": config["vaqt"],
                "report": report, "csv": csv.decode("utf-8-sig"), "sync": self.sync, "commands": self.commands,
                "problems": self.problems + self.observer.errors,
                "teacher": {"screens": self.observer.screens, "reveals": self.observer.reveals, "boards": self.observer.boards,
                            "podiums": self.observer.podiums, "disconnections": self.observer.disconnections},
                "students": [s.record() for s in self.students]}

    async def close(self):
        for task in list(self._tasks):
            task.cancel()
        for student in self.students:
            if student.client:
                student.close_page()
            await student.device.close()
        if self.client:
            self.client.stop()
        await self.device.close()

    async def _enter(self, student, delay):
        await asyncio.sleep(delay)
        await student.enter()

    async def _later(self, delay, action):
        await asyncio.sleep(delay)
        await action()

    async def _gate(self):
        if self.barrier:
            await asyncio.to_thread(self.barrier.wait, 300)

    async def _checks(self):
        while True:
            await asyncio.sleep(0.05)
            now = time.monotonic()
            for student in self.students:
                student.check(now)

    async def _teacher_interrupt(self):
        reload = self.rng.random() < 0.5
        self.device.down(False)
        if reload:
            self.client.stop()
        await asyncio.sleep(self.rng.uniform(1, 8))
        self.device.up()
        if reload:
            self.open_page()

    def _at(self, statuses, index=None):
        state = self.client.state
        return state and state["status"] in statuses and index in (None, state["index"])

    async def _until(self, condition, seconds, strict=True):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if self.client.state and condition():
                return
            await asyncio.sleep(0.05)
        state = self.client.state
        text = f"{seconds} soniya kutildi, o'qituvchi ekrani: {state and (state['status'], state['index'])}"
        if strict:
            raise TimeoutError(text)
        self.problems.append(text)

    async def press(self, action, statuses):
        """useControls.send: holat va raqam bilan; mos kelmasa ekran yangilanadi. Aloqa yo'q bo'lsa odam qayta bosadi."""
        for _ in range(60):
            if self.client.online and self._at(statuses):
                break
            await asyncio.sleep(0.2)
        status, index = self.client.state["status"], self.client.state["index"]
        if status not in statuses:
            return
        for attempt in range(60):
            try:
                await self.device.request(f"POST {action}", "POST", f"/api/games/{self.game_id}/{action}",
                                          {"expectedStatus": status, "expectedIndex": index}, await self.headers())
                self.commands.append((action, status, index, "204"))
            except (ApiError, NetworkError) as e:
                self.commands.append((action, status, index, str(e)))
                if is_transient(e):
                    self.client.refresh()
                    await asyncio.sleep(1)
                    if self._at((status,), index):
                        continue
            self.client.refresh()
            return

    def check_sync(self, status, index):
        """Bosqich oxirida kamida 3 soniyadan beri ulangan hamma ekran serverdagi holatda turishi kerak."""
        now, wrong, checked = time.time(), [], 0
        for student in self.students:
            client = student.client
            if not client or not client.connected or client.connected_at > now - 3 or not student.device.network:
                continue
            checked += 1
            state = client.state
            if not state or (state["status"], state["index"]) != (status, index) or client.model.gap:
                wrong.append((student.nickname, state and (state["status"], state["index"]), client.model.gap))
            elif status in ("REVEAL", "SCOREBOARD") and state["me"]["round"] is None and index in student.planned:
                wrong.append((student.nickname, "natija yo'q", False))
            elif status == "PODIUM" and state["me"]["podium"] is None:
                wrong.append((student.nickname, "yakuniy o'rin yo'q", False))
        self.sync.append((now, status, index, checked, wrong))
