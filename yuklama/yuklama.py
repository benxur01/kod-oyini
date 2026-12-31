#!/usr/bin/env python3
"""Yuklama va uzilishlar sinovi: bir vaqtda bir nechta to'liq o'yin. Batafsil: yuklama/README.md

  yuklama/boshla.sh                                  5 xona x 30 o'quvchi, hamma uzilishlar bilan
  yuklama/boshla.sh --uzilishlar yoq --xonalar 10
  yuklama/boshla.sh --zarba                          hamma javob birdaniga
  yuklama/boshla.sh --davomiylik 30                  30 daqiqa ketma-ket o'yinlar
"""
import argparse
import asyncio
import collections
import json
import multiprocessing
import os
import pathlib
import pickle
import queue
import random
import re
import signal
import subprocess
import sys
import threading
import time
import types

import hisob
import javoblar
import kuzatuv
import muhit

HERE = pathlib.Path(__file__).resolve().parent
KINDS = ("tarmoq", "kech", "oqituvchi", "tekshiruvchi", "redis", "backend")
ROOMS_PER_PROCESS = 5
TARGET_SCREEN, TARGET_GRADING = 1.0, 30.0


def arguments():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add = parser.add_argument
    add("--xonalar", type=int, default=5)
    add("--oquvchilar", type=int, default=30, help="har xonada")
    add("--savollar", type=int, default=6)
    add("--testlar", type=int, default=1, help="shulardan nechtasi test savoli (4-savoldan boshlab), qolgani kod")
    add("--vaqt", type=int, default=25, help="har savolga soniya, kamida 20")
    add("--kirish", type=float, default=20, help="hamma o'quvchi shuncha soniyada kiradi")
    add("--uzilishlar", default="hammasi", help=f"hammasi, yoq yoki vergul bilan: {','.join(KINDS)}")
    add("--zarba", action="store_true", help="hamma xonada hamma o'quvchi bir vaqtda yuboradi (uzilishlarsiz)")
    add("--davomiylik", type=float, default=0, help="shuncha daqiqa ketma-ket o'yinlar")
    add("--qayta", type=int, default=1, help="sinovni shuncha marta takrorlash")
    add("--urug", type=int, default=None, help="tasodif urug'i: bir xil son bir xil ssenariy")
    add("--yadrolar", default=None, help="shu dasturning o'zi ishlaydigan yadrolar (odatda 8-9, 10 dan ko'p xonada 8-11)")
    add("--saqla", action="store_true", help="oxirida muhit o'chirilmasin")
    add("--tahlil", metavar="FAYL", help="saqlangan natija/oxirgi.pickle dan hisobotni qayta chiqarish")
    config = vars(parser.parse_args())
    chosen = {"hammasi": KINDS, "yoq": ()}.get(config["uzilishlar"]) if config["uzilishlar"] in ("hammasi", "yoq") \
        else tuple(config["uzilishlar"].split(","))
    if set(chosen) - set(KINDS):
        parser.error(f"noma'lum uzilish: {set(chosen) - set(KINDS)}")
    if not 0 <= config["testlar"] <= config["savollar"]:
        parser.error("--testlar 0 dan --savollar gacha bo'lsin")
    config["uzilishlar"] = () if config["zarba"] else chosen
    return config


# --- Alohida jarayon: bir nechta xona ---

def play_rooms(config, numbers, events, barrier, until):
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    asyncio.run(_play_rooms(config, numbers, events, barrier, until))


async def _play_rooms(config, numbers, events, barrier, until):
    import gc
    from mijoz import Stats
    from xona import Room
    stats = Stats()
    gc.freeze()

    async def lag():
        while True:
            started = time.perf_counter()
            await asyncio.sleep(0.05)
            stats.lag.append((time.perf_counter() - started - 0.05) * 1000)

    async def one(number):
        turn = 0
        while True:
            room = Room(number, {**config, "urug": f"{config['urug']}-{turn}" if turn else config["urug"]}, stats, events.put, barrier)
            try:
                await room.prepare()
                events.put(("natija", await room.play()))
            except Exception as error:
                events.put(("xato", number, repr(error), room.problems))
                if barrier:
                    barrier.abort()
            finally:
                await room.close()
            turn += 1
            if time.time() >= until:
                return

    measure = asyncio.ensure_future(lag())
    await asyncio.gather(*(one(n) for n in numbers))
    measure.cancel()
    events.put(("tugadi", {"rest": stats.rest, "gaps": stats.gaps, "lag": stats.lag}))


