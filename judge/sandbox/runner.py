"""Konteyner ichidagi boshqaruvchi (PID 1): testlarni ketma-ket, har birini yangi Python jarayonida ishlatadi.

Kutilgan natijalar bu yerga kelmaydi, taqqoslash tashqarida (worker/grading.py). Shuning uchun bu jarayon butunlay
egallab olinsa ham, eng ko'pi "kod oxirigacha bordi" degan yolg'on xabar chiqadi.

Kirish: bitta qator JSON {"code", "checks", "test_seconds", "total_seconds", "output_bytes", "detail"}.
Chiqish: qatorma-qator JSON: ready, start, test, done. "detail" (faqat o'qituvchi yechimi) bo'lmasa, oxirigacha
bormagan testning chiqishi ham, xatosi ham yuborilmaydi.
"""
import base64
import ctypes
import json
import os
import secrets
import select
import signal
import subprocess
import sys
import time

WORK = "/work"
CHILD = "/opt/judge/child.py"
MAX_INPUT = 4 * 1024 * 1024
PR_GET_DUMPABLE, PR_SET_DUMPABLE = 3, 4
# Belgi quvuri: token (32 bayt) yoki xato qatori (2000 belgi, UTF-8 da 8000 baytgacha).
MARKER_BYTES = 8 * 1024
# Tugamagan testning chiqishidan shuncha bayt ko'rsatiladi.
DETAIL_BYTES = 8 * 1024


def send(event, **fields):
    sys.stdout.write(json.dumps({"e": event, **fields}) + "\n")
    sys.stdout.flush()


def protect_self():
    """O'quvchi kodi shu foydalanuvchi nomidan ishlaydi. Uni runner'ning xotirasi, /proc/1/fd va signallaridan to'samiz."""
    # Yadro PID 1 ga ichkaridan kelgan signalni faqat ishlovchisi bo'lsa yetkazadi. Python SIGINT ga o'zinikini qo'yadi.
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.prctl(PR_SET_DUMPABLE, 0, 0, 0, 0) != 0 or libc.prctl(PR_GET_DUMPABLE, 0, 0, 0, 0) != 0:
        raise RuntimeError("PR_SET_DUMPABLE")


def kill_everything():
    """PID nomlar fazosidagi hamma jarayon. SIGKILL hammaga bir vaqtda boradi, fork qilib qochib bo'lmaydi."""
    if os.getpid() != 1:
        raise RuntimeError("faqat konteyner ichida")
    try:
        os.kill(-1, signal.SIGKILL)
    except ProcessLookupError:
        pass
    try:
        while True:
            os.waitpid(-1, 0)
    except ChildProcessError:
        pass


def wipe_work():
    """/work ni tozalaydi. Ichki papkalar yuqoriga ko'chirib o'chiriladi: juda chuqur daraxt ham to'xtatmaydi."""
    prefix = f"{WORK}/.{secrets.token_hex(8)}-"
    moved = 0
    os.chmod(WORK, 0o700)
    paths = [os.path.join(WORK, name) for name in os.listdir(WORK)]
    while paths:
        path = paths.pop()
        try:
            if os.path.islink(path) or not os.path.isdir(path):
                os.unlink(path)
                continue
            os.chmod(path, 0o700)
            for name in os.listdir(path):
                child = os.path.join(path, name)
                if not os.path.islink(child):
                    os.chmod(child, 0o700)
                moved += 1
                os.rename(child, prefix + str(moved))
                paths.append(prefix + str(moved))
            os.rmdir(path)
        except OSError:
            # Qolib ketsa faqat shu javobning o'z joyini band qiladi.
            continue


def run_test(code, check, seconds, output_limit, detail):
    kill_everything()
    wipe_work()
    home = f"{WORK}/{secrets.token_hex(4)}"
    tmp = f"{WORK}/tmp"
    os.mkdir(home, 0o700)
    os.mkdir(tmp, 0o700)

    token = secrets.token_hex(16)
    task = os.memfd_create("task")
    with open(task, "wb", closefd=False) as f:
        f.write(json.dumps({"code": code, "check": check, "token": token, "detail": detail}).encode())
    os.lseek(task, 0, os.SEEK_SET)
    out_r, out_w = os.pipe()
    end_r, end_w = os.pipe()
    opened = [task, out_r, out_w, end_r, end_w]
    try:
        started = time.monotonic()
        process = subprocess.Popen(
            [sys.executable, "-I", "-B", "-X", "utf8", CHILD, str(task), str(end_w)],
            stdin=subprocess.DEVNULL, stdout=out_w, stderr=subprocess.DEVNULL, pass_fds=(task, end_w), cwd=home,
            env={"PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8", "HOME": home, "TMPDIR": tmp},
            start_new_session=True)
        exited = os.pidfd_open(process.pid)
        opened.append(exited)
        for fd in (task, out_w, end_w):
            os.close(fd)
            opened.remove(fd)

        output, marker = bytearray(), bytearray()
        why = watch(started + seconds, exited, out_r, end_r, output, marker, output_limit)
        kill_everything()
        # Hamma o'ldi: quvurda qolgani oxirgi so'z.
        drain(out_r, output, output_limit)
        drain(end_r, marker, MARKER_BYTES)
    finally:
        kill_everything()
        for fd in opened:
            os.close(fd)
    if len(output) > output_limit:
        why = "output"
    if why == "exit" and marker == token.encode():
        return True, "ok", bytes(output[:output_limit])
    if not detail:
        return False, why, b""
    if why == "exit":
        return False, why, bytes(marker[1:MARKER_BYTES]) if marker.startswith(b"!") else b""
    return False, why, bytes(output[:DETAIL_BYTES])


def watch(deadline, exited, out_r, end_r, output, marker, output_limit):
    poller = select.poll()
    for fd in (exited, out_r, end_r):
        poller.register(fd, select.POLLIN)
    while True:
        left = deadline - time.monotonic()
        if left <= 0:
            return "timeout"
        ready = {fd for fd, _ in poller.poll(left * 1000 + 1)}
        for fd, target, limit in ((out_r, output, output_limit), (end_r, marker, MARKER_BYTES)):
            if fd in ready:
                chunk = os.read(fd, 65536)
                target += chunk
                if not chunk or (fd == end_r and len(target) > limit):
                    poller.unregister(fd)
        if len(output) > output_limit:
            return "output"
        if exited in ready:
            return "exit"


def drain(fd, target, limit):
    os.set_blocking(fd, False)
    try:
        while len(target) <= limit and (chunk := os.read(fd, 65536)):
            target += chunk
    except BlockingIOError:
        pass


def main():
    if os.getpid() != 1:
        # kill(-1) konteynerdan tashqarida foydalanuvchining hamma jarayonini o'ldiradi.
        raise SystemExit("Bu dastur faqat sinov konteynerida, PID 1 bo'lib ishlaydi.")
    protect_self()
    send("ready")
    line = sys.stdin.buffer.readline(MAX_INPUT)
    if not line:
        return
    task = json.loads(line)
    deadline = time.monotonic() + task["total_seconds"]
    for i, check in enumerate(task["checks"]):
        seconds = min(task["test_seconds"], deadline - time.monotonic())
        if seconds <= 0:
            send("test", i=i, end=False, why="budget", out="")
            continue
        send("start", i=i)
        try:
            end, why, output = run_test(task["code"], check, seconds, task["output_bytes"], task.get("detail") is True)
        except OSError:
            end, why, output = False, "setup", b""
        send("test", i=i, end=end, why=why, out=base64.b64encode(output).decode())
    send("done")


main()
