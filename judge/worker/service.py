"""Navbatdan ish oladi, konteynerda tekshiradi, natijani qaytaradi."""
import logging
import os
import signal
import threading
import time
from collections import Counter

import redis

from .config import Config
from .docker_api import Docker, DockerError
from .jobs import MAX_DELIVERIES, TOUCH_SECONDS, Jobs
from .sandbox import Pool, Result, Sandbox, SandboxBroken

log = logging.getLogger("judge")

# O'qituvchi yechimlari o'rinlarning ko'pi bilan shuncha qismini oladi, kamida bitta.
CHECK_SHARE = 4
# Bo'sh turgan worker yechimlar navbatiga shuncha vaqtda bir qaraydi.
CHECK_POLL_MS = 250

SELF_TEST = [("print(x)", "1"), ("print(x + 1)", "3")]


class Service:

    def __init__(self, config):
        self._config = config
        self._docker = Docker(config.docker_socket)
        self._jobs = Jobs(config)
        self._stopping = threading.Event()
        self._check_slots = threading.BoundedSemaphore()
        self._stats = Counter()

    def run(self):
        info = self._check_docker()
        self._self_test()
        size = self._config.concurrency or default_concurrency(self._config, info)
        # Konteyner yaratish asosan Docker'ning o'zini band qiladi, 8 tadan ko'p oqim foyda bermaydi.
        self._pool = Pool(self._docker, self._config, size, creators=min(size, 8))
        self._pool.start()
        self._check_slots = threading.BoundedSemaphore(max(1, size // CHECK_SHARE))
        log.info("Tayyor: bir vaqtda %d ta javob, runtime=%s", size, self._config.runtime or "standart")
        slots = [threading.Thread(target=self._slot, name=f"tekshiruv-{i}") for i in range(size)]
        for thread in slots:
            thread.start()
        try:
            self._keep_alive()
        finally:
            self._stopping.set()
            for thread in slots:
                thread.join()
            self._pool.stop()
            self._jobs.close()
            log.info("To'xtadi")

    def stop(self, *_):
        self._stopping.set()

    def _check_docker(self):
        """Cheklovlardan biri ishlamaydigan serverda o'quvchi kodini ishlatmaymiz."""
        info = self._docker.call("GET", "/info")
        security = " ".join(info.get("SecurityOptions") or [])
        missing = [name for name in ("MemoryLimit", "SwapLimit", "PidsLimit", "CpuCfsQuota") if not info.get(name)]
        if "name=seccomp" not in security or "unconfined" in security:
            missing.append("seccomp")
        if missing:
            raise SystemExit("Docker bu cheklovlarni qo'llamaydi: " + ", ".join(missing))
        if "name=apparmor" not in security and "name=selinux" not in security:
            log.warning("AppArmor ham, SELinux ham yo'q: himoya bir qavat kam.")
        return info

    def _self_test(self):
        sandbox = Sandbox(self._docker, self._config)
        try:
            results = sandbox.run("x = 1", SELF_TEST)
        finally:
            sandbox.close()
        if [r.passed for r in results] != [True, False]:
            raise SystemExit(f"Sinov javobi noto'g'ri baholandi: {results}")

    def _slot(self):
        while not self._stopping.is_set():
            # Avval idish, keyin ish: Docker ishlamay qolsa, ishlar boshqa worker'ga qoladi.
            sandbox = self._pool.take(1)
            if not sandbox:
                continue
            job = None
            try:
                while not job and not self._stopping.is_set():
                    job = self._next()
            except Exception as e:
                self._redis_failed(e)
            if not job:
                self._pool.give_back(sandbox)
                continue
            try:
                self._grade(job, sandbox)
            except Exception as e:
                # Natija yozilmadi: ish navbatda qoladi va qayta olinadi.
                self._jobs.release(job)
                self._redis_failed(e)
            finally:
                if job.detail:
                    self._check_slots.release()

    def _next(self):
        """O'quvchi javobi doim oldin. O'qituvchi yechimi faqat javob kutib turmaganda va cheklangan sonda olinadi:
        sekin yechimlar hamma o'rinni band qilib, jonli darsni to'xtatib qo'ymasin."""
        if not self._check_slots.acquire(blocking=False):
            return self._jobs.next(1000)
        job = None
        try:
            job = self._jobs.next(0) or self._jobs.next_check() or self._jobs.next(CHECK_POLL_MS)
            return job
        finally:
            if not (job and job.detail):
                self._check_slots.release()

    def _grade(self, job, sandbox):
        if job.deliveries > MAX_DELIVERIES:
            self._pool.give_back(sandbox)
            log.error("Javob %s %d urinishda ham tekshirilmadi", job.id, MAX_DELIVERIES)
            self._publish(job, None)
            return
        started = time.monotonic()
        results = self._run(job, sandbox)
        if results is None:
            log.warning("Javob %s: konteyner ishlamadi, ish navbatga qaytdi", job.id)
            self._jobs.release(job)
            return
        passed = sum(r.passed for r in results)
        self._publish(job, results)
        self._stats["graded"] += 1
        log.info("Javob %s: %d/%d, %.1f s, %s", job.id, passed, len(results), time.monotonic() - started,
                 dict(Counter(r.reason for r in results)))

    def _run(self, job, sandbox):
        """@return natijalar yoki None (konteyner aybi bilan tekshirib bo'lmadi)"""
        for attempt in (1, 2):
            if not sandbox:
                sandbox = self._pool.take(30)
                if not sandbox:
                    return None
            try:
                return sandbox.run(job.code, job.tests, job.detail)
            except SandboxBroken as e:
                log.warning("Javob %s, %d-urinish: %s", job.id, attempt, e)
                broken = e
            finally:
                self._pool.discard(sandbox)
                sandbox = None
        # Kod ishlay boshlagach ikki marta ham konteyner yiqildi: runner'ni kodning o'zi buzyapti. Buni "tekshirib
        # bo'lmadi" desak, yomon kod seriyani saqlab qolardi.
        return [Result(False, "lost")] * len(job.tests) if broken.started else None

    def _publish(self, job, results):
        for delay in (0.5, 1, 2, 4, 8):
            try:
                self._jobs.finish(job, results)
                return
            except (redis.ConnectionError, redis.TimeoutError):
                time.sleep(delay)
        self._jobs.finish(job, results)

    def _redis_failed(self, error):
        # Matnda ish mazmuni bo'lishi mumkin, faqat turi yoziladi.
        log.warning("Navbat bilan aloqa yo'q: %s", type(error).__name__)
        self._stopping.wait(1)

    def _keep_alive(self):
        """Asosiy oqim: ishlayotgan ishlar va worker tirikligini bildiradi, begona konteynerlarni yig'ishtiradi."""
        cleaned = time.monotonic()
        while not self._stopping.wait(TOUCH_SECONDS):
            try:
                self._jobs.touch()
                self._jobs.heartbeat()
            except redis.RedisError as e:
                log.warning("Belgi berilmadi: %s", type(e).__name__)
            if time.monotonic() - cleaned > 30:
                cleaned = time.monotonic()
                try:
                    self._pool.remove_strangers()
                except DockerError as e:
                    log.warning("Tozalash o'tmadi: %s", e)


def default_concurrency(config, info):
    """Har konteyner yarim yadro oladi, bitta yadro Docker va worker'ga qoladi."""
    cpus = info["NCPU"]
    if config.cpuset:
        cpus = min(cpus, sum(int(b or a) - int(a) + 1 for a, _, b in
                             (part.partition("-") for part in config.cpuset.split(","))))
    by_cpu = int((cpus - 1) / config.limits.cpus)
    by_memory = int((info["MemTotal"] - 1024 ** 3) / config.limits.memory_bytes)
    return max(1, min(by_cpu, by_memory))


def main():
    logging.basicConfig(level=os.environ.get("JUDGE_LOG_LEVEL", "INFO"),
                        format="%(asctime)s %(levelname)s %(threadName)s %(message)s")
    service = Service(Config.from_env())
    signal.signal(signal.SIGTERM, service.stop)
    signal.signal(signal.SIGINT, service.stop)
    try:
        service.run()
    except (DockerError, SandboxBroken) as e:
        raise SystemExit(f"Docker yoki konteyner ishlamadi: {e}") from e