# --- Serverdagi uzilishlar ---

class Chaos:
    """Tanlangan savolda, birinchi xona unga yetganda, savol tugashiga berilgan soniya qolganda bajariladi."""

    def __init__(self, config, rng):
        # Backend ikki marta: savol o'rtasida va savol tugashi uning o'chiq vaqtiga to'g'ri keladigan paytda.
        plan = [("tekshiruvchi", 1, rng.uniform(-3, 8)), ("redis", 2, rng.uniform(-2, 10)),
                ("backend", 3, rng.uniform(16, 20)), ("backend", 4, rng.uniform(1, 6))]
        self.plan = [(kind, min(index, config["savollar"] - 1), left) for kind, index, left in plan if kind in config["uzilishlar"]]
        self.done = []
        self.threads = []

    def phase(self, status, index, ends_at):
        if status != "QUESTION":
            return
        for item in [p for p in self.plan if p[1] == index]:
            self.plan.remove(item)
            thread = threading.Thread(target=self._run, args=(item[0], ends_at - item[2], item[2]))
            thread.start()
            self.threads.append(thread)

    def _run(self, kind, at, left):
        time.sleep(max(0, at - time.time()))
        started = time.time()
        name = muhit.container({"tekshiruvchi": "worker"}.get(kind, kind))
        muhit.run("docker", "kill", "-s", "KILL", name)
        time.sleep({"tekshiruvchi": 3, "redis": 0.5, "backend": 0.5}[kind])
        muhit.run("docker", "start", name)
        docker = time.time() - started
        if kind == "backend":
            muhit.wait_until(muhit.healthy, "backend", 120)
        elif kind == "tekshiruvchi":
            muhit.wait_until(lambda: any("Tayyor" in line for line in kuzatuv.container_logs("worker", started)), "tekshiruvchi", 60)
        self.done.append((kind, started, time.time(), left))
        print(f"  [uzilish] {kind}: savol tugashiga {left:.0f} s qolganda o'ldirildi, {time.time() - started:.1f} s da qaytdi "
              f"(shundan Docker {docker:.1f} s)", flush=True)


# --- Natija ---

def cut(values, *shares):
    values = sorted(values)
    return [values[min(len(values) - 1, int(len(values) * s))] if values else 0 for s in shares]


def spread(values, digits=2, unit=" s"):
    p50, p95, top = cut(values, 0.5, 0.95, 1)
    return f"p50 {p50:.{digits}f}, p95 {p95:.{digits}f}, max {top:.{digits}f}{unit}" if values else "yo'q"


def backend_outages(chaos):
    """O'chgan paytdan health javob berganicha va yana 8 soniya: hamma mijoz qayta ulanib bo'lguncha."""
    return [(killed, up + 8) for kind, killed, up, _ in chaos.done if kind == "backend"]


