#!/usr/bin/env python3
"""Yashirin testlarni tekshiradi (faqat standart kutubxona).

Ishga tushirish (backend/ ichida): python3 tools/tekshir_testlar.py
Har bir dastur alohida python3 jarayonida va yangi bo'sh papkada ishlaydi. Xato topilsa, chiqish kodi 1.
"""
import json
import os
import pathlib
import runpy
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

TOOLS = pathlib.Path(__file__).resolve().parent
LIBRARY = TOOLS.parent / "src/main/resources/library/tasks-50.json"
HUJJAT = TOOLS.parent.parent / "docs/yashirin-testlar.md"
TIMEOUT = 20
SEEDS = ("0", "12345")


def run(code, check, seed):
    """(chiqish kodi, stdout) qaytaradi. Taqqoslash hakamdagidek: oxiridagi bo'sh joylar olib tashlanadi."""
    env = {**os.environ, "PYTHONHASHSEED": seed, "PYTHONIOENCODING": "utf-8"}
    with tempfile.TemporaryDirectory() as papka, tempfile.TemporaryDirectory() as ish:
        fayl = pathlib.Path(papka, "main.py")
        fayl.write_text(code + "\n" + check, "utf-8")
        try:
            p = subprocess.run([sys.executable, str(fayl)], cwd=ish, env=env, capture_output=True,
                               encoding="utf-8", stdin=subprocess.DEVNULL, timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            return "timeout", ""
        return p.returncode, p.stdout.rstrip()


def main():
    tasks = json.loads(LIBRARY.read_text("utf-8"))
    manba = runpy.run_path(str(TOOLS / "yashirin_testlar.py"))["TESTLAR"]
    namunalar = runpy.run_path(str(TOOLS / "tekshir_namunalar.py"))
    xatolar, muqobil = namunalar["XATOLAR"], namunalar["MUQOBIL"]
    muammolar = []

    # Dasturlar ro'yxati: (tur, topshiriq, izoh, kod)
    dasturlar = []
    for t in tasks:
        tid, kutilgan = t["id"], t["sampleOutput"]
        yashirin = [{"check": c, "output": o} for _, c, o in manba[tid]]
        if t["hiddenTests"] != yashirin:
            muammolar.append(f"{tid}: tasks-50.json eskirgan, build_library.py ni ishga tushiring")
        if not 2 <= len(yashirin) <= 4:
            muammolar.append(f"{tid}: yashirin testlar soni {len(yashirin)}")
        if len(xatolar.get(tid, [])) < 2 or not muqobil.get(tid):
            muammolar.append(f"{tid}: xato yoki muqobil yechim yetishmaydi")
        dasturlar.append(("yechim", t, "namunaviy yechim", t["solution"]))
        dasturlar.append(("boshlangich", t, "boshlang'ich kod", t["starterCode"]))
        dasturlar.append(("aldash", t, "javobni chop etadi", f"print({kutilgan!r})"))
        dasturlar.append(("aldash", t, "chop etib, chiqib ketadi", f"print({kutilgan!r})\nraise SystemExit(0)"))
        dasturlar += [("xato", t, izoh, kod) for izoh, kod in xatolar.get(tid, [])]
        dasturlar += [("muqobil", t, izoh, kod) for izoh, kod in muqobil.get(tid, [])]
    for ortiqcha in (xatolar.keys() | muqobil.keys() | manba.keys()) - {t["id"] for t in tasks}:
        muammolar.append(f"{ortiqcha}: bunday topshiriq yo'q")

    def testlar(t):
        return [(t["sampleCheck"], t["sampleOutput"])] + [(h["check"], h["output"]) for h in t["hiddenTests"]]

    ishlar = [(i, j, seed) for i, d in enumerate(dasturlar) for j in range(len(testlar(d[1]))) for seed in SEEDS]

    def bajar(ish):
        i, j, seed = ish
        return run(dasturlar[i][3], testlar(dasturlar[i][1])[j][0], seed)

    with ThreadPoolExecutor(os.cpu_count()) as pool:
        natija = dict(zip(ishlar, pool.map(bajar, ishlar)))

    hisob = dict.fromkeys(["yechim", "boshlangich", "aldash", "xato", "muqobil"], 0)
    boshlangich_otdi, faqat_yashirin, tutgan = [], 0, set()
    for i, (tur, t, izoh, kod) in enumerate(dasturlar):
        nom = f"{t['id']} {t['title']} / {tur}: {izoh}"
        otdi = []
        for j, (_, kutilgan) in enumerate(testlar(t)):
            birinchi, ikkinchi = (natija[i, j, seed] for seed in SEEDS)
            # Noto'g'ri kod xotira manzilini chop etishi mumkin, shuning uchun unda faqat xulosa solishtiriladi.
            if tur in ("yechim", "muqobil"):
                bir_xil = birinchi == ikkinchi
            else:
                bir_xil = (birinchi[1] == kutilgan) == (ikkinchi[1] == kutilgan)
            if not bir_xil:
                muammolar.append(f"{nom}: test {j} natijasi har xil: {birinchi} / {ikkinchi}")
            if "timeout" in (birinchi[0], ikkinchi[0]):
                muammolar.append(f"{nom}: test {j} vaqtdan oshdi")
            # To'g'ri kod xatosiz tugashi ham shart. Noto'g'ri kodda esa stdout mos kelsa ham "o'tdi" deb
            # olinadi: hakam chiqish kodiga qaramagan taqdirda ham xulosa to'g'ri qoladi.
            mos = birinchi[1] == kutilgan
            otdi.append(mos and (birinchi[0] == 0 or tur not in ("yechim", "muqobil")))
            if tur in ("yechim", "muqobil") and not otdi[-1]:
                muammolar.append(f"{nom}: test {j} dan o'tmadi: {birinchi}, kutilgan {kutilgan!r}")
        hisob[tur] += 1
        if tur == "aldash" and any(otdi[1:]):
            muammolar.append(f"{nom}: yashirin testdan o'tdi: {otdi}")
        if tur in ("xato", "boshlangich") and all(otdi):
            muammolar.append(f"{nom}: hamma testdan o'tdi")
        if tur == "boshlangich" and any(otdi):
            boshlangich_otdi.append(f"{t['id']} ({sum(otdi)}/{len(otdi)})")
        if tur == "xato":
            faqat_yashirin += otdi[0]
            tutgan |= {(t["id"], j) for j, ok in enumerate(otdi) if j and not ok}

    # O'qituvchi hujjati testlar bilan bir xil bo'lishi kerak.
    hujjat = HUJJAT.read_text("utf-8") if HUJJAT.exists() else ""
    for tid, royxat in manba.items():
        for izoh, check, output in royxat:
            if not all(qism in hujjat for qism in (izoh, f"```python\n{check}\n```", f"```text\n{output}\n```")):
                muammolar.append(f"{tid}: hujjatda yo'q yoki eskirgan: {izoh}")

    jami = sum(len(v) for v in manba.values())
    tutmagan = [f"{tid} #{j}" for tid, v in manba.items() for j in range(1, len(v) + 1) if (tid, j) not in tutgan]
    print(f"Topshiriqlar: {len(tasks)}, yashirin testlar: {jami}, ishga tushirishlar: {len(ishlar)} "
          f"(PYTHONHASHSEED = {', '.join(SEEDS)})")
    print(f"Namunaviy yechimlar: {hisob['yechim']}, muqobil yechimlar: {hisob['muqobil']}")
    print(f"Aldash dasturlari: {hisob['aldash']}")
    print(f"Boshlang'ich kod qisman o'tgan topshiriqlar: {', '.join(boshlangich_otdi) or "yo'q"}")
    print(f"Xato yechimlar: {hisob['xato']}, shundan namuna testdan o'tib ketadigani: {faqat_yashirin}")
    print(f"Birorta ham xato yechimni tutmagan yashirin testlar: {', '.join(tutmagan) or "yo'q"}")
    print(f"MUAMMOLAR: {len(muammolar)}")
    for m in muammolar:
        print(" -", m)
    return 1 if muammolar else 0


if __name__ == "__main__":
    sys.exit(main())
