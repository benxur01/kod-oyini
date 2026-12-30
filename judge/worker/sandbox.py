"""Bitta javob uchun bitta konteyner. Konteynerdan kelgan hamma narsa ishonchsiz deb qaraladi."""
import base64
import json
import logging
import threading
import time
from collections import deque, namedtuple

from .docker_api import DockerError
from .grading import matches, shorten

log = logging.getLogger("judge.sandbox")

LABEL = "uz.kodoyini.judge"
UID = 10001
START_SECONDS = 20
REASONS = {"exit", "timeout", "output", "budget", "setup"}

# reason: ok, different, lost yoki REASONS dan biri. actual faqat detail so'ralganda to'ladi.
Result = namedtuple("Result", "passed reason actual", defaults=("",))


class SandboxBroken(Exception):
    """Konteyner javob bermay qoldi. started: o'quvchi kodi ishlay boshlaganmidi."""

    def __init__(self, message, started):
        super().__init__(message)
        self.started = started


def container_spec(config):
    limits = config.limits
    host = {
        "NetworkMode": "none",
        "ReadonlyRootfs": True,
        "CapDrop": ["ALL"],
        # seccomp va AppArmor'ning standart profillari o'z holicha qoladi.
        "SecurityOpt": ["no-new-privileges:true"],
        "Memory": limits.memory_bytes,
        "MemorySwap": limits.memory_bytes,
        "NanoCpus": int(limits.cpus * 1e9),
        "PidsLimit": limits.processes,
        "OomScoreAdj": 500,
        "Tmpfs": {"/work": f"rw,noexec,nosuid,nodev,size={limits.work_bytes},nr_inodes={limits.work_files},"
                           f"mode=0700,uid={UID},gid={UID}"},
        # Testlar bir-biriga jarayondan tashqarida ham hech narsa qoldirmasin: /dev/shm, SysV IPC va mqueue yopiq.
        "IpcMode": "none",
        "Sysctls": {"kernel.shmmni": "0", "kernel.msgmni": "0", "kernel.sem": "0 0 0 0"},
        "Ulimits": [
            {"Name": "nofile", "Soft": 128, "Hard": 128},
            {"Name": "fsize", "Soft": limits.work_bytes, "Hard": limits.work_bytes},
            {"Name": "core", "Soft": 0, "Hard": 0},
            {"Name": "msgqueue", "Soft": 0, "Hard": 0},
        ],
        "LogConfig": {"Type": "none"},
        "AutoRemove": True,
        "Init": False,
    }
    if config.runtime:
        host["Runtime"] = config.runtime
    if config.cpuset:
        host["CpusetCpus"] = config.cpuset
    return {
        "Image": config.image,
        "User": f"{UID}:{UID}",
        "Labels": {LABEL: config.name},
        "NetworkDisabled": True,
        "AttachStdin": True, "AttachStdout": True, "AttachStderr": False,
        "OpenStdin": True,
        # Worker o'lsa, stdin yopiladi va bo'sh turgan konteyner o'zi tugaydi.
        "StdinOnce": True,
        "Tty": False,
        "HostConfig": host,
    }


class Sandbox:

    def __init__(self, docker, config):
        self._docker = docker
        self._limits = config.limits
        self.id = docker.call("POST", "/containers/create", container_spec(config))["Id"]
        self._stream = None
        try:
            self._stream = docker.attach(self.id)
            docker.call("POST", f"/containers/{self.id}/start")
            deadline = time.monotonic() + START_SECONDS
            if self._event(deadline).get("e") != "ready":
                raise SandboxBroken("tayyor emas", False)
        except (DockerError, SandboxBroken, OSError):
            self.close()
            raise

    def run(self, code, tests, detail=False):
        """@param tests [(check, output)]
        @param detail kod nima chiqargani ham kerak: faqat o'qituvchi o'z yechimini tekshirganda
        @return har test uchun Result"""
        limits = self._limits
        deadline = time.monotonic() + limits.total_seconds + 5
        job = {"code": code, "checks": [check for check, _ in tests], "test_seconds": limits.test_seconds,
               "total_seconds": limits.total_seconds, "output_bytes": limits.output_bytes, "detail": detail}
        results = [Result(False, "lost")] * len(tests)
        started = False
        try:
            self._stream.write(json.dumps(job).encode() + b"\n", deadline)
            # Har testga ko'pi bilan ikki xabar. Egallab olingan runner cheksiz yozib turolmaydi.
            for _ in range(2 * len(tests) + 1):
                event = self._event(deadline)
                kind, i = event.get("e"), event.get("i")
                if kind == "done":
                    return results
                if type(i) is not int or not 0 <= i < len(tests):
                    raise ValueError("test raqami")
                if kind == "start":
                    started = True
                elif kind == "test":
                    results[i] = self._judge(event, tests[i][1], detail)
            raise ValueError("ortiqcha xabar")
        except TimeoutError as e:
            raise SandboxBroken("umumiy vaqt tugadi", started) from e
        except (OSError, ValueError) as e:
            raise SandboxBroken(type(e).__name__, started) from e
        except SandboxBroken as e:
            raise SandboxBroken(str(e), started) from e

    def _judge(self, event, expected, detail):
        output = base64.b64decode(event.get("out", ""), validate=True)
        if event.get("end") is not True:
            passed, why = False, event.get("why") if event.get("why") in REASONS else "lost"
        elif len(output) > self._limits.output_bytes:
            passed, why = False, "output"
        else:
            passed = matches(output, expected)
            why = "ok" if passed else "different"
        return Result(passed, why, shorten(output)) if detail else Result(passed, why)

    def _event(self, deadline):
        try:
            line = self._stream.read_line(deadline, 2 * self._limits.output_bytes)
        except TimeoutError:
            raise
        except (OSError, ValueError) as e:
            raise SandboxBroken(type(e).__name__, False) from e
        if line is None:
            raise SandboxBroken("konteyner tugadi", False)
        try:
            event = json.loads(line)
        except (ValueError, RecursionError) as e:
            raise SandboxBroken("xabar buzuq", False) from e
        if not isinstance(event, dict):
            raise SandboxBroken("xabar buzuq", False)
        return event

    def close(self):
        if self._stream:
            self._stream.close()
        self._docker.remove(self.id)