def measure(rooms, stats, chaos, watch):
    """Vaqt o'lchovlari. Kechikish faqat o'sha paytda ulangan mijozlarda: server vaqti -> ekranda ko'ringan vaqt."""
    arrival, grading, grading_down = collections.defaultdict(list), [], []
    down = backend_outages(chaos)
    dropped = 0
    for room in rooms:
        changed = {}
        for screens in [room["teacher"]["screens"], *(s["screens"] for s in room["students"])]:
            for status, index, _, via, _, at in screens:
                if via == "event":
                    changed[status, index] = min(at, changed.get((status, index), at))
        for student in room["students"]:
            for status, index, seen, _, connected, _ in student["screens"]:
                at = changed.get((status, index))
                if at and any(a <= at <= b for a, b in down):
                    continue
                if at and connected and connected < at:
                    arrival[status].append(seen - at)
            for at, network in student["disconnections"]:
                dropped += network and not any(a <= at <= b for a, b in down) and at < changed.get(("FINISHED", max(i for _, i in changed)), 9e99)
        for index in range(len(room["libraryIds"])):
            if ("GRADING", index) in changed and ("REVEAL", index) in changed:
                start, end = changed["GRADING", index], changed["REVEAL", index]
                (grading_down if any(a <= end and start <= b for a, b in down) else grading).append(end - start)
    joins = [s["join"] for r in rooms for s in r["students"] if not s["late"]]
    done = [j["done"] - j["started"] for j in joins if j["done"]]
    returns = [took for r in rooms for s in r["students"] for at, took, _ in s["returns"] if not any(a - 20 <= at <= b for a, b in down)]
    restored = []
    for kind, killed, up, _ in chaos.done:
        if kind == "backend":
            for r in rooms:
                restored += [min(c for c in s["connections"] if c > killed) - killed for s in r["students"]
                             if any(c < killed for c in s["connections"]) and any(killed < c < up + 60 for c in s["connections"])]
    result = {"ekran": {k: arrival[k] for k in ("COUNTDOWN", "QUESTION", "GRADING", "REVEAL", "SCOREBOARD", "PODIUM")},
              "baholash": grading, "baholash_backend_ochganda": grading_down,
              "natija_kutdi": sum(s["pendingResults"] for r in rooms for s in r["students"]), "kirish": done, "cheklangan": sum(j["limited"] > 0 for j in joins), "kirdi": len(joins),
              "qaytish": returns, "backend_qaytish": restored, "kutilmagan_uzilish": dropped,
              "tushgan_hodisa": sum(s["gaps"] for s in stats), "lag": [x for s in stats for x in s["lag"]]}
    rest = collections.defaultdict(list)
    errors = collections.Counter()
    for name, ms, outcome, _ in (row for s in stats for row in s["rest"]):
        if outcome[:1] in "24" and not outcome.startswith("429"):
            rest[name].append(ms)
        if not outcome.startswith("2"):
            errors[f"{name}: {outcome}"] += 1
    result.update(rest=dict(rest), xatolar=dict(errors), kuzatuv=watch.samples)
    return result


def burst(rooms, data):
    """--zarba: har savolda birinchi javobdan oxirgi xona natijasigacha."""
    times = []
    for index in range(len(rooms[0]["libraryIds"])):
        first, last, count = [], [], 0
        for room in rooms:
            task = data[room["gameId"]]["tasks"][index]
            received = [s["received"] for s in data[room["gameId"]]["submissions"] if s["task"] == task["id"]]
            first.append(min(received))
            last.append(task["revealed"])
            count += len(received)
        times.append((count, (max(last) - min(first)) / 1000))
    return times


def resources(samples):
    rows = []
    for name in kuzatuv.SERVICES + ("dockerd",):
        cpu = [s[f"{name}.cpu"] for s in samples if s.get(f"{name}.cpu") is not None]
        memory = [s[f"{name}.mem"] for s in samples if s.get(f"{name}.mem")]
        threads = [s[f"{name}.threads"] for s in samples if f"{name}.threads" in s]
        rows.append(f"  {name:9} CPU o'rtacha {sum(cpu) / max(1, len(cpu)):.2f}, p95 {cut(cpu, 0.95)[0]:.2f}, max {max(cpu, default=0):.2f} yadro"
                    + (f" | xotira max {max(memory):.0f} MB | oqimlar max {max(threads)}" if memory else ""))
    for title, group in (("asosiy", muhit.APP_CPUS), ("tekshiruvchi", muhit.JUDGE_CPUS)):
        numbers = kuzatuv.cpus(group)
        busy = [sum(s["cores"][n] for n in numbers) / len(numbers) * 100 for s in samples]
        rows.append(f"  {title} yadrolari ({group}) bandligi: o'rtacha {sum(busy) / max(1, len(busy)):.0f}%, p95 {cut(busy, 0.95)[0]:.0f}%")
    peak = lambda key: max((s[key] for s in samples if isinstance(s.get(key), int)), default=0)
    rows.append(f"  baza ulanishlari max {peak('db.total')} (faol {peak('db.active')}, qulf kutgan {peak('db.locked')}), "
                f"Redis kalitlari max {peak('redis.keys')}, navbat max {peak('queue')}")
    return rows


