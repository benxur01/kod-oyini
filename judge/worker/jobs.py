"""Redis navbati. Xabarlar shakli: docs/judge.md.

judge:jobs       o'quvchi javoblari oqimi, guruh "workers". Yozuv: data = {"v":1,"id":...}
judge:checks     o'qituvchi tekshirayotgan yechimlar oqimi, shakli bir xil. Natijasi har testning tafsiloti bilan
judge:job:{id}   kod va testlar. Muddati bilan yoziladi: hech kim olmasa ham Redis'da qolib ketmaydi
judge:results    natijalar oqimi, uni backend o'qiydi
judge:workers    worker'lar va oxirgi belgi bergan vaqti
"""
import json
import logging
import threading
import time
from dataclasses import dataclass

import redis

VERSION = 1
JOBS, CHECKS, RESULTS, WORKERS = "judge:jobs", "judge:checks", "judge:results", "judge:workers"
GROUP = "workers"
STREAM_LIMIT = 10_000
MAX_PAYLOAD = 4 * 1024 * 1024
MAX_TESTS = 50
# Ish egasi har 2 soniyada belgi beradi. 8 soniya jim tursa, o'lgan deb olinadi.
TOUCH_SECONDS = 2
ABANDONED_MS = 8_000
MAX_DELIVERIES = 5
# Tekshirilgan ish o'rnida shuncha vaqt bo'sh belgi turadi: backend natijani o'qiguncha qayta yubormasin.
DONE_MS = 60_000

# Konteynerdagi sabab -> backend kutadigan nom (docs/api.md, CheckResult.reason).
DETAIL_REASONS = {"ok": "OK", "different": "DIFFERENT", "exit": "ERROR", "lost": "ERROR", "timeout": "TIMEOUT",
                  "output": "OUTPUT", "budget": "NOT_RUN", "setup": "NOT_RUN"}

log = logging.getLogger("judge.jobs")


@dataclass(frozen=True)
class Job:
    stream: str
    entry: str
    id: str
    code: str
    tests: list
    deliveries: int

    @property
    def detail(self):
        """Test tafsiloti yashirin testni oshkor qiladi, shuning uchun faqat o'qituvchining o'z yechimida."""
        return self.stream == CHECKS

    def __repr__(self):
        # Kod va yashirin testlar logga tushmasin.
        return f"Job({self.id})"


class BadJob(Exception):
    pass


