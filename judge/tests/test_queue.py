"""Navbat: worker o'lishi, konteyner yiqilishi, Redis qayta yonishi, buzuq xabarlar. Docker kerak."""
import json
import time
import unittest
import uuid

import redis
import stack

GOOD = "class A:\n    x = 1"
TESTS = [("print(A.x)", "1"), ("print(A.x + 41)", "42")]
SLOW = [("import time\ntime.sleep(1.5)\nprint(A.x)", "1")] * 3


class QueueTest(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        stack.build_sandbox()

    def setUp(self):
        self.redis = stack.Redis()
        self.addCleanup(self.redis.remove)
        self.client = stack.Client(self.redis)

    def worker(self, name=None, **env):
        worker = stack.Worker(self.redis, name, **{"JUDGE_CONCURRENCY": 1, **env})
        self.addCleanup(self._finish, worker)
        return worker

    def _finish(self, worker):
        worker.stop()
        self.eventually(lambda: not worker.containers(), 30)

    def eventually(self, condition, seconds=10):
        end = time.time() + seconds
        while not condition():
            self.assertLess(time.time(), end, "kutilgan holat bo'lmadi")
            time.sleep(0.05)

    def job_is_taken(self, stream="judge:jobs"):
        try:
            return self.redis.client.xpending(stream, "workers")["pending"] == 1
        except redis.ResponseError:
            return False  # guruhni worker birinchi o'qishda yaratadi

    def queue_is_empty(self):
        client = self.redis.client
        return client.xlen("judge:jobs") == 0 and client.xpending("judge:jobs", "workers")["pending"] == 0

    def test_killed_worker(self):
        first = self.worker("birinchi")
        job = self.client.submit(GOOD, SLOW)
        self.eventually(self.job_is_taken)
        time.sleep(1)
        first.kill()
        second = self.worker("ikkinchi")
        self.assertEqual(self.client.wait(job)["passed"], 3)
        second.wait_line(job)
        time.sleep(3)
        self.client.poll()
        self.assertEqual([r["id"] for r in self.client.seen], [job])
        self.assertTrue(self.queue_is_empty())
        # O'ldirilgan worker'ning bo'sh turgan ham, ishlayotgan ham konteyneri o'zi yo'qoladi.
        self.eventually(lambda: not first.containers(), 30)

    def test_long_job_is_not_stolen(self):
        self.worker("a")
        loop = self.client.submit("while True:\n    pass", TESTS * 2)
        time.sleep(1)
        self.worker("b")
        self.assertEqual(self.client.wait(loop)["passed"], 0)
        time.sleep(9)
        self.client.poll()
        self.assertEqual(len(self.client.seen), 1)

    def test_container_killed_from_outside(self):
        worker = self.worker()
        # Bo'sh turganlari
        for container in worker.containers():
            stack.docker("kill", container, check=False)
        self.assertEqual(self.client.grade(GOOD, TESTS)[0], 2)
        # Ishlayotgani
        job = self.client.submit(GOOD, SLOW)
        self.eventually(self.job_is_taken)
        time.sleep(1)
        busy = [c for c in worker.containers() if "child.py" in stack.docker("top", c, check=False)]
        self.assertEqual(len(busy), 1)
        stack.docker("kill", busy[0])
        self.assertEqual(self.client.wait(job)["passed"], 3)

    def test_graceful_stop_finishes_the_running_job(self):
        worker = self.worker()
        job = self.client.submit(GOOD, SLOW)
        self.eventually(self.job_is_taken)
        self.assertEqual(worker.stop(), 0)
        self.assertEqual(self.client.wait(job, 1)["passed"], 3)
        self.assertEqual(worker.containers(), set())
        self.assertEqual(self.redis.client.zcard("judge:workers"), 0)

    def test_redis_restart(self):
        """Navbat yo'qoladi (uni backend qayta yuboradi), lekin worker o'zi ulanadi va boshlagan ishini topshiradi."""
        self.worker(JUDGE_CONCURRENCY=2)
        running = self.client.submit(GOOD, SLOW)
        self.eventually(self.job_is_taken)
        self.redis.restart()
        self.assertEqual(self.redis.client.dbsize() <= 2, True)
        self.assertEqual(self.client.wait(running)["passed"], 3)
        self.assertEqual(self.client.grade(GOOD, TESTS)[0], 2)
        self.eventually(self.queue_is_empty)

    def test_redis_down_for_a_while(self):
        self.worker(JUDGE_CONCURRENCY=2)
        running = self.client.submit(GOOD, SLOW)
        self.eventually(self.job_is_taken)
        stack.docker("pause", self.redis.name)
        time.sleep(15)
        stack.docker("unpause", self.redis.name)
        self.assertEqual(self.client.wait(running)["passed"], 3)
        self.assertEqual(self.client.grade(GOOD, TESTS)[0], 2)

    def test_given_up_after_too_many_deliveries(self):
        client = self.redis.client
        client.xgroup_create("judge:jobs", "workers", id="0", mkstream=True)
        job = self.client.submit(GOOD, TESTS)
        entry = client.xrange("judge:jobs")[0][0]
        client.xreadgroup("workers", "arvoh", {"judge:jobs": ">"})
        client.xclaim("judge:jobs", "workers", "arvoh", 0, [entry], idle=9000, retrycount=5)
        self.worker()
        self.assertEqual(self.client.wait(job), {"v": 1, "id": job, "status": "unavailable"})
        self.eventually(self.queue_is_empty)

    def test_bad_and_expired_messages_are_dropped(self):
        client = self.redis.client
        for data in ("", "{", "[]", "{}", '{"v":2,"id":"a"}', '{"v":1}', '{"v":1,"id":"yoq"}', "[" * 5000):
            client.xadd("judge:jobs", {"data": data})
        client.xadd("judge:jobs", {"boshqa": "x"})
        for i, payload in enumerate(("{", "[]", '{"v":1}', '{"v":1,"code":"","tests":[]}', "x" * (5 << 20),
                                     '{"v":1,"code":"","tests":[{"check":1,"output":""}]}',
                                     json.dumps({"v": 1, "code": "", "tests": [{"check": "", "output": ""}] * 51}))):
            client.set(f"judge:job:{i}", payload)
            client.xadd("judge:jobs", {"data": json.dumps({"v": 1, "id": str(i)})})
        expired = self.client.submit(GOOD, TESTS, ttl_ms=1)
        time.sleep(0.05)
        worker = self.worker()
        self.assertEqual(self.client.grade(GOOD, TESTS)[0], 2)
        self.assertNotIn(expired, self.client.results)
        self.assertEqual(len(self.client.seen), 1)
        self.assertTrue(self.queue_is_empty())
        self.assertEqual(worker.stop(), 0)

    def test_code_and_checks_do_not_stay_or_leak(self):
        worker = self.worker(JUDGE_LOG_LEVEL="DEBUG")
        _, job = self.client.grade("class A:\n    x = 'KODSIRI'", [("print(A.x, 'TESTSIRI')", "KODSIRI JAVOBSIRI")])
        worker.wait_line(job)
        self.assertEqual(self.redis.client.get(f"judge:job:{job}"), "")
        self.assertGreater(self.redis.client.pttl(f"judge:job:{job}"), 0)
        self.assertTrue(self.queue_is_empty())
        everything = "\n".join(worker.lines) + json.dumps(self.client.seen)
        for secret in ("KODSIRI", "TESTSIRI", "JAVOBSIRI"):
            self.assertNotIn(secret, everything)

    def test_submissions_carry_no_detail(self):
        """Tafsilotni faqat judge:checks oqimi beradi: javobning o'zida so'ralsa ham qaytmaydi va logga tushmaydi."""
        worker = self.worker(JUDGE_LOG_LEVEL="DEBUG")
        code = "print('CHIQISHSIRI')\nraise ValueError('XATOSIRI')"
        job = str(uuid.uuid4())
        payload = {"v": 1, "code": code, "detail": True, "tests": [{"check": "print('TESTSIRI')", "output": "1"}]}
        self.redis.client.set(f"judge:job:{job}", json.dumps(payload), px=60_000)
        self.redis.client.xadd("judge:jobs", {"data": json.dumps({"v": 1, "id": job, "detail": True})})
        self.assertEqual(self.client.wait(job), {"v": 1, "id": job, "status": "graded", "passed": 0, "total": 1})

        self.assertEqual(self.client.check(code, [("print('TESTSIRI')", "KUTILGANSIRI")]),
                         [("ERROR", "ValueError: XATOSIRI")])
        worker.wait_line(self.client.seen[-1]["id"])
        for secret in ("CHIQISHSIRI", "XATOSIRI", "TESTSIRI", "KUTILGANSIRI"):
            self.assertNotIn(secret, "\n".join(worker.lines))
        self.assertEqual(self.redis.client.xlen("judge:checks"), 0)

    def test_submissions_go_before_checks(self):
        nap = [("import time\ntime.sleep(0.3)\nprint(A.x)", "1")]
        first = self.client.submit(GOOD, nap)
        checks = [self.client.submit(GOOD, nap, stream="judge:checks") for _ in range(2)]
        submissions = [self.client.submit(GOOD, nap) for _ in range(4)]
        self.worker()
        for job in (first, *submissions, *checks):
            self.client.wait(job)
        self.assertEqual([r["id"] for r in self.client.seen], [first, *submissions, *checks])

    def test_checks_leave_room_for_submissions(self):
        """Sekin yechimlar o'rinlarning choragidan oshmaydi, javob ularni kutib qolmaydi."""
        self.worker(JUDGE_CONCURRENCY=4)
        loops = [self.client.submit("while True:\n    pass", TESTS, stream="judge:checks") for _ in range(3)]
        self.eventually(lambda: self.job_is_taken("judge:checks"))
        started = time.time()
        for job in [self.client.submit(GOOD, TESTS) for _ in range(6)]:
            self.assertEqual(self.client.wait(job)["passed"], 2)
        self.assertLess(time.time() - started, 5)
        self.assertTrue(self.job_is_taken("judge:checks"))
        for job in loops:
            self.assertEqual([t["reason"] for t in self.client.wait(job)["tests"]], ["TIMEOUT"] * 2)

    def test_check_of_a_killed_worker_is_retried_while_it_is_wanted(self):
        first = self.worker("birinchi")
        job = self.client.submit(GOOD, SLOW, stream="judge:checks")
        expired = self.client.submit(GOOD, TESTS, ttl_ms=1_000, stream="judge:checks")
        self.eventually(lambda: self.job_is_taken("judge:checks"))
        first.kill()
        # Yangi yozuvni worker darhol oladi: muddat tugamay yonsa, uni haqli ravishda tekshiradi.
        self.eventually(lambda: not self.redis.client.exists(f"judge:job:{expired}"))
        self.worker("ikkinchi")
        self.assertEqual(self.client.wait(job)["passed"], 3)
        self.eventually(lambda: self.redis.client.xlen("judge:checks") == 0)
        self.assertNotIn(expired, self.client.results)

    def test_heartbeat(self):
        worker = self.worker()
        client = self.redis.client
        self.eventually(lambda: client.zscore("judge:workers", worker.name))
        age = client.time()[0] - client.zscore("judge:workers", worker.name) / 1000
        self.assertLess(age, 4)


if __name__ == "__main__":
    unittest.main()