def trend(samples, heap, parts=8):
    """Uzoq sinovda o'sib borayotgan narsa bormi: vaqt oraliqlari bo'yicha o'rtacha qiymatlar."""
    if not samples:
        return []
    first, length = samples[0]["time"], (samples[-1]["time"] - samples[0]["time"]) / parts
    rows = ["  daqiqa | backend MB | heap (GC dan keyin) MB | backend oqimlari | postgres MB | redis MB | worker MB | baza ulanishi | Redis kaliti"]
    for part in range(parts):
        start = first + part * length
        inside = [s for s in samples if start <= s["time"] < start + length]
        cells = [f"{(start - first) / 60:.0f}-{(start + length - first) / 60:.0f}"]
        for key in ("backend.mem", None, "backend.threads", "postgres.mem", "redis.mem", "worker.mem", "db.total", "redis.keys"):
            values = [s[key] for s in inside if isinstance(s.get(key), (int, float))] if key \
                else [after for at, after in heap if start <= at < start + length]
            cells.append(("-" if not values else f"{min(values)}" if key is None else f"{sum(values) / len(values):.0f}"))
        rows.append("  " + " | ".join(cells))
    return rows


def heap_after_gc(since):
    """@return [(vaqt, GC dan keyin band MB)]"""
    from mijoz import parse
    found = []
    for line in subprocess.run(["docker", "logs", "-t", "--since", str(int(since)), muhit.container("backend")],
                               capture_output=True, text=True).stdout.splitlines():
        match = re.match(r"(\S+) .*\[gc.*\] GC.*\d+M->(\d+)M\(", line)
        if match:
            found.append((parse(match[1][:26] + "+00:00"), int(match[2])))
    return found


def leftovers(watch):
    """O'yinlar tugab, vaqtinchalik kalitlar muddati o'tgach nima qoldi."""
    print("  o'yinlar tugadi, 75 soniyadan keyin nima qolganini ko'ramiz", flush=True)
    time.sleep(75)
    keys = collections.Counter(re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}|\d+\.\d+\.\d+\.\d+|[0-9a-f]{64}", "*", k) for k in watch.redis("KEYS", "*") or [])
    sample = watch.samples[-1]
    return {"redis": dict(keys), "sandbox": len(muhit.sandboxes()), "oqimlar": sample.get("backend.threads"),
            "baza": watch.samples[-2:][0].get("db.total") or sample.get("db.total"), "backend_mb": sample.get("backend.mem"),
            # 1F90: 8080-port, 01: ulanish ochiq
            "mijoz_ulanishlari": int(muhit.run("docker", "exec", muhit.container("backend"), "sh", "-c",
                                               "cat /proc/net/tcp /proc/net/tcp6 | awk '$2 ~ /:1F90$/ && $4 == \"01\"' | wc -l"))}


