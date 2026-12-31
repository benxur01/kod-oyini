"""Mustaqil tekshiruv: bazadagi javob, vaqt va baholardan hamma ballni docs/api.md bo'yicha qaytadan hisoblaydi va
server, hisobot, hodisalar va GET /state bilan solishtiradi. Backend kodidan hech narsa olinmagan."""
import csv
import io
import json
from collections import Counter

import muhit

GRACE = 2_000
DUMP = """
select json_build_object(
 'game', (select json_build_object('status', status, 'locked', locked) from game where id = :'gid'),
 'tasks', (select json_agg(json_build_object('id', id, 'title', title, 'statement', statement, 'limit', time_limit * 1000, 'type', type,
     'points', points, 'answers', answers,
     'opened', (extract(epoch from opened_at) * 1000)::bigint, 'revealed', (extract(epoch from revealed_at) * 1000)::bigint,
     'closed', (extract(epoch from closed_at) * 1000)::bigint,
     'tests', jsonb_array_length(hidden_tests) + 1) order by position) from game_task where game_id = :'gid'),
 'players', (select json_agg(json_build_object('id', id, 'nickname', nickname, 'score', score, 'streak', streak,
     'joined', (extract(epoch from joined_at) * 1000)::bigint)) from player where game_id = :'gid' and kicked_at is null),
 'submissions', (select json_agg(json_build_object('player', player_id, 'task', game_task_id, 'code', md5(coalesce('javob:' || answer, code)),
     'answer', answer, 'status', status,
     'passed', passed, 'total', total, 'points', points, 'received', (extract(epoch from received_at) * 1000)::bigint))
     from submission where game_id = :'gid'));
"""


