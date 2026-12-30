"""Testlar uchun alohida Redis, worker va image. Ishlab turgan "kod-oyini" loyihasiga tegmaydi, .env ni o'qimaydi."""
import atexit
import json
import os
import pathlib
import re
import secrets
import signal
import socket
import subprocess
import sys
import threading
import time
import uuid

import redis

JUDGE = pathlib.Path(__file__).resolve().parent.parent
ROOT = JUDGE.parent
sys.path.insert(0, str(JUDGE))

LABEL = "uz.kodoyini.judge"
# "latest" ni ishlab turgan worker ishlatadi, uni almashtirib qo'ymaymiz.
IMAGE = f"kod-oyini-sandbox-test:{os.getpid()}"


def docker(*args, check=True):
    return subprocess.run(["docker", *args], check=check, capture_output=True, text=True).stdout.strip()


def build_sandbox():
    if not docker("images", "-q", IMAGE):
        docker("build", "-q", "--target", "sandbox", "-t", IMAGE, str(JUDGE))
        # Worker'lar bundan keyin ro'yxatdan o'tadi, demak ulardan keyin o'chadi.
        atexit.register(docker, "image", "rm", "-f", IMAGE, check=False)


class Redis:
    """docker-compose.yml dagi buyruq bilan yoqiladi: ACL qoidalari ham shu yerda sinaladi."""

    def __init__(self):
        self.password, self.judge_password = secrets.token_hex(16), secrets.token_hex(16)
        env = {**os.environ, "REDIS_PASSWORD": self.password, "JUDGE_REDIS_PASSWORD": self.judge_password,
               **{k: "x" for k in ("POSTGRES_PASSWORD", "JWT_SECRET", "ALLOWED_ORIGINS", "PUBLIC_URL")}}
        config = subprocess.run(["docker", "compose", "--env-file", "/dev/null", "-f", str(ROOT / "docker-compose.yml"),
                                 "config", "--format", "json"], env=env, check=True, capture_output=True, text=True)
        command = json.loads(config.stdout)["services"]["redis"]["command"]
        self.name = "judge-test-redis-" + secrets.token_hex(4)
        # Port oldindan tanlanadi: konteyner qayta yonganda ham o'zgarmaydi.
        with socket.create_server(("127.0.0.1", 0)) as free:
            self.port = free.getsockname()[1]
        docker("run", "-d", "--pull", "never", "--name", self.name, "--label", "judge-test=1", "--tmpfs", "/data",
               "-p", f"127.0.0.1:{self.port}:6379", "redis:8-alpine", *command)
        atexit.register(self.remove)
        self.client = redis.Redis(port=self.port, password=self.password, decode_responses=True, protocol=2)
        self.wait()

    def restart(self):
        """Diskka yozilmaydi: navbat ham, natijalar ham yo'qoladi."""
        docker("restart", "-t", "1", self.name)
        self.wait()

    def wait(self):
        end = time.time() + 20
        while True:
            try:
                self.client.ping()
                return
            except redis.RedisError:
                if time.time() > end:
                    raise
                time.sleep(0.1)

    def remove(self):
        docker("rm", "-f", "-v", self.name, check=False)


class Worker:
    """Haqiqiy worker, alohida jarayonda."""

    def __init__(self, server, name=None, **env):
        self.name = name or "test-" + secrets.token_hex(4)
        self.lines = []
        self._process = subprocess.Popen([sys.executable, "-m", "worker"], cwd=JUDGE, text=True,
                                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                                         env={"PATH": os.environ["PATH"], "JUDGE_NAME": self.name,
                                              "JUDGE_REDIS_HOST": "127.0.0.1", "JUDGE_REDIS_PORT": str(server.port),
                                              "JUDGE_REDIS_PASSWORD": server.judge_password,
                                              "JUDGE_SANDBOX_IMAGE": IMAGE,
                                              "PYTHONDONTWRITEBYTECODE": "1",
                                              **{k: str(v) for k, v in env.items()}})
        atexit.register(self.kill)
        threading.Thread(target=self._read, daemon=True).start()
        self.wait_line("Tayyor", 30)

    def _read(self):
        for line in self._process.stderr:
            self.lines.append(line.rstrip())

    def wait_line(self, text, seconds=30):
        end = time.time() + seconds
        while time.time() < end:
            for line in list(self.lines):
                if text in line:
                    return line
            if self._process.poll() is not None:
                break
            time.sleep(0.02)
        raise AssertionError(f"{text!r} logda yo'q:\n" + "\n".join(self.lines[-20:]))

    def reasons(self, job_id):
        """Worker logidan: har testning sababi nechta."""
        line = self.wait_line(f"{job_id}: ")
        return json.loads(re.search(r"\{.*\}$", line)[0].replace("'", '"'))

    def containers(self):
        return set(docker("ps", "-aq", "--no-trunc", "--filter", f"label={LABEL}={self.name}").split())

    def kill(self):
        """SIGKILL: tozalashga imkon yo'q."""
        if self._process.poll() is None:
            self._process.kill()
            self._process.wait()

    def stop(self):
        if self._process.poll() is None:
            self._process.send_signal(signal.SIGTERM)
        return self._process.wait(60)


class Client:
    """Backend o'rnida: ish qo'yadi, natijani o'qiydi. Xabar shakli RedisJudge bilan bir xil."""

    def __init__(self, server):
        self._server = server
        self.results = {}
        self.seen = []
        self._last = "0"

    def submit(self, code, tests, ttl_ms=60_000, stream="judge:jobs"):
        job_id = str(uuid.uuid4())
        payload = {"v": 1, "code": code, "tests": [{"check": c, "output": o} for c, o in tests]}
        with self._server.client.pipeline() as pipe:
            pipe.set(f"judge:job:{job_id}", json.dumps(payload), px=ttl_ms)
            pipe.xadd(stream, {"data": json.dumps({"v": 1, "id": job_id})})
            pipe.execute()
        return job_id

    def poll(self, block_ms=200):
        found = self._server.client.xread({"judge:results": self._last}, block=block_ms)
        for entry, fields in found[0][1] if found else []:
            self._last = entry
            result = json.loads(fields["data"])
            self.seen.append(result)
            self.results[result["id"]] = (time.time(), result)

    def wait(self, job_id, seconds=40):
        end = time.time() + seconds
        while job_id not in self.results:
            if time.time() > end:
                raise AssertionError(f"natija kelmadi: {job_id}")
            self.poll()
        return self.results[job_id][1]

    def grade(self, code, tests, seconds=40):
        """@return (o'tgan testlar, javob id si)"""
        job_id = self.submit(code, tests)
        result = self.wait(job_id, seconds)
        assert result["status"] == "graded" and result["total"] == len(tests), result
        assert "tests" not in result, "o'quvchi javobida tafsilot bor"
        return result["passed"], job_id

    def check(self, code, tests, seconds=40):
        """O'qituvchi yechimi. @return [(sabab, chiqqan matn)]"""
        result = self.wait(self.submit(code, tests, stream="judge:checks"), seconds)
        assert result["status"] == "graded" and result["total"] == len(result["tests"]) == len(tests), result
        assert result["passed"] == sum(t["reason"] == "OK" for t in result["tests"]), result
        return [(t["reason"], t["actual"]) for t in result["tests"]]
