"""Bitta test: o'quvchi kodi va uning ostiga qo'yilgan tekshiruv kodi, brauzerdagi kabi.

Kod oxirigacha borsagina belgi (token) yoziladi. Belgi shu jarayon xotirasida turadi: uni qidirib topib, soxta
"oxirigacha bordim" deyish mumkin, lekin kutilgan natija bu yerda yo'q (docs/judge.md, "Nima himoyalanmagan").
O'qituvchi o'z yechimini tekshirayotgan bo'lsa ("detail"), xato matni ham shu quvurga, "!" bilan boshlab yoziladi.
"""
import json
import os
import sys
import types


ERROR_CHARS = 2000


def error_line(error):
    """Python chiqaradigan oxirgi qator: "NameError: name 'x' is not defined"."""
    name = type(error).__name__
    try:
        text = " ".join(str(error).split("\n"))
    except BaseException:
        text = ""
    return (f"{name}: {text}" if text else name)[:ERROR_CHARS]


def main():
    write, leave, stdout = os.write, os._exit, sys.stdout
    end_fd = int(sys.argv[2])
    with open(int(sys.argv[1]), "rb") as f:
        task = json.load(f)
    try:
        # Xotira tugasa, yadro birinchi navbatda runner'ni emas, shu jarayonni o'ldirsin.
        with open("/proc/self/oom_score_adj", "w") as f:
            f.write("1000")
    except OSError:
        pass

    source = task["code"].rstrip() + "\n"
    module = types.ModuleType("__main__")
    sys.modules["__main__"] = module
    sys.argv = ["kod"]
    sys.path.append("")
    try:
        compile(source, "kod", "exec", dont_inherit=True)
        program = compile(source + task["check"], "kod", "exec", dont_inherit=True)
        exec(program, module.__dict__)
        stdout.flush()
    except BaseException as e:
        if task["detail"]:
            write(end_fd, b"!" + error_line(e).encode("utf-8", "replace"))
        leave(1)
    write(end_fd, task["token"].encode())
    # atexit va qolgan oqimlar ishlamaydi: brauzerda ham natija shu yerda olinadi.
    leave(0)


main()
