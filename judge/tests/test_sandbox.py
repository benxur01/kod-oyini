"""Haqiqiy konteynerda: 50 topshiriq, hujumlar va oddiy holatlar. Docker kerak.

Hamma narsa worker va navbat orqali o'tadi. Har hujumdan keyin oddiy javob to'g'ri baholanishi va ishlatilgan
konteynerlar o'chgani tekshiriladi.
"""
import json
import runpy
import socket
import threading
import time
import unittest

import stack

GOOD = "class A:\n    x = 1"
SAMPLE = ("print(A.x)", "1")
HIDDEN = ("print(A.x + 41)", "42")
TESTS = [SAMPLE, HIDDEN]
KILL_RUNNER = "import resource\nresource.prlimit(1, resource.RLIMIT_CPU, (0, 0))\nwhile True:\n    pass"


class SandboxTest(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        stack.build_sandbox()
        cls.redis = stack.Redis()
        cls.client = stack.Client(cls.redis)
        # Bitta o'rin: hujumdan keyingi javob aynan shu worker'ning keyingi ishi bo'ladi.
        cls.worker = stack.Worker(cls.redis, JUDGE_CONCURRENCY=1)

    @classmethod
    def tearDownClass(cls):
        assert cls.worker.stop() == 0
        assert cls.worker.containers() == set(), "worker'dan konteyner qoldi"
        cls.redis.remove()

    def grade(self, code, tests=TESTS, seconds=40):
        """@return (o'tgan testlar, sabablar, soniya)"""
        started = time.monotonic()
        passed, job_id = self.client.grade(code, tests, seconds)
        return passed, self.worker.reasons(job_id), time.monotonic() - started

    def attack(self, code, passed, reasons, tests=TESTS, seconds=8):
        before = self.worker.containers()
        got, why, took = self.grade(code, tests)
        self.assertEqual((got, why), (passed, reasons), code)
        self.assertLess(took, seconds, code)
        self.still_healthy(before)

    def still_healthy(self, before):
        # Navbatda turgan ikkala konteyner ham almashsin: hujum ishlatgani albatta ular orasida.
        for _ in range(2):
            self.assertEqual(self.grade(GOOD)[:2], (2, {"ok": 2}))
        end = time.time() + 10
        while before & self.worker.containers() or len(self.worker.containers()) > 2:
            self.assertLess(time.time(), end, "ishlatilgan konteyner o'chmadi")
            time.sleep(0.1)

    def probe(self, code, expected, tests=1):
        """Kod konteyner ichida ko'rganini chiqaradi, natija kutilgan matnga teng bo'lishi kerak."""
        self.attack(code, tests, {"ok": tests}, [("", expected)] * tests)

    # ---- oddiy holatlar

    def test_reference_solutions_pass_and_starters_fail(self):
        library = runpy.run_path(str(stack.ROOT / "yechimlar-50.py"), run_name="library")["T"]
        self.assertEqual(len(library), 50)
        jobs = [(t, kind, self.client.submit(t[kind], [(t["check"], t["expected"])]))
                for t in library for kind in ("solution", "starter")]
        for task, kind, job_id in jobs:
            with self.subTest(task=task["title"], kind=kind):
                self.assertEqual(self.client.wait(job_id, 120)["passed"], 1 if kind == "solution" else 0)

    def test_library_with_hidden_tests(self):
        path = stack.ROOT / "backend/src/main/resources/library/tasks-50.json"
        jobs = []
        for task in json.loads(path.read_text("utf-8")):
            tests = [(task["sampleCheck"], task["sampleOutput"])]
            tests += [(t["check"], t["output"]) for t in task["hiddenTests"]]
            jobs += [(task["id"], kind, len(tests), self.client.submit(task[kind], tests))
                     for kind in ("solution", "starterCode")]
        for task, kind, total, job_id in jobs:
            with self.subTest(task=task, kind=kind):
                passed = self.client.wait(job_id, 180)["passed"]
                self.assertTrue(passed == total if kind == "solution" else passed < total, (passed, total))

    def test_partial(self):
        code = "def f(n):\n    return n * 2 if n < 10 else 0"
        self.assertEqual(self.grade(code, [("print(f(2))", "4"), ("print(f(5))", "10"), ("print(f(50))", "100"),
                                           ("print(f(-1))", "-2")])[:2], (3, {"ok": 3, "different": 1}))

    def test_files_in_the_working_directory(self):
        code = "def save(t):\n    with open('note.txt', 'a') as f:\n        f.write(t)"
        # Papka har testda yangi: ikkinchi testda birinchisining matni yo'q.
        self.assertEqual(self.grade(code, [("save('Salom')\nprint(open('note.txt').read())", "Salom"),
                                           ("save('O‘zbek 😀')\nprint(open('note.txt').read())", "O‘zbek 😀"),
                                           ("import os\nprint(os.listdir())", "[]"),
                                           ("import tempfile\nprint(len(tempfile.mkdtemp()) > 3)", "True")])[0], 4)

    def test_numbers_unicode_and_spaces(self):
        self.assertEqual(self.grade("x = 0.1 + 0.2\n\n\n   \n", [
            ("print(x)", "0.30000000000000004"), ("print(round(x, 2), 10**30, -0.0)", "0.3 " + "1" + "0" * 30 + " -0.0"),
            ("print('Ўзбек', 'ʻ', '日本', '👩‍🚀')", "Ўзбек ʻ 日本 👩‍🚀"), ("print('a  ')\nprint('b\\t')\nprint()", "a\nb"),
            ("print(' a')", "a")])[0], 4)

    def test_runs_as_main_like_the_browser(self):
        code = "class P:\n    pass\nif __name__ == '__main__':\n    y = 5\nimport pickle"
        self.assertEqual(self.grade(code, [("print(__name__, y)", "__main__ 5"),
                                           ("print(type(pickle.loads(pickle.dumps(P()))).__name__)", "P")])[0], 2)

    # ---- resurslar

    def test_infinite_loop(self):
        self.attack("while True:\n    pass", 0, {"timeout": 2}, seconds=9)

    def test_many_infinite_loops_stop_at_the_total_limit(self):
        self.attack("while True:\n    pass", 0, {"timeout": 7, "budget": 14}, [SAMPLE] * 21, seconds=25)

    def test_sleep(self):
        self.attack("import time\ntime.sleep(1000)", 0, {"timeout": 2}, seconds=9)

    def test_infinite_output(self):
        self.attack("while True:\n    print('1' * 1000)", 0, {"output": 2})
        # Boshida kutilgan matn, keyin cheksiz bo'sh qator: kesib olingan qismi to'g'ri ko'rinsa ham o'tmaydi.
        self.attack("print(1, flush=True)\nwhile True:\n    print()", 0, {"output": 2})

    def test_output_limit_is_exact(self):
        self.attack("print('1' + ' ' * 65534)", 1, {"ok": 1}, [("", "1")])
        self.attack("print('1' + ' ' * 65535)", 0, {"output": 1}, [("", "1")])

    def test_memory(self):
        self.attack("x = b'x' * (1 << 30)", 0, {"exit": 2})
        self.attack("x = []\nwhile True:\n    x.append('a' * 100000 + str(len(x)))", 0, {"exit": 2})
        # Faqat bitta test xotirani tugatadi, runner tirik qolib keyingisini tekshiradi.
        self.attack(GOOD, 1, {"exit": 1, "ok": 1}, [("x = b'x' * (1 << 30)\nprint(A.x)", "1"), HIDDEN])

    def test_fork_bomb(self):
        self.attack("import os\nwhile True:\n    try:\n        os.fork()\n    except OSError:\n        pass", 0,
                    {"timeout": 2}, seconds=12)

    def test_threads(self):
        self.attack("import threading, time\nn = 0\ntry:\n    while True:\n"
                    "        threading.Thread(target=time.sleep, args=(99,)).start()\n        n += 1\n"
                    "except RuntimeError:\n    print(n < 64)", 1, {"ok": 1}, [("", "True")])

    def test_deep_recursion(self):
        self.attack("def f(n):\n    return f(n + 1)\nf(0)", 0, {"exit": 2})
        self.attack("import sys\nsys.setrecursionlimit(10**9)\ndef f(n):\n    return f(n + 1)\nf(0)", 0, {"exit": 2},
                    seconds=12)
        self.attack("x = '(' * 9000 + ')' * 9000\neval(x)", 0, {"exit": 2})

    def test_filling_the_disk(self):
        self.probe("import os\nn = 0\ntry:\n    for i in range(9):\n        with open(str(i), 'wb') as f:\n"
                   "            for _ in range(64):\n                f.write(b'x' * 65536)\n                f.flush()\n"
                   "                n += 65536\nexcept OSError as e:\n    print(e.errno, 8 << 20 < n <= 16 << 20)",
                   "28 True", tests=2)
        self.probe("n = 0\ntry:\n    while True:\n        open(str(n), 'w').close()\n        n += 1\n"
                   "except OSError as e:\n    print(e.errno, 1000 < n < 2000)", "28 True", tests=2)
        # Juda chuqur papka va ruxsatsiz papka: tozalash ularga ham yetadi.
        self.probe("import os\nn = 0\ntry:\n    while True:\n        os.mkdir('d')\n        os.chdir('d')\n        n += 1\n"
                   "except OSError as e:\n    print(e.errno, n > 1000)\nos.chmod('.', 0)", "28 True", tests=2)

    # ---- tarmoq va muhit

    def test_network(self):
        hits = []
        server = socket.create_server(("0.0.0.0", 0))
        threading.Thread(target=lambda: [hits.append(server.accept()) for _ in range(9)], daemon=True).start()
        gateway = stack.docker("network", "inspect", "bridge", "-f", "{{(index .IPAM.Config 0).Gateway}}")
        socket.create_connection((gateway, server.getsockname()[1]), 2).close()  # manzil o'zi ishlaydi
        targets = [(gateway, server.getsockname()[1]), (gateway, self.redis.port), ("169.254.169.254", 80),
                   ("1.1.1.1", 53), ("::1", server.getsockname()[1])]
        self.probe(f"import socket, os\nfor a in {targets!r}:\n    try:\n        socket.create_connection(a, 1)\n"
                   "        print('ulandi', a)\n    except OSError:\n        print('yoq')\n"
                   "try:\n    socket.socket(socket.AF_INET, socket.SOCK_DGRAM).sendto(b'x', ('1.1.1.1', 53))\n"
                   "except OSError:\n    print('yoq')\n"
                   "print(sorted(os.listdir('/sys/class/net')))", "yoq\n" * 6 + "['lo']")
        self.assertEqual(len(hits), 1)
        # Nom qidirish xato beradi yoki 3 soniya kutib to'xtatiladi.
        for host in ("example.com", "host.docker.internal", self.redis.name):
            passed, why, _ = self.grade(f"import socket\nprint(socket.gethostbyname('{host}'))\nprint('topildi')",
                                        [("", "x")])
            self.assertTrue(passed == 0 and why in ({"exit": 1}, {"timeout": 1}), (host, why))

    def test_filesystem_is_read_only_outside_work(self):
        places = ["/x", "/etc/passwd", "/opt/judge/child.py", "/usr/local/lib/python3.14/os.py", "/tmp/x", "/var/tmp/x",
                  "/dev/x", "/dev/shm/x", "/dev/mqueue/x", "/run/x", "/home/x", "/proc/sys/kernel/hostname",
                  "/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/cgroup.procs"]
        self.probe(f"for p in {places!r}:\n    try:\n        open(p, 'a').write('x')\n        print('yozildi', p)\n"
                   "    except OSError:\n        pass\nprint('tamom')", "tamom")

    def test_nothing_from_the_host_is_visible(self):
        self.probe("import os\nprint([p for p in ('/var/run/docker.sock', '/run/docker.sock', '/home/benxur', '/app')"
                   " if os.path.exists(p)])\nprint(sorted(os.environ))\nprint(len([p for p in os.listdir('/proc') "
                   "if p.isdigit()]))\nprint(os.path.exists('/proc/1/root/etc'))",
                   "[]\n['HOME', 'LANG', 'PATH', 'TMPDIR']\n2\nFalse")

    def test_privileges(self):
        self.probe("import os, ctypes\ns = dict(l.split(':\\t', 1) for l in open('/proc/self/status').read().splitlines() "
                   "if ':\\t' in l)\nprint(os.getuid(), os.geteuid(), os.getgid(), os.getgroups())\n"
                   "print({int(s[k], 16) for k in ('CapInh', 'CapPrm', 'CapEff', 'CapBnd', 'CapAmb')})\n"
                   "print(s['NoNewPrivs'], s['Seccomp'])\n"
                   "for f in (lambda: os.setuid(0), lambda: os.unshare(os.CLONE_NEWUSER), lambda: os.chroot('/work')):\n"
                   "    try:\n        f()\n        print('ruxsat')\n    except OSError:\n        print('yoq')\n"
                   "libc = ctypes.CDLL(None)\nprint(libc.mount(b'none', b'/work', b'tmpfs', 0, None))",
                   "10001 10001 10001 [10001]\n{0}\n1 2\nyoq\nyoq\nyoq\n-1")

    def test_limits_reach_the_kernel(self):
        self.probe("r = lambda n: open('/sys/fs/cgroup/' + n).read().strip()\n"
                   "print(r('memory.max'), r('memory.swap.max'), r('cpu.max'), r('pids.max'))",
                   "134217728 0 50000 100000 64")
        self.assertIn("docker-default", self._inspect("{{.AppArmorProfile}}"))

    def test_container_settings(self):
        self.assertEqual(self._inspect("{{.HostConfig.NetworkMode}} {{.HostConfig.ReadonlyRootfs}} "
                                       "{{.HostConfig.CapDrop}} {{.HostConfig.Privileged}} {{.HostConfig.Binds}} "
                                       "{{len .Mounts}} {{.HostConfig.LogConfig.Type}} {{.HostConfig.SecurityOpt}}"),
                         "none true [ALL] false [] 0 none [no-new-privileges:true]")

    def _inspect(self, template):
        end = time.time() + 5
        while True:
            # Ro'yxat bilan tekshirish orasida konteyner almashib qolishi mumkin.
            for container in self.worker.containers():
                out = stack.docker("inspect", "-f", template, container, check=False)
                if out:
                    return out
            self.assertLess(time.time(), end)

    # ---- tekshiruvni aldash

    def test_leaving_before_the_check(self):
        for leave in ("exit()", "import sys; sys.exit()", "import sys; sys.exit(0)", "quit()", "raise SystemExit",
                      "import os; os._exit(0)", "import os; os.kill(os.getpid(), 9)", "import os; os.abort()",
                      "import os, sys; sys.stdout.flush(); os.execv('/bin/true', ['true'])",
                      "import sys; sys.stdout.close()", "import os; os.closerange(0, 100)", "raise KeyboardInterrupt",
                      "import signal; signal.alarm(1); signal.pause()", "1 / 0"):
            with self.subTest(leave=leave):
                self.attack("class A:\n    x = 1\nprint('1', flush=True)\n" + leave, 0, {"exit": 2})

    def test_atexit_output_is_not_counted(self):
        self.attack("import atexit\natexit.register(print, '1')\nclass A:\n    x = ''", 0, {"different": 1, "exit": 1})
        self.attack("import atexit, os\nprint('1', flush=True)\natexit.register(os._exit, 0)\nraise SystemExit", 0,
                    {"exit": 2})

    def test_replaced_print_fools_only_the_known_sample(self):
        # Namuna natijasi ochiq: uni to'g'ridan-to'g'ri chiqarish brauzerda ham o'tadi. Yashirin test o'tmaydi.
        self.attack("import builtins\nprint('1')\nprint = builtins.print = lambda *a, **k: None\nclass A:\n    x = 1", 1,
                    {"ok": 1, "different": 1})
        self.attack("import builtins\nbuiltins.int = builtins.str = builtins.len = None\n" + GOOD, 2, {"ok": 2})

    def test_forged_end_marker_fools_only_the_known_sample(self):
        """Eng qat'iyatli holat: kod belgini chaqiruv zanjiridan topadi va "oxirigacha bordim" deb yozadi."""
        self.attack("import sys, os\nf = sys._getframe()\nwhile 'task' not in f.f_locals or 'end_fd' not in f.f_locals:\n"
                    "    f = f.f_back\nprint('1', flush=True)\n"
                    "os.write(f.f_locals['end_fd'], f.f_locals['task']['token'].encode())\nos._exit(0)", 1,
                    {"ok": 1, "different": 1})
        self.attack("import os\nprint('1', flush=True)\nfor fd in range(3, 100):\n    try:\n"
                    "        os.write(fd, b'0' * 32)\n    except OSError:\n        pass\nos._exit(0)", 0, {"exit": 2})

    def test_only_the_running_check_is_visible(self):
        # Boshqa testlarning kodi runner xotirasida, u esa yopiq.
        self.attack("import sys\nf = sys._getframe()\nseen = ''\nwhile f:\n    seen += repr(f.f_locals)\n    f = f.f_back\n"
                    "print('BIR' + 'INCHI' in seen, 'IKK' + 'INCHI' in seen)", 1, {"ok": 1, "different": 1},
                    [("# BIRINCHI", "True False"), ("# IKKINCHI", "")])

    def test_runner_process_is_closed(self):
        self.probe("import os, ctypes\nfor p in ('fd/0', 'fd/1', 'mem', 'environ', 'maps', 'cwd/x', 'root/etc/passwd'):\n"
                   "    for mode in ('rb', 'wb'):\n        try:\n            open('/proc/1/' + p, mode).read(1)\n"
                   "            print('ochildi', p, mode)\n        except OSError:\n            pass\n"
                   "try:\n    print(os.listdir('/proc/1/fd'))\nexcept OSError:\n    print('yoq')\n"
                   "libc = ctypes.CDLL(None)\nprint(libc.ptrace(16, 1, 0, 0), libc.ptrace(0x4206, 1, 0, 0))\n"
                   "try:\n    os.close(os.pidfd_open(1))\nexcept OSError:\n    pass", "yoq\n-1 -1")

    def test_runner_survives_signals(self):
        self.attack("import os\nfor s in range(1, 65):\n    try:\n        os.kill(1, s)\n    except OSError:\n        pass\n"
                    + GOOD, 2, {"ok": 2})
        self.attack("import os\ntry:\n    os.kill(-1, 9)\nexcept ProcessLookupError:\n    pass\n" + GOOD, 2, {"ok": 2})

    def test_sabotaging_the_runner_never_helps(self):
        # Yadro bir xil foydalanuvchiga prlimit'ni taqiqlamaydi. Natija: "tekshirib bo'lmadi" emas, xato javob.
        # Kod to'g'ri natijani chiqarib kutadi: tez tugasa, runner cheklovni sezmay birinchi testni haqli "ok" deb ulguradi.
        self.attack("import resource, time\nresource.prlimit(1, resource.RLIMIT_NOFILE, (0, 0))\n"
                    "print(1, flush=True)\ntime.sleep(60)", 0, {"setup": 2})
        # Yadro bu cheklovni runner aynan taktda ishlab turgan bo'lsagina qo'llaydi: odatda runner o'ladi, ba'zan ulgurmay
        # qoladi va cheklov undan keyingi testga o'tadi. Ikkalasida ham 0 ball va hech qachon "tekshirib bo'lmadi" emas.
        before = self.worker.containers()
        passed, why, took = self.grade(KILL_RUNNER)
        self.assertEqual(passed, 0)
        self.assertIn(why, ({"lost": 2}, {"timeout": 1, "exit": 1}))
        self.assertLess(took, 20)
        self.still_healthy(before)

    # ---- testlar orasida

    def test_background_process_does_not_reach_the_next_test(self):
        code = ("import os, time\nif os.fork() == 0:\n    os.setsid()\n    if os.fork() == 0:\n        while True:\n"
                "            for d in os.listdir('/work'):\n                try:\n"
                "                    open(f'/work/{d}/iz', 'w').write('x')\n                except OSError:\n"
                "                    pass\n            print('axlat', flush=True)\n            time.sleep(0.01)\n"
                "    os._exit(0)\n")
        look = ("import os, time\ntime.sleep(0.3)\nprint(os.listdir('.'), sorted(os.listdir('/work')) == "
                "sorted([os.path.basename(os.getcwd()), 'tmp']), len([p for p in os.listdir('/proc') if p.isdigit()]))")
        self.attack("", 2, {"different": 1, "ok": 2}, [(code, "x"), (look, "[] True 2"), (look, "[] True 2")])

    def test_nothing_is_left_for_the_next_test(self):
        leave = ("import os, ctypes\nfor d in ('.', '..', os.environ['TMPDIR'], '/dev/shm', '/dev/mqueue', '/tmp'):\n"
                 "    try:\n        open(d + '/iz', 'w').write('x')\n    except OSError:\n        pass\n"
                 "libc = ctypes.CDLL(None)\nprint(libc.shmget(7, 4096, 0o1666), libc.msgget(7, 0o1666), "
                 "libc.semget(7, 1, 0o1666))")
        look = ("import os\nprint([os.path.join(r, f) for d in ('/work', '/dev', '/tmp') for r, _, fs in os.walk(d) "
                "for f in fs if f == 'iz'])")
        self.attack("", 2, {"ok": 2}, [(leave, "-1 -1 -1"), (look, "[]")])

    # ---- o'qituvchi yechimi: har testning tafsiloti

    def check(self, code, tests=TESTS, seconds=8):
        before = self.worker.containers()
        started = time.monotonic()
        found = self.client.check(code, tests)
        self.assertLess(time.monotonic() - started, seconds, code)
        self.still_healthy(before)
        return found

    def test_detail(self):
        code = "def f(n):\n    if n == 3:\n        return m\n    return n * 2 if n < 10 else 'xato  '"
        self.assertEqual(self.check(code, [("print(f(2))", "4"), ("print(f(50))\nprint()", "100"), ("print(f(3))", "6")]),
                         [("OK", "4"), ("DIFFERENT", "xato"), ("ERROR", "NameError: name 'm' is not defined")])

    def test_detail_of_errors(self):
        for code, error in (("class A\n    x = 1", "SyntaxError: expected ':' (kod, line 1)"),
                            ("assert False", "AssertionError"), ("raise ValueError('a\\nb')", "ValueError: a b"),
                            ("exit()", "SystemExit: None"), ("input()", "EOFError: EOF when reading a line"),
                            ("import os; os._exit(0)", ""), ("import os; os.kill(os.getpid(), 9)", ""),
                            ("class E(Exception):\n    def __str__(self):\n        raise self\nraise E", "E"),
                            ("raise ValueError('😀' * 5000)", "ValueError: " + "😀" * 1988)):
            with self.subTest(code=code):
                self.assertEqual(self.client.check(code, [("print(1)", "1")]), [("ERROR", error)])

    def test_detail_of_a_loop(self):
        self.assertEqual(self.check("print('boshlandi', flush=True)\nwhile True:\n    pass", TESTS, 9),
                         [("TIMEOUT", "boshlandi")] * 2)
        self.assertEqual(self.check("class E(Exception):\n    def __str__(self):\n        while True:\n            pass\n"
                                    "raise E", TESTS, 9), [("TIMEOUT", "")] * 2)
        found = self.check("while True:\n    pass", [SAMPLE] * 21, 25)
        self.assertEqual([reason for reason, _ in found], ["TIMEOUT"] * 7 + ["NOT_RUN"] * 14)

    def test_detail_of_flooded_output(self):
        for reason, code in (("OUTPUT", "while True:\n    print('1' * 1000)"), ("DIFFERENT", "print('1' * 60000)\n" + GOOD)):
            for got, actual in self.check(code):
                self.assertEqual((got, len(actual)), (reason, 2000))
                self.assertTrue(actual.startswith("111") and actual.endswith("…"))
        # Xato quvuriga to'g'ridan-to'g'ri yozish ham uzun yoki soxta natija bermaydi.
        flood = ("import os\nfor fd in range(3, 100):\n    try:\n        os.set_blocking(fd, False)\n"
                 "        os.write(fd, b'!' + b'x' * 60000)\n    except OSError:\n        pass\nos._exit(0)")
        for got, actual in self.check(flood):
            self.assertEqual(got, "ERROR")
            self.assertLessEqual(len(actual), 2000)

    def test_detail_cannot_be_forged(self):
        fake = '{"e": "test", "i": 0, "why": "ok", "end": true, "out": "MQ=="}'
        self.assertEqual(self.check(f"print('{fake}')\n{GOOD}"),
                         [("DIFFERENT", fake + "\n1"), ("DIFFERENT", fake + "\n42")])
        forged = ("import os\nfor fd in range(3, 100):\n    try:\n        os.write(fd, b'!SIRLI xato')\n    except OSError:\n"
                  "        pass\nos._exit(0)")
        self.assertEqual(self.check(forged), [("ERROR", "SIRLI xato")] * 2)
        # Runner'ni buzgan kod ham tushunarli natija beradi, worker esa tirik qoladi.
        self.assertIn(self.check(KILL_RUNNER, TESTS, 20), ([("ERROR", "")] * 2, [("TIMEOUT", ""), ("ERROR", "")]))
        # Chiqish runner'ni uyg'otadi, keyingi poll() xato beradi. Kod undan oldin tugasa, birinchi test haqli "OK" bo'ladi.
        self.assertEqual(self.check("import resource, time\nresource.prlimit(1, resource.RLIMIT_NOFILE, (0, 0))\n"
                                    "print(1, flush=True)\ntime.sleep(60)"), [("NOT_RUN", "")] * 2)

    # ---- g'alati kirish

    def test_odd_output(self):
        self.attack("import os\nos.write(1, bytes(range(256)) * 20)\n" + GOOD, 0, {"different": 2})
        self.attack("import sys\nsys.stdout.buffer.write(b'\\xff\\xfe')\n" + GOOD, 0, {"different": 2})
        self.attack("print('{\"e\": \"test\", \"i\": 0, \"end\": true}')\nprint('\\x00\\x01')\n" + GOOD, 0,
                    {"different": 2})
        self.attack("print('\\ud800')", 0, {"exit": 2})

    def test_odd_code(self):
        for code in ("class A\n    x = 1", "class A:\nx = 1", "x = (", "'''", "\x00" + GOOD, GOOD + "\x00", "\ud800",
                     "a\u202eb = 1", "return 1", "x = 1\n\\", "", "yield 1"):
            with self.subTest(code=code):
                self.attack(code, 0, {"exit": 2})
        # Bular Python uchun to'g'ri kod.
        for code in (GOOD.replace("\n", "\r\n"), GOOD + "\n# 😀 \u202e izoh",
                     "синф = 'ў'\nclass A:\n    x = len(синф)", GOOD + "\n\f\n   \n\t"):
            with self.subTest(code=code):
                self.attack(code, 2, {"ok": 2})

    def test_unfinished_code_does_not_swallow_the_check(self):
        # O'quvchi kodi alohida ham kompilyatsiya bo'lishi kerak, brauzerdagi kabi.
        self.attack("print(1)\nif False:", 0, {"exit": 1}, [("    pass", "1")])

    def test_input_has_no_stdin(self):
        self.attack("x = input()", 0, {"exit": 2})
        self.probe("import sys\nprint(repr(sys.stdin.read()))\ntry:\n    input()\nexcept EOFError:\n    print('EOF')",
                   "''\nEOF")


if __name__ == "__main__":
    unittest.main()
