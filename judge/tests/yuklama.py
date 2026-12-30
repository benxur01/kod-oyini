#!/usr/bin/env python3
"""Yuklama: N ta javob birdaniga (to'g'ri, xato, cheksiz sikl), har birida 4 ta test.

  python judge/tests/yuklama.py --cpuset 0-7 --repeat 2
"""
import argparse
import pathlib
import runpy
import statistics
import time

import stack

args = argparse.ArgumentParser()
args.add_argument("--count", type=int, default=150)
args.add_argument("--cpuset", default="", help="sinov konteynerlari shu yadrolarda ishlaydi")
args.add_argument("--concurrency", type=int, default=0, help="0: worker o'zi tanlaydi")
args.add_argument("--loops", type=int, default=5, help="cheksiz sikllar, foizda")
args.add_argument("--repeat", type=int, default=2)
args = args.parse_args()


def cpu(service):
    try:
        stat = pathlib.Path(f"/sys/fs/cgroup/system.slice/{service}/cpu.stat").read_text()
    except OSError:
        return 0
    return int(stat.split()[1]) / 1e6


def daemons():
    return cpu("docker.service") + cpu("containerd.service")


def busy():
    fields = [int(x) for x in open("/proc/stat").readline().split()[1:9]]
    return (sum(fields) - fields[3] - fields[4]) / 100


library = runpy.run_path(str(stack.ROOT / "yechimlar-50.py"), run_name="library")["T"]
jobs = []
for i in range(args.count):
    task = library[i % len(library)]
    if i * args.loops % 100 < args.loops:
        code, expected = "while True:\n    pass", 0
    elif i % 3 == 2:
        code, expected = task["starter"], 0
    else:
        code, expected = task["solution"], 4
    jobs.append((code, [(task["check"], task["expected"])] * 4, expected))

stack.build_sandbox()
server = stack.Redis()
worker = stack.Worker(server, JUDGE_CPUSET=args.cpuset, JUDGE_CONCURRENCY=args.concurrency)
print(worker.lines[-1].split("MainThread ")[1], "| yadrolar:", args.cpuset or "hammasi")
client = stack.Client(server)
for attempt in range(args.repeat):
    # Konteynerlar oldindan tayyor turgan holat: dars paytidagi kabi.
    time.sleep(8)
    engine, total, started = daemons(), busy(), time.time()
    sent = {client.submit(code, tests): expected for code, tests, expected in jobs}
    end = started + 120
    while not sent.keys() <= client.results.keys():
        assert time.time() < end, "120 soniyada tugamadi"
        client.poll(50)
    took = sorted(client.results[i][0] - started for i in sent)
    wrong = [i for i, expected in sent.items() if client.results[i][1].get("passed") != expected]
    loops = sum("while True" in code for code, _, _ in jobs)
    cut = statistics.quantiles(took, n=100, method="inclusive")
    print(f"{attempt + 1}-marta: {len(sent)} javob ({loops} cheksiz), p50 {cut[49]:.1f} s, p95 {cut[94]:.1f} s, "
          f"max {took[-1]:.1f} s, noto'g'ri baho {len(wrong)}, band yadro o'rtacha {(busy() - total) / took[-1]:.1f} "
          f"(shundan dockerd+containerd {(daemons() - engine) / took[-1]:.1f})", flush=True)
    assert not wrong, wrong[:5]
worker.stop()
assert not worker.containers()
