"""Muhitni tashqaridan kuzatish: konteynerlar protsessori va xotirasi, baza ulanishlari, sekin so'rovlar, Redis."""
import pathlib
import socket
import subprocess
import threading
import time

import muhit

CGROUP = pathlib.Path("/sys/fs/cgroup/system.slice")
SERVICES = ("backend", "postgres", "redis", "worker")


def cpus(text):
    result = []
    for part in text.split(","):
        first, _, last = part.partition("-")
        result += range(int(first), int(last or first) + 1)
    return result


def _numbers(path):
    try:
        return dict((k, int(v)) for k, v in (line.split() for line in path.read_text().splitlines()))
    except (OSError, ValueError):
        return {}


class Redis:
    """Kichik mijoz: shu bir nechta buyruq uchun alohida kutubxona shart emas."""

    def __init__(self):
        self._file = None

    def __call__(self, *command):
        try:
            if not self._file:
                sock = socket.create_connection(("127.0.0.1", muhit.REDIS_PORT), 2)
                self._file = sock.makefile("rwb")
                self._send("AUTH", muhit.passwords()["REDIS_PASSWORD"])
            return self._send(*command)
        except (OSError, ValueError, IndexError):
            self._file = None
            return None

    def _send(self, *command):
        parts = [str(c).encode() for c in command]
        self._file.write(b"*%d\r\n" % len(parts) + b"".join(b"$%d\r\n%s\r\n" % (len(p), p) for p in parts))
        self._file.flush()
        return self._read()

    def _read(self):
        line = self._file.readline().rstrip()
        kind, rest = line[:1], line[1:]
        if not kind:
            raise ConnectionError("Redis uzildi")
        if kind == b"$":
            return None if int(rest) < 0 else self._file.read(int(rest) + 2)[:-2].decode()
        if kind == b"*":
            return [self._read() for _ in range(int(rest))]
        if kind == b"-":
            raise ValueError(rest)
        return int(rest) if kind == b":" else rest.decode()


class Watch:
    def __init__(self):
        self.samples = []
        self.redis = Redis()
        self._stop = threading.Event()
        self._psql = None
        self._thread = threading.Thread(target=self._loop, daemon=True)

    def start(self):
        self.sql("create extension if not exists pg_stat_statements; select pg_stat_statements_reset() is null;")
        self._psql = subprocess.Popen(
            ["docker", "exec", "-i", muhit.container("postgres"), "psql", "-U", "kodoyini", "-d", "kodoyini", "-qAt"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self._thread.start()

    def stop(self):
        self._stop.set()
        self._thread.join()
        self._psql.stdin.close()
        self._psql.wait(10)

    @staticmethod
    def sql(text):
        return subprocess.run(["docker", "exec", "-i", muhit.container("postgres"), "psql", "-U", "kodoyini", "-d", "kodoyini", "-qAt",
                               "-F", "\t"], input=text, capture_output=True, text=True, check=True).stdout

    def _loop(self):
        self._groups()
        before = self._cpu()
        number = 0
        while not self._stop.wait(1):
            now = self._cpu()
            seconds = now["time"] - before["time"]
            sample = {"time": time.time(), "cores": [round((a - b) / 100 / seconds, 2) for a, b in zip(now["cores"], before["cores"])]}
            for name in now["usage"]:
                used = now["usage"][name] - before["usage"].get(name, 0)
                sample[f"{name}.cpu"] = round(used / 1e6 / seconds, 3) if used >= 0 else None
            for name in SERVICES:
                folder = self.folders[name]
                memory = _numbers(folder / "memory.stat")
                sample[f"{name}.mem"] = round((memory.get("anon", 0) + memory.get("kernel", 0)) / 1048576, 1)
                try:
                    sample[f"{name}.threads"] = int((folder / "pids.current").read_text())
                except (OSError, ValueError):
                    pass
            if number % 2 == 0:
                self._slow(sample)
            number += 1
            before = now
            self.samples.append(sample)

    def _slow(self, sample):
        self._psql.stdin.write("select count(*) filter (where state = 'active'), count(*), count(*) filter (where wait_event_type = 'Lock'),"
                               " count(*) filter (where state like 'idle in%') from pg_stat_activity"
                               " where client_addr is not null;\n")
        line = self._psql.stdout.readline().strip()
        if line:
            sample["db.active"], sample["db.total"], sample["db.locked"], sample["db.idle_tx"] = map(int, line.split("|"))
        size = self.redis("DBSIZE")
        if size is not None:
            sample["redis.keys"] = size
            sample["queue"] = self.redis("XLEN", "judge:jobs")

    def _groups(self):
        self.folders = {}
        for name in SERVICES:
            container = muhit.run("docker", "inspect", "-f", "{{.Id}}", muhit.container(name)).strip()
            self.folders[name] = CGROUP / f"docker-{container}.scope"

    def _cpu(self):
        lines = pathlib.Path("/proc/stat").read_text().splitlines()
        cores = []
        for line in lines:
            if line.startswith("cpu") and line[3].isdigit():
                f = [int(x) for x in line.split()[1:9]]
                cores.append(sum(f) - f[3] - f[4])
        usage = {name: _numbers(folder / "cpu.stat").get("usage_usec", 0) for name, folder in self.folders.items()}
        usage["dockerd"] = sum(_numbers(CGROUP / s / "cpu.stat").get("usage_usec", 0) for s in ("docker.service", "containerd.service"))
        return {"time": time.monotonic(), "cores": cores, "usage": usage}

    def slowest(self, count=8):
        rows = self.sql(f"""select calls, round(mean_exec_time::numeric, 2), round(max_exec_time::numeric, 1), round(total_exec_time::numeric),
            left(regexp_replace(query, '\\s+', ' ', 'g'), 110) from pg_stat_statements
            where query not ilike '%pg_stat%' and query not ilike '%json_build_object%' order by total_exec_time desc limit {count};""")
        return [row.split("\t") for row in rows.splitlines()]


def container_logs(service, since=None):
    command = ["docker", "logs", *(["--since", str(int(since))] if since else []), muhit.container(service)]
    result = subprocess.run(command, capture_output=True, text=True)
    return (result.stdout + result.stderr).splitlines()