def dump(game_id):
    import subprocess
    result = subprocess.run(["docker", "exec", "-i", muhit.container("postgres"), "psql", "-U", "kodoyini", "-d", "kodoyini",
                             "-qAt", "-v", f"gid={game_id}"], input=DUMP, capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def half_up(numerator, denominator):
    return (2 * numerator + denominator) // (2 * denominator)


class Truth:
    """Savolma-savol ball, seriya va o'rinlar."""

    def __init__(self, data):
        self.tasks = [t for t in data["tasks"] if t["revealed"]]
        self.players = data["players"]
        self.subs = {(s["player"], s["task"]): s for s in data["submissions"] or []}
        self.history = []       # har savoldan keyin {id: {...}}
        score, streak = Counter(), Counter()
        for task in self.tasks:
            after = {}
            for player in self.players:
                pid, sub = player["id"], self.subs.get((player["id"], task["id"]))
                status = sub["status"] if sub else "MISSING"
                base = bonus = 0
                if status == "CORRECT":
                    streak[pid] += 1
                    left = min(max(task["opened"] + task["limit"] - sub["received"], 0), task["limit"])
                    base = 500 + half_up(500 * left, task["limit"])
                    bonus = 100 * min(streak[pid] - 1, 5)
                elif status != "UNGRADED":
                    streak[pid] = 0
                    if status == "PARTIAL":
                        base = half_up(300 * sub["passed"], sub["total"])
                if task["points"] == "DOUBLE":
                    base *= 2
                before = score[pid]
                score[pid] += base + bonus
                after[pid] = {"status": status, "passed": sub["passed"] if sub else 0, "total": task["tests"], "basePoints": base,
                              "streakBonus": bonus, "points": base + bonus, "streak": streak[pid], "score": score[pid],
                              "before": before, "pointsMode": task["points"], "answer": sub and sub["answer"],
                              "correctAnswers": [{"index": n, "text": a["text"]} for n, a in enumerate(task["answers"]) if a["correct"]]
                              if task["type"] != "CODE" else None}
            self.history.append(after)

    def present(self, at):
        return [p for p in self.players if p["joined"] <= at]

    def ranking(self, index, at, key="score"):
        after = self.history[index]
        return sorted(self.present(at), key=lambda p: (-after[p["id"]][key], p["nickname"].lower()))

    def round(self, pid, index, at):
        after, order = self.history[index], self.ranking(index, at)
        previous = order if index == 0 else self.ranking(index, at, "before")
        place = next(i for i, p in enumerate(order) if p["id"] == pid)
        old = next(i for i, p in enumerate(previous) if p["id"] == pid)
        above = order[place - 1] if place else None
        mine = {k: v for k, v in after[pid].items() if k != "before"}
        return {**mine, "rank": place + 1, "rankChange": old - place, "nextNickname": above and above["nickname"],
                "pointsToNext": above and after[above["id"]]["score"] - mine["score"]}

    def podium(self, pid, at):
        order = self.ranking(-1, at)
        place = next(i for i, p in enumerate(order) if p["id"] == pid)
        score = self.history[-1]
        return {"rank": place + 1, "score": score[pid]["score"], "players": len(order),
                "pointsToNext": score[order[place - 1]["id"]]["score"] - score[pid]["score"] if place else None}

    def counts(self, index, at):
        after, task = self.history[index], self.tasks[index]
        found = Counter(after[p["id"]]["status"] for p in self.present(at) if after[p["id"]]["status"] != "MISSING"
                        or p["joined"] <= task["closed"])
        return {name.lower(): found[name] for name in ("CORRECT", "PARTIAL", "WRONG", "SKIPPED", "MISSING", "UNGRADED")}

    def answers(self, index, at):
        """Har javobni nechta o'quvchi tanlagani, kod savolida None."""
        task, ids = self.tasks[index], {p["id"] for p in self.present(at)}
        if task["type"] == "CODE":
            return None
        chosen = Counter(s["answer"] for (p, t), s in self.subs.items() if t == task["id"] and p in ids)
        return [{**a, "count": chosen[n]} for n, a in enumerate(task["answers"])]

    def board(self, index, at):
        after = self.history[index]
        order = self.ranking(index, at)
        streaks = sorted((p for p in self.present(at) if after[p["id"]]["streak"] >= 3),
                         key=lambda p: (-after[p["id"]]["streak"], p["nickname"].lower()))
        return {"top": [{"rank": i + 1, "nickname": p["nickname"], "score": after[p["id"]]["score"],
                         "rankChange": self.round(p["id"], index, at)["rankChange"]} for i, p in enumerate(order[:5])],
                "streaks": [{"nickname": p["nickname"], "streak": after[p["id"]]["streak"]} for p in streaks[:5]]}


def verify(room, data, expected, outages=()):
    """@param expected {topshiriq: ({kod: o'tgan testlar}, jami)}
    @param outages backend o'chiq bo'lgan va qayta ulanish ketayotgan oraliqlar: ekran u paytda orqada bo'lishi tabiiy
    @return (muammolar, sonlar). Muammolar bo'sh bo'lishi kerak."""
    problems, count = list(room["problems"]), Counter()
    truth = Truth(data)
    say = lambda text: problems.append(f"{room['room'] + 1}-xona: {text}")
    if data["game"]["status"] != "FINISHED" or len(truth.tasks) != len(room["libraryIds"]):
        say(f"o'yin oxiriga yetmadi: {data['game']}, {len(truth.tasks)} savol")
    index_of = {t["id"]: i for i, t in enumerate(data["tasks"])}
    known = set()

    for student in room["students"]:
        pid, name = student["playerId"], student["nickname"]
        if not pid:
            say(f"{name} kira olmadi: {student['join']}")
            continue
        for error in student["errors"]:
            say(f"{name}: mijoz xatosi {error}")
        for when, result in student["duplicates"]:
            count["takror"] += 1
            if when == "keyin" and result != "202":
                count["takror 202 emas"] += 1
        answered = set()
        for answer in student["answers"]:
            i = index_of[answer["taskId"]]
            answered.add(i)
            task, sub = data["tasks"][i], truth.subs.get((pid, answer["taskId"]))
            known.add((pid, answer["taskId"]))
            count["javob"] += 1
            same = sub and (sub["status"] == "SKIPPED" if answer["code"] is None else sub["code"] == answer["code"])
            if answer["auto"]:
                count["o'zi ketgan"] += 1
            if len(answer["attempts"]) > 1:
                count["qayta urinib yetgan" if same else "qayta urinib yetmagan"] += 1
            if same:
                count["bazada"] += 1
                continue
            deadline = (task["opened"] + task["limit"] + GRACE) / 1000
            if answer["status"] == "delivered":
                count["yo'qolgan"] += 1
                say(f"YO'QOLGAN: {name}, {i + 1}-savol, 202 olingan, bazada {'boshqa kod' if sub else 'yo‘q'}")
            elif any(not own and start <= deadline for start, _, _, own in answer["attempts"]):
                count["yo'qolgan"] += 1
                say(f"YO'QOLGAN: {name}, {i + 1}-savol, vaqtida yuborilgan (muddatga {deadline - answer['pressed']:.1f} s), "
                    f"natija {[(round(a[0] - deadline, 1), a[2]) for a in answer['attempts']][-3:]}")
            else:
                count["o'z interneti sabab kech"] += 1
        for index, plan in student["planned"].items():
            if plan["base"] is None and plan["kind"] != "skip" or index in answered or index >= len(data["tasks"]):
                continue
            task = data["tasks"][index]
            end = (task["opened"] + task["limit"]) / 1000
            if any(start < end + 2 and stop > end - 5 for start, stop in student["drops"]):
                count["internetsiz qolib yubormagan"] += 1
            elif plan["kind"] != "skip":
                count["yo'qolgan"] += 1
                say(f"YO'QOLGAN: {name}, {index + 1}-savol, yozilgan kod umuman ketmadi")

        # Baho: shu kodni o'zimiz ishlatib sanagan testlar soni bilan bir xil bo'lsin
        for index, plan in student["planned"].items():
            sub = truth.subs.get((pid, data["tasks"][index]["id"]))
            if not sub or plan["base"] is None:
                continue
            codes, total = expected[room["libraryIds"][index]]
            passed = codes[plan["base"]]
            want = "CORRECT" if passed == total else "PARTIAL" if passed else "WRONG"
            count["baholangan"] += 1
            if sub["status"] == "UNGRADED":
                count["UNGRADED"] += 1
            elif (sub["status"], sub["passed"], sub["total"]) != (want, passed, total):
                count["noto'g'ri baho"] += 1
                say(f"noto'g'ri baho: {name}, {index + 1}-savol {plan['kind']}: {sub['status']} {sub['passed']}/{sub['total']}, "
                    f"kutilgan {want} {passed}/{total}")

        for index, via, at, got in student["rounds"]:
            count["ekrandagi natija"] += 1
            want = truth.round(pid, index, round(at * 1000))
            if got != want:
                say(f"{name}, {index + 1}-savol natijasi ({via}) farq qiladi: "
                    f"{ {k: (got.get(k), want[k]) for k in want if got.get(k) != want[k]} }")
        for _, via, at, got in student["podiums"]:
            want = truth.podium(pid, round(at * 1000))
            if got != want:
                say(f"{name}, yakuniy o'rin ({via}) farq qiladi: {got} != {want}")
        if not student["podiums"]:
            say(f"{name} yakuniy o'rnini ko'rmadi")

    for key in truth.subs.keys() - known:
        say(f"bazada hech kim yubormagan javob: {key}")
    if any(s["status"] == "PENDING" for s in truth.subs.values()):
        say("bazada tekshirilmagan javob qolgan")

    _teacher(room, truth, say, count)
    _report(room, truth, say)
    for player in truth.players:
        last = truth.history[-1][player["id"]]
        if (player["score"], player["streak"]) != (last["score"], last["streak"]):
            say(f"{player['nickname']} bazadagi ball {player['score']}/{player['streak']}, hisob {last['score']}/{last['streak']}")
    for i, task in enumerate(truth.tasks):
        for player in truth.players:
            sub = truth.subs.get((player["id"], task["id"]))
            if sub and sub["points"] != truth.history[i][player["id"]]["points"]:
                say(f"{player['nickname']}, {i + 1}-savol bali {sub['points']}, hisob {truth.history[i][player['id']]['points']}")
    for at, status, index, checked, wrong in room["sync"]:
        if any(start <= at <= end for start, end in outages):
            count["ekran orqada (backend yonayotganda)"] += len(wrong)
            continue
        count["ekran solishtirildi"] += checked
        for item in wrong:
            count["ekran orqada"] += 1
            say(f"{status} {index + 1}-savol oxirida ekran boshqa holatda: {item}")
    return problems, count


def _teacher(room, truth, say, count):
    for index, via, at, got in room["teacher"]["reveals"]:
        want = truth.counts(index, round(at * 1000))
        if {k: got[k] for k in want} != want:
            say(f"o'qituvchi, {index + 1}-savol sonlari ({via}): {got} != {want}")
        if got["answers"] != truth.answers(index, round(at * 1000)):
            say(f"o'qituvchi, {index + 1}-savol javoblari ({via}): {got['answers']}")
    for index, via, at, got in room["teacher"]["boards"]:
        want = truth.board(index, round(at * 1000))
        if got != want:
            say(f"reyting, {index + 1}-savol ({via}): {got} != {want}")
    for _, via, at, got in room["teacher"]["podiums"]:
        order = truth.ranking(-1, round(at * 1000))
        want = [{"rank": i + 1, "nickname": p["nickname"], "score": truth.history[-1][p["id"]]["score"]} for i, p in enumerate(order[:3])]
        if got["top"] != want:
            say(f"shohsupa ({via}): {got} != {want}")
    count["ortiqcha bosish rad etildi"] += sum(r == "409 WRONG_PHASE" for *_, r in room["commands"])


def _report(room, truth, say):
    report, at = room["report"], float("inf")
    order = truth.ranking(-1, at)
    rows = []
    for i, player in enumerate(order):
        own = [(n, h[player["id"]]) for n, (t, h) in enumerate(zip(truth.tasks, truth.history))
               if h[player["id"]]["status"] != "MISSING" or player["joined"] <= t["closed"]]
        found = Counter(h["status"].lower() for _, h in own)
        rows.append({"rank": i + 1, "nickname": player["nickname"], "score": truth.history[-1][player["id"]]["score"],
                     **{k: found[k] for k in ("correct", "partial", "wrong", "skipped", "missing", "ungraded")},
                     "answers": [{"index": n, "status": h["status"], "answer": h["answer"], "points": h["points"]} for n, h in own]})
    if report["players"] != rows:
        say(f"hisobotdagi o'quvchilar farq qiladi: {[(a, b) for a, b in zip(report['players'], rows) if a != b][:2]}")
    for i, task in enumerate(truth.tasks):
        times = [s["received"] - task["opened"] for (_, t), s in truth.subs.items() if t == task["id"] and s["status"] != "SKIPPED"]
        average = half_up(sum(times), 1000 * len(times)) if times else None
        want = {"index": i, "title": task["title"], **truth.counts(i, at), "averageSeconds": average,
                "type": task["type"], "answers": truth.answers(i, at), "points": task["points"], "gameTaskId": task["id"],
                "text": task["title"] if task["type"] == "CODE" else task["statement"]}
        got = report["tasks"][i]
        close = got["averageSeconds"] == average or None not in (got["averageSeconds"], average) and abs(got["averageSeconds"] - average) <= 1
        if {**got, "averageSeconds": 0} != {**want, "averageSeconds": 0} or not close:
            say(f"hisobot, {i + 1}-savol: {got} != {want}")
    table = list(csv.reader(io.StringIO(room["csv"]), delimiter=";"))
    if [(r[1], r[2]) for r in table[1:]] != [(r["nickname"], str(r["score"])) for r in rows]:
        say("CSV hisobotdagi ballar farq qiladi")