class Pool:
    """Oldindan yoqilgan, hali hech kimga berilmagan konteynerlar. Har biri faqat bitta javobga ishlatiladi."""

    def __init__(self, docker, config, size, creators):
        self._docker, self._config, self._size = docker, config, size
        self._ready = deque()
        self._known = set()
        self._used = deque()
        self._creating = 0
        self._changed = threading.Condition()
        self._stopping = False
        self._threads = [threading.Thread(target=self._work, name=f"idish-{i}", daemon=True) for i in range(creators)]

    def start(self):
        self.remove_strangers()
        for thread in self._threads:
            thread.start()

    def take(self, timeout):
        """@return tayyor konteyner yoki None"""
        with self._changed:
            self._changed.wait_for(lambda: self._ready or self._stopping, timeout)
            if self._stopping or not self._ready:
                return None
            sandbox = self._ready.popleft()
            self._changed.notify_all()
            return sandbox

    def give_back(self, sandbox):
        """Ishlatilmagan konteyner."""
        with self._changed:
            self._ready.append(sandbox)
            self._changed.notify_all()

    def discard(self, sandbox):
        """Ishlatilgan konteyner: darhol o'chiriladi, lekin chaqiruvchi kutmaydi."""
        with self._changed:
            self._used.append(sandbox)
            self._changed.notify_all()

    def stop(self):
        with self._changed:
            self._stopping = True
            self._changed.notify_all()
        for thread in self._threads:
            thread.join(30)
        try:
            self.remove_strangers(everything=True)
        except DockerError as e:
            log.warning("Konteynerlar tozalanmadi: %s", e)

    def remove_strangers(self, everything=False):
        """O'z yorlig'imiz bor, lekin hisobda yo'q konteynerlar (oldingi, o'ldirilgan worker'dan)."""
        filters = json.dumps({"label": [f"{LABEL}={self._config.name}"]})
        # Avval ro'yxat, keyin hisob: orada yaratilgani ro'yxatga tushmaydi.
        found = self._docker.call("GET", "/containers/json", query={"all": "true", "filters": filters})
        with self._changed:
            known = set() if everything else set(self._known)
            if self._creating and not everything:
                # Id si hali hisobga olinmagan konteyner bo'lishi mumkin. Keyingi safar.
                return
        for container in found:
            if container["Id"] not in known:
                self._docker.remove(container["Id"])

    def _work(self):
        delay = 1
        while True:
            with self._changed:
                self._changed.wait_for(lambda: self._stopping or self._used or self._missing() > 0)
                if self._used:
                    job = self._used.popleft()
                elif self._stopping:
                    return
                else:
                    job = None
                    self._creating += 1
            if job:
                self._close(job)
                continue
            try:
                sandbox = Sandbox(self._docker, self._config)
            except (DockerError, SandboxBroken, OSError) as e:
                log.error("Konteyner yaratilmadi: %s", e)
                with self._changed:
                    self._creating -= 1
                    self._changed.wait_for(lambda: self._stopping, delay)
                delay = min(delay * 2, 15)
                continue
            delay = 1
            with self._changed:
                self._creating -= 1
                self._known.add(sandbox.id)
                self._ready.append(sandbox)
                self._changed.notify_all()

    def _missing(self):
        return self._size - len(self._ready) - self._creating

    def _close(self, sandbox):
        try:
            sandbox.close()
        except DockerError as e:
            log.error("Konteyner o'chmadi, keyinroq yana urinaman: %s", e)
        with self._changed:
            self._known.discard(sandbox.id)
