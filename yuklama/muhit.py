#!/usr/bin/env python3
"""Alohida, haqiqiyga o'xshash muhit: baza, Redis, backend (prod) va haqiqiy tekshiruvchi.

Sozlamalar asosiy docker-compose.yml va docker-compose.judge.yml dan olinadi, .env o'qilmaydi. Nomlar, portlar va
image'lar boshqa, shuning uchun ishlab turgan "kod-oyini" loyihasiga tegmaydi.

  python3 yuklama/muhit.py yoq       yig'adi va yoqadi
  python3 yuklama/muhit.py ochir     faqat o'zi yoqqanini o'chiradi: konteyner, ma'lumot, image
"""
import json
import os
import pathlib
import secrets
import subprocess
import sys
import time
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
STATE = HERE / ".holat"
FILE = STATE / "compose.json"
PROJECT = "kodoyini-yuklama"
IMAGES = {name: f"{PROJECT}-{name}:latest" for name in ("backend", "sandbox", "judge")}
PORT, REDIS_PORT = 28080, 26379
ORIGIN = "http://localhost:24173"

# Rejadagi serverlar: asosiy 2 yadro va 4 GB (qolgani tizim va proksi uchun), tekshiruvchi 6 yadro.
APP_CPUS = os.environ.get("YUKLAMA_APP_CPUS", "0-1")
JUDGE_CPUS = os.environ.get("YUKLAMA_JUDGE_CPUS", "2-7")
MEMORY = {"backend": os.environ.get("YUKLAMA_BACKEND_MEM", "2048m"), "postgres": "1024m", "redis": "256m"}


def run(*command, check=True, env=None, quiet=True):
    result = subprocess.run(command, capture_output=quiet, text=True, env=env)
    if check and result.returncode:
        raise SystemExit(f"{' '.join(command[:6])}: xato\n{result.stderr or ''}")
    return result.stdout


def compose(*args, **options):
    return run("docker", "compose", "-p", PROJECT, "-f", str(FILE), *args, **options)


def container(service):
    return f"{PROJECT}-{service}-1"


def passwords():
    return json.loads((STATE / "maxfiy.json").read_text())


def _base(name, env):
    """Asosiy compose faylining o'zi: navbat huquqlari va cheklovlar ham shu yerda sinaladi."""
    text = run("docker", "compose", "--env-file", "/dev/null", "-f", str(ROOT / name), "config", "--format", "json",
               env={"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], **env})
    return json.loads(text)["services"]


def _write():
    STATE.mkdir(mode=0o700, exist_ok=True)
    keys = ("POSTGRES_PASSWORD", "REDIS_PASSWORD", "JUDGE_REDIS_PASSWORD", "JWT_SECRET")
    secret = {key: secrets.token_hex(24) for key in keys}
    app = _base("docker-compose.yml", {**secret, "ALLOWED_ORIGINS": ORIGIN, "PUBLIC_URL": ORIGIN,
                                       "SPRING_PROFILES_ACTIVE": "prod"})
    worker = _base("docker-compose.judge.yml", {
        **secret, "JUDGE_NAME": PROJECT, "JUDGE_REDIS_HOST": "redis", "JUDGE_CPUSET": JUDGE_CPUS,
        "JUDGE_CONCURRENCY": os.environ.get("YUKLAMA_JUDGE_CONCURRENCY", ""),
        "DOCKER_GID": str(os.stat("/var/run/docker.sock").st_gid)})["worker"]
    for name, service in app.items():
        service.update(cpuset=APP_CPUS, mem_limit=MEMORY[name], memswap_limit=MEMORY[name], restart="no")
        service.pop("networks", None)
        service.pop("ports", None)
    app["postgres"].update(pull_policy="never", command=[
        "postgres", "-c", "shared_preload_libraries=pg_stat_statements", "-c", "log_min_duration_statement=500",
        "-c", "log_lock_waits=on"])
    app["redis"].update(pull_policy="never", ports=[f"127.0.0.1:{REDIS_PORT}:6379"])
    app["backend"].update(image=IMAGES["backend"], ports=[f"127.0.0.1:{PORT}:8080"], build=str(ROOT / "backend"))
    app["backend"]["environment"]["JAVA_TOOL_OPTIONS"] = "-Xlog:gc:stdout"
    for key in ("networks", "depends_on"):
        worker.pop(key, None)
    worker.update(image=IMAGES["judge"], cpuset=JUDGE_CPUS, restart="no", pull_policy="never",
                  build={"context": str(ROOT / "judge"), "target": "worker"},
                  depends_on={"redis": {"condition": "service_healthy"}})
    worker["environment"]["JUDGE_SANDBOX_IMAGE"] = IMAGES["sandbox"]
    # Faqat image yig'ish uchun, konteyneri yoqilmaydi.
    sandbox = {"image": IMAGES["sandbox"], "profiles": ["yigish"],
               "build": {"context": str(ROOT / "judge"), "target": "sandbox"}}
    volumes = {v["source"]: {} for s in app.values() for v in s.get("volumes", []) if v["type"] == "volume"}
    for path, value in ((STATE / "maxfiy.json", secret), (FILE, {
            "services": {**app, "worker": worker, "sandbox": sandbox}, "volumes": volumes})):
        path.touch(mode=0o600)
        path.write_text(json.dumps(value, indent=1))


def healthy():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/actuator/health", timeout=2) as response:
            return json.load(response)["status"] == "UP"
    except (OSError, ValueError, KeyError):
        return False


def wait_until(check, what, seconds):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if check():
            return
        time.sleep(0.2)
    raise SystemExit(f"{what} {seconds} soniyada tayyor bo'lmadi")


def judge_ready():
    logs = subprocess.run(["docker", "logs", container("worker")], capture_output=True, text=True)
    return "Tayyor" in logs.stderr + logs.stdout


def up():
    if FILE.exists():
        down(images=False)
    _write()
    print("[muhit] yig'ilmoqda", flush=True)
    compose("--profile", "yigish", "build", "--quiet")
    print("[muhit] yoqilmoqda", flush=True)
    compose("up", "-d", "postgres", "redis", "backend", "worker")
    wait_until(healthy, "backend", 120)
    wait_until(judge_ready, "tekshiruvchi", 60)
    print(f"[muhit] tayyor: http://127.0.0.1:{PORT}, asosiy server yadrolari {APP_CPUS}, tekshiruvchi {JUDGE_CPUS}",
          flush=True)


def sandboxes():
    return run("docker", "ps", "-aq", "--filter", f"label=uz.kodoyini.judge={PROJECT}").split()


def down(images=True):
    if FILE.exists():
        compose("down", "-v", "--timeout", "40", check=False)
    left = sandboxes()
    if left:
        run("docker", "rm", "-f", *left, check=False)
    if images:
        run("docker", "image", "rm", "-f", *IMAGES.values(), check=False)
    for path in (FILE, STATE / "maxfiy.json"):
        path.unlink(missing_ok=True)
    print("[muhit] o'chirildi", flush=True)
    return left


if __name__ == "__main__":
    actions = {"yoq": up, "ochir": down}
    if len(sys.argv) != 2 or sys.argv[1] not in actions:
        raise SystemExit(__doc__)
    actions[sys.argv[1]]()