class Jobs:

    def __init__(self, config):
        tls = {"ssl": True, "ssl_ca_certs": config.redis_ca, "ssl_check_hostname": True} if config.redis_tls else {}
        self._redis = redis.Redis(
            host=config.redis_host, port=config.redis_port, username=config.redis_user, password=config.redis_password,
            decode_responses=True, socket_timeout=10, socket_connect_timeout=5, max_connections=1000, protocol=2, **tls)
        self._name = config.name
        self._mine = set()
        self._lock = threading.Lock()

    def ping(self):
        self._redis.ping()

    def _create_group(self, stream):
        try:
            self._redis.xgroup_create(stream, GROUP, id="0", mkstream=True)
        except redis.ResponseError as e:
            if "BUSYGROUP" not in str(e):
                raise

    def next(self, block_ms):
        """@param block_ms 0: kutmaydi. @return o'quvchi javobi yoki None"""
        return self._take(JOBS, block_ms)

    def next_check(self):
        """@return o'qituvchi yechimi yoki None, kutmaydi"""
        return self._take(CHECKS, 0)

    def _take(self, stream, block_ms):
        """Tashlab ketilgan ish yangisidan oldin olinadi."""
        try:
            _, claimed, *_ = self._redis.xautoclaim(stream, GROUP, self._name, ABANDONED_MS, count=1)
            if claimed:
                return self._open(stream, *claimed[0], self._deliveries(stream, claimed[0][0]))
            found = self._redis.xreadgroup(GROUP, self._name, {stream: ">"}, count=1, block=block_ms or None)
        except redis.ResponseError as e:
            if "NOGROUP" not in str(e):
                raise
            # Redis bo'sh holda qayta yongan.
            self._create_group(stream)
            return None
        if not found:
            return None
        [[_, [entry]]] = found
        return self._open(stream, *entry, 1)

    def touch(self):
        """Ishlayotgan ishlarim hali tirik."""
        with self._lock:
            mine = list(self._mine)
        for stream in (JOBS, CHECKS):
            entries = [entry for owner, entry in mine if owner == stream]
            if entries:
                self._redis.xclaim(stream, GROUP, self._name, 0, entries, idle=0, justid=True)

    def heartbeat(self):
        seconds, micros = self._redis.time()
        now = seconds * 1000 + micros // 1000
        with self._redis.pipeline() as pipe:
            pipe.zadd(WORKERS, {self._name: now})
            pipe.zremrangebyscore(WORKERS, 0, now - 86_400_000)
            pipe.execute()

    def finish(self, job, results=None):
        """@param results har test uchun sandbox.Result, None: tekshirib bo'lmadi"""
        message = {"v": VERSION, "id": job.id}
        if results is None:
            message["status"] = "unavailable"
        else:
            message.update(status="graded", passed=sum(r.passed for r in results), total=len(results))
            if job.detail:
                message["tests"] = [{"reason": DETAIL_REASONS[r.reason], "actual": r.actual} for r in results]
        with self._redis.pipeline() as pipe:
            pipe.xadd(RESULTS, {"data": json.dumps(message)}, maxlen=STREAM_LIMIT)
            # Kod shu yerda o'chadi.
            pipe.set(self._key(job.id), "", px=DONE_MS)
            pipe.xack(job.stream, GROUP, job.entry)
            pipe.xdel(job.stream, job.entry)
            pipe.execute()
        self.release(job)

    def release(self, job):
        """Ishni qo'yib yuborish. Tugallanmagan bo'lsa, 8 soniyadan keyin istalgan worker oladi."""
        with self._lock:
            self._mine.discard((job.stream, job.entry))

    def close(self):
        try:
            self._redis.zrem(WORKERS, self._name)
            for stream in (JOBS, CHECKS):
                consumers = self._redis.xinfo_consumers(stream, GROUP)
                if any(c["name"] == self._name and c["pending"] == 0 for c in consumers):
                    self._redis.xgroup_delconsumer(stream, GROUP, self._name)
        except redis.RedisError as e:
            log.warning("Navbatdan chiqib bo'lmadi: %s", type(e).__name__)
        self._redis.close()

    def _open(self, stream, entry, fields, deliveries):
        with self._lock:
            self._mine.add((stream, entry))
        try:
            return self._parse(stream, entry, fields or {}, deliveries)
        except BadJob as e:
            log.info("Ish tashlab yuborildi: %s", e)
            with self._redis.pipeline() as pipe:
                pipe.xack(stream, GROUP, entry)
                pipe.xdel(stream, entry)
                pipe.execute()
            with self._lock:
                self._mine.discard((stream, entry))
            return None
        except BaseException:
            with self._lock:
                self._mine.discard((stream, entry))
            raise

    def _parse(self, stream, entry, fields, deliveries):
        head = _json(fields.get("data", ""))
        job_id = head.get("id")
        if head.get("v") != VERSION or not isinstance(job_id, str) or len(job_id) > 64:
            raise BadJob("noma'lum shakl")
        if self._redis.strlen(self._key(job_id)) > MAX_PAYLOAD:
            raise BadJob("juda katta")
        payload = self._redis.get(self._key(job_id))
        if not payload:
            raise BadJob("muddati o'tgan yoki allaqachon tekshirilgan")
        body = _json(payload)
        code, tests = body.get("code"), body.get("tests")
        if (body.get("v") != VERSION or not isinstance(code, str) or not isinstance(tests, list)
                or not 1 <= len(tests) <= MAX_TESTS
                or not all(isinstance(t, dict) and isinstance(t.get("check"), str) and isinstance(t.get("output"), str)
                           for t in tests)):
            raise BadJob("noma'lum shakl")
        return Job(stream, entry, job_id, code, [(t["check"], t["output"]) for t in tests], deliveries)

    def _deliveries(self, stream, entry):
        pending = self._redis.xpending_range(stream, GROUP, entry, entry, 1)
        return pending[0]["times_delivered"] if pending else 1

    @staticmethod
    def _key(job_id):
        return f"judge:job:{job_id}"


def _json(text):
    try:
        value = json.loads(text)
    except (ValueError, RecursionError):
        value = None
    if not isinstance(value, dict):
        raise BadJob("JSON emas")
    return value