def report(config, rooms, failures, stats, chaos, watch, slowest, log, data):
    library = {t["id"]: t for t in _library()}
    expected = {i: javoblar.expected(library[i]) for i in {x for r in rooms for x in r["libraryIds"]} - {javoblar.TEST}}
    expected[javoblar.TEST] = (javoblar.CHOICES, 1)
    problems, count = list(failures), collections.Counter()
    outages = backend_outages(chaos)
    for room in rooms:
        found, numbers = hisob.verify(room, data[room["gameId"]], expected, outages)
        problems += found
        count += numbers
    m = measure(rooms, stats, chaos, watch)
    print(f"\n=== {config['xonalar']} xona x {config['oquvchilar']}, {len(rooms)} o'yin, urug' {config['urug']}, "
          f"uzilishlar: {', '.join(config['uzilishlar']) or 'yo‘q'} ===")
    print(f"Javoblar: {count['javob']} yuborildi, {count['bazada']} bazada, YO'QOLGAN {count["yo'qolgan"]}; o'zi ketgan {count["o'zi ketgan"]}, "
          f"qayta urinib yetgan {count['qayta urinib yetgan']}, takror {count['takror']}")
    print(f"  o'z interneti sabab kechikkan {count["o'z interneti sabab kech"]}, internetsiz qolib yubormagan {count['internetsiz qolib yubormagan']}")
    print(f"Baho: {count['baholangan']} tekshirildi, noto'g'ri {count["noto'g'ri baho"]}, UNGRADED {count['UNGRADED']}")
    print(f"Ekran: {count['ekran solishtirildi']} solishtirildi, orqada {count['ekran orqada']} (backend yonayotganda yana "
          f"{count['ekran orqada (backend yonayotganda)']}); shaxsiy natija {count['ekrandagi natija']} tekshirildi; "
          f"tushib qolgan hodisa {m['tushgan_hodisa']}, shaxsiy natijasi 1.5 s dan kechikkan {m['natija_kutdi']}, kutilmagan uzilish {m['kutilmagan_uzilish']}")
    print(f"Kirish: {m['kirdi']} o'quvchi, {spread(m['kirish'], 1)}; 429 olgan {m['cheklangan']}")
    print("Server -> ekran (ulangan mijozlar" + (", backend yonayotgan paytdan tashqari):" if outages else "):"))
    for status, values in m["ekran"].items():
        print(f"  {status:11} {spread(values, 3)} ({len(values)})")
    print(f"Baholash (GRADING -> REVEAL): {spread(m['baholash'], 1)}"
          + (f"; backend o'chgan paytga tushganlari: {spread(m['baholash_backend_ochganda'], 1)}" if m["baholash_backend_ochganda"] else ""))
    if config["zarba"]:
        m["zarba"] = burst(rooms, data)
        print("  birdaniga: " + ", ".join(f"{n} javob {t:.1f} s" for n, t in m["zarba"]))
    print(f"Qayta ulanish (internet qaytgach): {spread(m['qaytish'])}; backend o'lganidan qayta ulanguncha: {spread(m['backend_qaytish'])}")
    print("REST, ms:")
    for name, values in sorted(m["rest"].items(), key=lambda x: -len(x[1])):
        print(f"  {name:18} {len(values):6} ta  {spread(values, 0, '')}")
    print("Xatolar: " + (", ".join(f"{k} x{v}" for k, v in sorted(m["xatolar"].items(), key=lambda x: -x[1])) or "yo'q"))
    print("Resurslar:", *resources(watch.samples), sep="\n")
    if config["davomiylik"]:
        print("Vaqt bo'yicha:", *trend(watch.samples, watch.heap), sep="\n")
        print(f"Oxirida qolgani: {watch.left}")
    print("Baza so'rovlari (soni, o'rtacha ms, max ms, jami ms):", *("  " + " | ".join(r) for r in slowest), sep="\n")
    kinds = collections.Counter(re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}", "<id>", line.split(" : ", 1)[-1])[:140] for line in log)
    print("Backend logi:", *(f"  {n} x {text}" for text, n in kinds.most_common(12)), sep="\n")
    print(f"Yuklama dasturining o'z kechikishi: {spread(m['lag'], 1, ' ms')}")

    screen = max(m["ekran"]["QUESTION"], default=9)
    slow = max((t for _, t in m.get("zarba", [])), default=max(m["baholash"], default=0))
    checks = [("yo'qolgan javob 0", not count["yo'qolgan"]), ("hisob va ekranlar bir xil", not problems),
              (f"savol {TARGET_SCREEN:.0f} s ichida hamma ekranda ({screen:.2f} s)", screen <= TARGET_SCREEN),
              (f"baholash {TARGET_GRADING:.0f} s ichida ({slow:.1f} s)", slow <= TARGET_GRADING),
              ("UNGRADED yo'q", not count["UNGRADED"])]
    for problem in problems[:25]:
        print("  MUAMMO:", problem)
    if len(problems) > 25:
        print(f"  ... yana {len(problems) - 25} ta")
    print("NATIJA: " + "; ".join(("o'tdi" if ok else "O'TMADI") + f": {name}" for name, ok in checks), flush=True)
    folder = HERE / "natija"
    folder.mkdir(exist_ok=True)
    path = folder / f"{time.strftime('%m%d-%H%M%S')}-{config['xonalar']}x{config['oquvchilar']}{'-zarba' if config['zarba'] else ''}.json"
    path.write_text(json.dumps({"config": config, "sonlar": count, "muammolar": problems, "olchov": m, "uzilishlar": chaos.done},
                               ensure_ascii=False, default=str))
    print(f"Raqamlar: {path}", flush=True)
    return all(ok for _, ok in checks)


def _library():
    data = json.loads((HERE.parent / "backend/src/main/resources/library/tasks-50.json").read_text())
    return data if isinstance(data, list) else data["tasks"]


def run(config):
    rng = random.Random(config["urug"])
    context = multiprocessing.get_context("spawn")
    events = context.Queue()
    barrier = context.Barrier(config["xonalar"]) if config["zarba"] else None
    until = time.time() + config["davomiylik"] * 60
    numbers = list(range(config["xonalar"]))
    parts = [numbers[i:i + ROOMS_PER_PROCESS] for i in range(0, len(numbers), ROOMS_PER_PROCESS)]
    watch, chaos, since = kuzatuv.Watch(), Chaos(config, rng), time.time()
    watch.start()
    processes = [context.Process(target=play_rooms, args=(config, part, events, barrier, until)) for part in parts]
    for process in processes:
        process.start()
    rooms, stats, failures = [], [], []
    try:
        while len(stats) < len(parts):
            try:
                kind, *rest = events.get(timeout=5)
            except queue.Empty:
                if any(p.exitcode not in (None, 0) for p in processes):
                    raise SystemExit("yuklama jarayoni yiqildi")
                continue
            if kind == "bosqich":
                chaos.phase(*rest[1:])
                if rest[0] == 0 and rest[1] == "QUESTION" and not config["davomiylik"]:
                    print(f"  {rest[2] + 1}-savol", flush=True)
            elif kind == "natija":
                rooms.append(rest[0])
                if config["davomiylik"]:
                    print(f"  {len(rooms)}-o'yin tugadi, {(time.time() - since) / 60:.1f} daqiqa", flush=True)
            elif kind == "xato":
                failures.append(f"{rest[0] + 1}-xona to'xtab qoldi: {rest[1]} {rest[2]}")
                print("  " + failures[-1], flush=True)
            else:
                stats.append(rest[0])
        for thread in chaos.threads:
            thread.join()
        for process in processes:
            process.join()
        left = leftovers(watch) if config["davomiylik"] else None
    finally:
        for process in processes:
            if process.is_alive():
                process.terminate()
        watch.stop()
    if not rooms:
        return False
    log = [line for line in kuzatuv.container_logs("backend", since) if re.search(r"\b(WARN|ERROR)\b", line)]
    chaos.threads.clear()
    raw = (config, rooms, failures, stats, types.SimpleNamespace(done=chaos.done), types.SimpleNamespace(samples=watch.samples, left=left, heap=heap_after_gc(since)),
           watch.slowest(), log, {r["gameId"]: hisob.dump(r["gameId"]) for r in rooms})
    # Hisobot matni o'zgarsa, o'yinni qayta o'ynamasdan chiqarish uchun: --tahlil
    (HERE / "natija").mkdir(exist_ok=True)
    (HERE / "natija/oxirgi.pickle").write_bytes(pickle.dumps(raw))
    return report(*raw)


def main():
    config = arguments()
    if config["tahlil"]:
        return 0 if report(*pickle.loads(pathlib.Path(config["tahlil"]).read_bytes())) else 1
    cores = kuzatuv.cpus(config["yadrolar"] or ("8-9" if config["xonalar"] <= 10 else "8-11"))
    if set(cores) <= set(range(os.cpu_count())):
        os.sched_setaffinity(0, cores)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    ready = muhit.FILE.exists() and muhit.healthy()
    passed = []
    try:
        if not ready:
            muhit.up()
        for turn in range(config["qayta"]):
            seed = random.randrange(1, 10_000) if config["urug"] is None else config["urug"] + turn
            passed.append(run({**config, "urug": seed}))
    finally:
        if not ready and not config["saqla"]:
            muhit.down()
    print("HAMMASI O'TDI" if all(passed) else "O'TMADI", flush=True)
    return 0 if all(passed) else 1


if __name__ == "__main__":
    sys.exit(main())
