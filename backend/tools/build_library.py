#!/usr/bin/env python3
"""yechimlar-50.py, topshiriqlar-50.md va yashirin_testlar.py dan library/tasks-50.json ni yasaydi.

Ishga tushirish (backend/ ichida): python3 tools/build_library.py
"""
import json
import pathlib
import re
import runpy
from collections import Counter

BACKEND = pathlib.Path(__file__).resolve().parent.parent
ROOT = BACKEND.parent
OUT = BACKEND / "src/main/resources/library/tasks-50.json"
DEFAULT_TIME_LIMIT = 120

headings = re.findall(r"^## (\d+)-dars: (.+)$", (ROOT / "topshiriqlar-50.md").read_text("utf-8"), re.M)
lesson_titles = {int(n): title.strip() for n, title in headings}

# run_name "__main__" emas: fayldagi yechimlarni ishga tushiradigan qism bajarilmaydi.
tasks = runpy.run_path(str(ROOT / "yechimlar-50.py"), run_name="library")["T"]
hidden = runpy.run_path(str(BACKEND / "tools/yashirin_testlar.py"))["TESTLAR"]

counter = Counter()
library = []
for t in tasks:
    lesson = t["lesson"]
    counter[lesson] += 1
    task_id = f"{lesson}-{counter[lesson]}"
    library.append({
        "id": task_id,
        "lesson": lesson,
        "lessonTitle": lesson_titles[lesson],
        "title": t["title"],
        "statement": t["task"],
        "starterCode": t["starter"],
        "sampleCheck": t["check"],
        "sampleOutput": t["expected"],
        "hiddenTests": [{"check": check, "output": output} for _, check, output in hidden[task_id]],
        "solution": t["solution"],
        "timeLimitSeconds": DEFAULT_TIME_LIMIT,
    })

assert len(library) == 50, len(library)
assert hidden.keys() == {t["id"] for t in library}, hidden.keys() ^ {t["id"] for t in library}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(library, ensure_ascii=False, indent=2) + "\n", "utf-8")
print(f"{len(library)} ta topshiriq: {OUT.relative_to(BACKEND)}")
