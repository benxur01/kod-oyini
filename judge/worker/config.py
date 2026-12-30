"""Muhit o'zgaruvchilaridan sozlamalar. Ro'yxati: judge/README.md."""
import os
import socket
from dataclasses import dataclass


def _flag(name):
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes")


def _number(name, default, kind=int):
    value = os.environ.get(name, "").strip()
    return kind(value) if value else default


@dataclass(frozen=True)
class Limits:
    """Bitta javob uchun chegaralar. Topshiriqda belgilangan, shuning uchun muhitdan o'zgartirilmaydi."""
    memory_bytes: int = 128 * 1024 * 1024
    cpus: float = 0.5
    processes: int = 64
    test_seconds: float = 3
    # 5 ta testgacha har biri to'liq 3 soniya oladi. 21 ta test cheksiz siklda 63 soniya band qilib turmasin.
    total_seconds: float = 20
    output_bytes: int = 64 * 1024
    work_bytes: int = 16 * 1024 * 1024
    work_files: int = 2000


@dataclass(frozen=True)
class Config:
    name: str
    redis_host: str
    redis_port: int
    redis_user: str
    redis_password: str
    redis_tls: bool
    redis_ca: str | None
    docker_socket: str
    image: str
    runtime: str | None
    cpuset: str | None
    concurrency: int
    limits: Limits = Limits()

    @staticmethod
    def from_env():
        password = os.environ.get("JUDGE_REDIS_PASSWORD", "")
        if not password:
            raise SystemExit("JUDGE_REDIS_PASSWORD berilmagan: navbat parolsiz ishlamaydi.")
        return Config(
            name=os.environ.get("JUDGE_NAME", "").strip() or socket.gethostname(),
            redis_host=os.environ.get("JUDGE_REDIS_HOST", "").strip() or "localhost",
            redis_port=_number("JUDGE_REDIS_PORT", 6379),
            redis_user=os.environ.get("JUDGE_REDIS_USER", "").strip() or "judge",
            redis_password=password,
            redis_tls=_flag("JUDGE_REDIS_TLS"),
            redis_ca=os.environ.get("JUDGE_REDIS_CA", "").strip() or None,
            docker_socket=os.environ.get("JUDGE_DOCKER_SOCKET", "").strip() or "/var/run/docker.sock",
            image=os.environ.get("JUDGE_SANDBOX_IMAGE", "").strip() or "kod-oyini-sandbox:latest",
            runtime=os.environ.get("JUDGE_RUNTIME", "").strip() or None,
            cpuset=os.environ.get("JUDGE_CPUSET", "").strip() or None,
            concurrency=_number("JUDGE_CONCURRENCY", 0))
