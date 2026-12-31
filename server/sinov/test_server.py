#!/usr/bin/env python3
"""Haqiqiy serverdagi compose fayllarining to'liq sinovi: HTTPS, o'yin, zaxira va tiklash, kuzatuv xabarlari.

  python3 server/sinov/test_server.py                 # 10 daqiqagacha
  python3 server/sinov/test_server.py --brauzersiz    # Playwright'siz
  python3 server/sinov/test_server.py --qoldir        # oxirida muhit o'chirilmaydi (o'chirish: --ochir)

Ikki "server" alohida compose loyihasi bo'lib yonadi: kodoyini-sinov va kodoyini-sinov-judge. Portlar 127.0.0.1:18443 va 18081,
sirlar har safar yangi, sertifikatni Caddy'ning ichki markazi beradi. Ishlab turgan "kod-oyini" ga va .env ga tegmaydi,
internetga (Let's Encrypt, Telegram) murojaat qilmaydi. Kerak: Docker, python3, Node 22.12+, brauzer uchun frontend/ da npm ci.
"""
import argparse
import gzip
import json
import os
import pathlib
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import uuid

ILDIZ = pathlib.Path(__file__).resolve().parents[2]
LOYIHA, JUDGE = "kodoyini-sinov", "kodoyini-sinov-judge"
DOMEN, PORT, HTTP_PORT = "kodoyini.localhost", 18443, 18081
SAYT = f"https://{DOMEN}:{PORT}"

args = argparse.ArgumentParser()
args.add_argument("--brauzersiz", action="store_true")
args.add_argument("--qoldir", action="store_true")
args.add_argument("--ochir", action="store_true", help="faqat oldingi --qoldir dan qolganini o'chiradi")
args.add_argument("--davom", metavar="QISM", nargs="+", help="--qoldir bilan qolgan muhitda faqat shu qismlar, masalan: https kuzatuv")
args = args.parse_args()

papka = pathlib.Path(tempfile.gettempdir()) / f"kodoyini-sinov-{os.getuid()}"
sirlar = {n: secrets.token_hex(24) for n in ("POSTGRES_PASSWORD", "REDIS_PASSWORD", "JUDGE_REDIS_PASSWORD", "BACKUP_PASSWORD")}
sirlar |= {"JWT_SECRET": secrets.token_hex(32), "TELEGRAM_BOT_TOKEN": f"123456:{secrets.token_hex(16)}"}


def ish(*buyruq, kod=0, **sozlama):
    """@param kod kutilgan chiqish kodi, None: har qanday xato. @return chiqqan matn (stdout va stderr birga)"""
    natija = subprocess.run(buyruq, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=ILDIZ, **sozlama)
    if (natija.returncode == 0) if kod is None else (natija.returncode != kod):
        raise AssertionError(f"{' '.join(buyruq)}: kod {natija.returncode}\n{natija.stdout[-4000:]}")
    return natija.stdout


# Muhitdagi o'zgaruvchilar .env dan ustun turadi: ishlab turgan loyihaning qiymatlari aralashmasin
MUHIT = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "DOCKER_HOST", "DOCKER_CONFIG", "XDG_RUNTIME_DIR")}
FAYLLAR = {
    LOYIHA: ("docker-compose.yml", "docker-compose.prod.yml", "server/sinov/compose.yml"),
    JUDGE: ("docker-compose.judge.yml", "docker-compose.judge.prod.yml", "server/sinov/compose.judge.yml"),
}


def compose(*buyruq, loyiha=LOYIHA, **sozlama):
    fayllar = [x for f in FAYLLAR[loyiha] for x in ("-f", f)]
    return ish("docker", "compose", "-p", loyiha, "--env-file", str(papka / f"{loyiha}.env"), *fayllar, *buyruq,
               env=MUHIT, **sozlama)


def otdi(matn):
    print("  o'tdi:", matn, flush=True)


def kut(shart, nima, soniya=60):
    oxiri = time.time() + soniya
    while time.time() < oxiri:
        try:
            if natija := shart():
                return natija
        except OSError:
            pass
        time.sleep(0.5)
    raise AssertionError(f"{soniya} soniyada bo'lmadi: {nima}")


def sorov(yol, usul="GET", tana=None, https=True, **sarlavhalar):
    """@return (kod, [(nom, qiymat)], tana). Sertifikat tekshiriladi: faqat shu muhitning markaziga ishoniladi."""
    ulanish = socket.create_connection(("127.0.0.1", PORT if https else HTTP_PORT), 15)
    if https:
        ulanish = ssl.create_default_context(cafile=str(papka / "root.crt")).wrap_socket(ulanish, server_hostname=DOMEN)
    tana = b"" if tana is None else json.dumps(tana).encode()
    sarlavhalar = {"Host": f"{DOMEN}:{PORT}" if https else DOMEN, "Connection": "close", "Content-Type": "application/json",
                   "Content-Length": str(len(tana)), **{k.replace("_", "-"): v for k, v in sarlavhalar.items()}}
    with ulanish:
        ulanish.sendall(f"{usul} {yol} HTTP/1.1\r\n".encode() + "".join(f"{k}: {v}\r\n" for k, v in sarlavhalar.items()).encode()
                        + b"\r\n" + tana)
        oqim = ulanish.makefile("rb")
        kod = int(oqim.readline().split()[1])
        javob = []
        while qator := oqim.readline().strip():
            nom, _, qiymat = qator.decode().partition(":")
            javob.append((nom.lower(), qiymat.strip()))
        qolgan = oqim.read()
    if ("transfer-encoding", "chunked") in javob:
        toliq = b""
        while qolgan:
            uzunlik, _, qolgan = qolgan.partition(b"\r\n")
            n = int(uzunlik, 16)
            toliq, qolgan = toliq + qolgan[:n], qolgan[n + 2:]
        qolgan = toliq
    return kod, javob, qolgan


def yoqish():
    papka.mkdir(mode=0o700, exist_ok=True)
    ca = {"SINOV_CA": papka / "root.crt", "DOMAIN": f"{DOMEN}:{PORT}", "TELEGRAM_BOT_TOKEN": sirlar["TELEGRAM_BOT_TOKEN"],
          "TELEGRAM_CHAT_ID": "42"}
    asosiy = {**sirlar, **ca, "ALLOWED_ORIGINS": "http://e'tiborga-olinmaydi", "PUBLIC_URL": "http://e'tiborga-olinmaydi"}
    tekshiruvchi = {**ca, "JUDGE_REDIS_HOST": "redis", "JUDGE_REDIS_PASSWORD": sirlar["JUDGE_REDIS_PASSWORD"],
                    "JUDGE_NAME": "kodoyini-sinov", "JUDGE_CONCURRENCY": "4", "DOCKER_GID": os.stat("/var/run/docker.sock").st_gid,
                    "JUDGE_NETWORK": f"{LOYIHA}_default", "JUDGE_NETWORK_EXTERNAL": "true"}
    for loyiha, qiymatlar in ((LOYIHA, asosiy), (JUDGE, tekshiruvchi)):
        fayl = papka / f"{loyiha}.env"
        fayl.touch(0o600)
        fayl.write_text("".join(f"{k}={v}\n" for k, v in qiymatlar.items()))
    (papka / "root.crt").touch()

    # Tashqariga ochiladigan portlar: sinov qatlamisiz, haqiqiy fayllarning o'zidan
    asl = FAYLLAR[LOYIHA]
    FAYLLAR[LOYIHA] = asl[:2]
    xizmatlar = json.loads(compose("config", "--format", "json"))["services"]
    FAYLLAR[LOYIHA] = asl
    portlar = sorted((nom, p["host_ip"], int(p["published"])) for nom, x in xizmatlar.items() for p in x.get("ports", []))
    assert portlar == [("redis", "127.0.0.1", 6379), ("web", "0.0.0.0", 80), ("web", "0.0.0.0", 443)], portlar
    otdi("tashqariga faqat web ning 80 va 443 porti ochiladi, Redis REDIS_BIND da")

    print("image'lar yig'ilmoqda", flush=True)
    compose("build")
    compose("up", "-d", "--wait", "postgres", "redis", "backend", "web", "telegram", "s3")
    kut(lambda: "BEGIN CERT" in compose("exec", "-T", "web", "cat", "/data/caddy/pki/authorities/local/root.crt"), "ichki markaz")
    (papka / "root.crt").write_text(compose("exec", "-T", "web", "cat", "/data/caddy/pki/authorities/local/root.crt"))
    compose("up", "-d")
    print("tekshiruvchi serveri yig'ilmoqda", flush=True)
    compose("up", "-d", "--build", loyiha=JUDGE)
    kut(lambda: "Tayyor" in compose("logs", "worker", loyiha=JUDGE), "worker tayyor bo'lishi", 90)
    kut(lambda: sorov("/api/auth/me")[0] == 401, "sayt")


def ochirish():
    for loyiha in (JUDGE, LOYIHA):
        if (papka / f"{loyiha}.env").exists():
            compose("down", "-v", "--rmi", "local", "--timeout", "40", loyiha=loyiha)
    ish("docker", "image", "rm", "-f", "kodoyini-sinov-sandbox:latest", "kodoyini-sinov-judge:latest")
    shutil.rmtree(papka, ignore_errors=True)


# --- HTTPS ---

def https():
    kod, sarlavhalar, _ = sorov("/oqituvchi?a=1", https=False)
    assert (kod, dict(sarlavhalar)["location"]) == (308, f"{SAYT}/oqituvchi?a=1"), (kod, sarlavhalar)
    otdi("http https ga yo'naltiriladi")

    manba = json.loads(ish("node", "--input-type=module", "-e",
                           "import { SECURITY_HEADERS, workerPolicy } from './frontend/headers.js';"
                           f"console.log(JSON.stringify([SECURITY_HEADERS, workerPolicy('{SAYT}')]))"))
    kutilgan = {k.lower(): v for k, v in manba[0].items()} | {"strict-transport-security": "max-age=31536000"}
    _, _, sahifa = sorov("/")
    skript = re.search(rb'src="(/assets/[^"]+\.js)"', sahifa)[1].decode()
    ichida = compose("exec", "-T", "web", "sh", "-c", "cd /srv && find . -type f ! -name '*.br' ! -name '*.gz'").split()
    fayllar = [f.removeprefix(".") for f in ichida]
    ishchi = next(f for f in fayllar if f.startswith("/python/"))
    wasm = next(f for f in fayllar if f.endswith(".wasm"))
    for yol, kutilgan_kod in (("/", 200), ("/oqituvchi/muharrir/7f", 200), (skript, 200), (ishchi, 200), (f"/{ishchi}", 200), (wasm, 200),
                              ("/favicon.svg", 200), ("/api/auth/me", 401), ("/assets/yoq.js", 404), ("/python/yoq.js", 404)):
        kod, sarlavhalar, _ = sorov(yol)
        assert kod == kutilgan_kod, (yol, kod)
        haqiqiy = [(k, v) for k, v in sarlavhalar if k in kutilgan]
        shunda = kutilgan | ({"content-security-policy": manba[1]} if "/python/" in yol else {})
        assert sorted(haqiqiy) == sorted(shunda.items()), (yol, haqiqiy)
    otdi("xavfsizlik sarlavhalari frontend/headers.js bilan bir xil, /python/ da alohida CSP, takror yo'q")

    turlar = {".wasm": "application/wasm", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
              ".json": "application/json", ".zip": "application/zip", ".svg": "image/svg+xml", ".woff2": "font/woff2"}
    for yol in fayllar:
        kod, sarlavhalar, _ = sorov(yol)
        sarlavhalar = dict(sarlavhalar)
        abadiy = yol.startswith(("/assets/", "/python/", "/pyodide/"))
        assert kod == 200 and sarlavhalar["content-type"].split(";")[0] == turlar[pathlib.Path(yol).suffix], (yol, sarlavhalar)
        assert sarlavhalar["cache-control"] == ("public, max-age=31536000, immutable" if abadiy else "no-cache"), (yol, sarlavhalar)
    for yol in ("/", "/oqituvchi", "/oqituvchi/muharrir/7f"):
        assert dict(sorov(yol)[1])["cache-control"] == "no-cache", yol
    hajm = {}
    for tur in ("br", "gzip", "identity"):
        kod, sarlavhalar, tana = sorov(wasm, Accept_Encoding=tur)
        assert dict(sarlavhalar).get("content-encoding", "identity") == tur and kod == 200, sarlavhalar
        hajm[tur] = tana
    assert gzip.decompress(hajm["gzip"]) == hajm["identity"] and len(hajm["br"]) < len(hajm["identity"]) / 3
    iz = dict(sorov("/", Accept_Encoding="br")[1])["etag"]
    assert sorov("/", Accept_Encoding="br", If_None_Match=iz)[0] == 304
    otdi("fayl turlari, kesh va oldindan siqilgan nusxalar")

    for yol in ("/actuator", "/actuator/health", "/actuator/env", "/v3/api-docs", "/v3/api-docs.yaml", "/swagger-ui.html", "/swagger-ui/index.html",
                skript + ".map", "/yoq.php", "/.env", "/pyodide/", "/assets/"):
        kod, _, tana = sorov(yol)
        assert kod == 404 and not tana, (yol, kod, tana[:100])
    for yol in ("/api", "/api/yoq", "/api/../actuator/health", "/ws"):
        kod, _, tana = sorov(yol)
        assert kod in (400, 401, 404) and b"<html" not in tana, (yol, kod, tana[:100])
    assert sorov("/", usul="POST")[0] == 404
    otdi("yopiq va yo'q yo'llar index.html qaytarmaydi")


def soxta_manzil():
    """X-Forwarded-For ni har safar o'zgartirgan mijoz ham cheklovga tushadi, boshqa manzildagi odamga esa ta'sir qilmaydi."""
    xat = {"email": f"yoq-{uuid.uuid4().hex}@maktab.example", "password": "notogri-parol"}
    kodlar = [sorov("/api/auth/login", "POST", xat, X_Forwarded_For=f"203.0.113.{i}, 198.51.100.{i}", X_Real_IP=f"203.0.113.{i}",
                    Forwarded=f"for=203.0.113.{i}")[0] for i in range(12)]
    assert kodlar == [401] * 10 + [429] * 2, kodlar
    boshqa = compose("exec", "-T", "telegram", "python", "-c", f"""
import json, ssl, urllib.request, urllib.error
tls = ssl._create_unverified_context()
try:
    urllib.request.urlopen(urllib.request.Request("{SAYT}/api/auth/login", json.dumps({xat!r}).encode(),
                           {{"Content-Type": "application/json"}}), context=tls)
except urllib.error.HTTPError as e:
    print(e.code)""").strip()
    assert boshqa == "401", boshqa
    kalitlar = compose("exec", "-T", "redis", "redis-cli", "--scan", "--pattern", "rl:auth:*").split()
    assert len(kalitlar) == 2 and not any("203.0.113" in k or "198.51.100" in k for k in kalitlar), kalitlar
    otdi("soxta X-Forwarded-For cheklovdan qutqarmaydi, har mijozning haqiqiy manzili alohida sanaladi")


def oyin():
    qayta = f"docker restart {LOYIHA}-backend-1"
    chiqish = ish(sys.executable, "backend/tools/sinov.py", "--real-judge", "--url", SAYT, "--restart", qayta,
                  env={**MUHIT, "SSL_CERT_FILE": str(papka / "root.crt")})
    assert "HAMMASI O'TDI" in chiqish, chiqish
    otdi("https/wss orqali to'liq o'yin, haqiqiy tekshiruvchi, savol o'rtasida backend qayta yondi")
    if not args.brauzersiz:
        print("brauzer testlari", flush=True)
        subprocess.run(["node", "node_modules/@playwright/test/cli.js", "test", "oyin.spec", "xavfsizlik.spec"],
                       cwd=ILDIZ / "frontend", env={**os.environ, "E2E_URL": SAYT}, check=True)
        otdi("brauzerda to'liq o'yin: Python haqiqiy CSP bilan ishlaydi, konsolda xato yo'q")


# --- Zaxira ---

def zaxira(*buyruq, kod=0, muhit=(), **sozlama):
    return compose("exec", "-T", *[x for m in muhit for x in ("-e", m)], "zaxira", "zaxira", *buyruq, kod=kod, **sozlama)


def mazmun():
    """Bazaning to'liq matni. restic ham, jadvallar.sql ham aralashmagan, mustaqil solishtirish uchun."""
    matn = compose("exec", "-T", "postgres", "sh", "-c", 'pg_dump -U "$POSTGRES_USER" --inserts "$POSTGRES_DB"')
    qatorlar = sorted(q for q in matn.splitlines() if q and not q.startswith(("--", "\\restrict", "\\unrestrict")))
    assert sum(q.startswith("INSERT INTO public.submission ") for q in qatorlar) >= 5, "bazada sinov ma'lumoti yo'q"
    return qatorlar


def yaxshi_nusxalar():
    return re.findall(r"^([0-9a-f]{8}) ", zaxira("royxat"), re.M)


def tiklash():
    hisob = {"email": f"zaxira-{uuid.uuid4().hex[:8]}@maktab.example", "password": uuid.uuid4().hex, "name": "O'qituvchi \U0001f40d"}
    assert sorov("/api/auth/register", "POST", hisob)[0] == 201
    print(zaxira("hozir").strip(), flush=True)
    avval = mazmun()
    assert "bir xil" in zaxira("tekshir") and "bir xil" in zaxira("tekshir", "--tashqi")
    ombor = compose("exec", "-T", "zaxira", "sh", "-c", "grep -rlE 'maktab.example|teacher|Madina' /zaxira; ls -A /ish")
    assert ombor.split() in (["kesh"], []), f"shifrlanmagan yoki o'chirilmagan ma'lumot: {ombor}"
    otdi("zaxira olindi, ichki va tashqi nusxa vaqtincha bazaga tiklab solishtirildi, omborda ochiq matn yo'q")

    assert "bazaga kimdir ulangan" in zaxira("tikla", kod=1)
    compose("stop", "backend")
    assert "bazada ma'lumot bor" in zaxira("tikla", kod=1)
    compose("exec", "-T", "-u", "root", "zaxira", "sh", "-c", "echo 'SELECT 1/0;' > /usr/local/share/jadvallar.sql")
    zaxira("tikla", kod=None)
    assert mazmun() == avval
    otdi("to'la baza ruxsatsiz almashtirilmaydi, bo'shligini bilib bo'lmasa ham")

    # Falokat: baza ham, serverdagi zaxira ham yo'q. Faqat tashqi nusxa qoldi
    compose("rm", "-sf", "postgres", "zaxira", "kuzatuv")
    ish("docker", "volume", "rm", f"{LOYIHA}_postgres-data", f"{LOYIHA}_zaxira", f"{LOYIHA}_zaxira-holat")
    compose("up", "-d", "--wait", "postgres")
    print(compose("run", "--rm", "--no-deps", "-T", "zaxira", "tikla", "--tashqi").strip(), flush=True)
    assert mazmun() == avval, "tiklangan baza boshqacha"
    compose("up", "-d")
    kut(lambda: sorov("/api/auth/me")[0] == 401, "backend tiklangan bazada", 90)
    assert mazmun() == avval, "backend yonishi ma'lumotni o'zgartirdi"
    kod, _, tana = sorov("/api/auth/login", "POST", {k: hisob[k] for k in ("email", "password")})
    assert kod == 200 and json.loads(tana)["teacher"]["name"] == hisob["name"], (kod, tana[:200])
    otdi("baza va mahalliy zaxira o'chirildi, tashqi nusxadan tiklandi: mazmuni aynan bir xil, backend yondi, o'qituvchi kirdi")

    # Tiklangandan keyin yangi omborga birinchi nusxa o'zi olinadi (belgilangan vaqt o'tib ketgan)
    kut(lambda: "Tashqi nusxa yangilandi" in compose("logs", "zaxira"), "o'zi olingan nusxa", 150)
    assert len(yaxshi_nusxalar()) == 1
    zaxira("hozir")
    oldin = mazmun()
    assert sorov("/api/auth/register", "POST", hisob | {"email": "keyin@maktab.example"})[0] == 201
    compose("stop", "backend")
    chiqish = zaxira("tikla", "--ustidan")
    eski = re.search(r"saqlab qo'yildi: (\w+)", chiqish)[1]
    assert mazmun() == oldin
    assert compose("exec", "-T", "zaxira", "psql", "-Atd", eski, "-c",
                   "SELECT count(*) FROM teacher WHERE email = 'keyin@maktab.example'").strip() == "1"
    compose("exec", "-T", "zaxira", "dropdb", eski)
    compose("up", "-d", "--wait", "backend")
    otdi("--ustidan almashtirdi, oldingi baza alohida nomda saqlanib qoldi")


def qulf():
    """Zaxira ishi omborni band qilib turganda ham ro'yxat chiqadi, yarim yo'lda o'ldirilgan ishning qulfi keyingi nusxani to'xtatmaydi."""
    muhit = ('export RESTIC_PASSWORD="$BACKUP_PASSWORD" RESTIC_CACHE_DIR=/ish/kesh AWS_ACCESS_KEY_ID="$BACKUP_S3_KEY_ID" '
             'AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET"; ')
    for qayer, ombor in (((), "/zaxira"), (("--tashqi",), "$BACKUP_REMOTE")):
        avval = zaxira("royxat", *qayer)
        assert re.search(r"^[0-9a-f]{8} ", avval, re.M), avval
        # check va prune dagidek istisnoli qulf: parolni almashtirish yangi parolni hech kim yozmaydigan quvurdan kutib qoladi
        compose("exec", "-d", "zaxira", "sh", "-c", muhit + "rm -f /ish/quvur; mkfifo /ish/quvur; echo $$ > /ish/band; "
                f'exec restic -q -r "{ombor}" key passwd --new-password-file /ish/quvur')
        qulflar = muhit + f'restic -q -r "{ombor}" list locks --no-lock'
        kut(lambda: compose("exec", "-T", "zaxira", "sh", "-c", qulflar).strip(), "istisnoli qulf")
        assert "locked exclusively" in compose("exec", "-T", "zaxira", "sh", "-c", muhit + f'restic -q -r "{ombor}" snapshots', kod=11)
        assert zaxira("royxat", *qayer, timeout=60) == avval
        compose("exec", "-T", "zaxira", "sh", "-c", "kill -9 $(cat /ish/band); rm /ish/band /ish/quvur")
        assert compose("exec", "-T", "zaxira", "sh", "-c", qulflar).strip(), "o'ldirilgan ishning qulfi qolishi kerak"
        chiqish = zaxira("hozir", timeout=240)
        assert "Tashqi nusxa yangilandi" in chiqish, chiqish
    otdi("ombor band bo'lganda ham ro'yxat chiqadi, o'ldirilgan ishdan qolgan qulf keyingi nusxaga xalaqit bermaydi")


def buzuq_zaxira():
    """Yaroqsiz nusxa hech qachon yaxshisining o'rnini bosmaydi va xabar beradi."""
    yaxshi = yaxshi_nusxalar()
    xabarlar = Xabarlar("sayt serveri")

    zaxira("hozir", kod=None, muhit=["PGPASSWORD=notogri"])
    xabarlar.kut("MUAMMO: Zaxira nusxa: bazadan nusxa olinmadi")
    zaxira("hozir", kod=None, muhit=["BACKUP_PASSWORD=boshqa-parol-boshqa-parol"])
    # pg_dump yarim yo'lda uziladi: chala dump qoladi
    compose("exec", "-T", "-u", "root", "zaxira", "sh", "-c",
            "mkdir -p /usr/local/sbin; printf '#!/bin/sh\\nfor a; do f=$a; done; head -c 5000 /dev/urandom > \"$f\"; exit 1\\n' > /usr/local/sbin/pg_dump; chmod 755 /usr/local/sbin/pg_dump")
    zaxira("hozir", kod=None)
    # Dump "muvaffaqiyatli", lekin ichida bitta jadvalning ma'lumoti yo'q: buni faqat tiklab solishtirish topadi
    compose("exec", "-T", "-u", "root", "zaxira", "sh", "-c",
            "printf '#!/bin/sh\\nexec /usr/local/bin/pg_dump --exclude-table-data=submission \"$@\"\\n' > /usr/local/sbin/pg_dump")
    assert "farq qildi" in zaxira("hozir", kod=None)
    assert yaxshi_nusxalar() == yaxshi
    compose("exec", "-T", "-u", "root", "zaxira", "rm", "/usr/local/sbin/pg_dump")
    zaxira("hozir")
    xabarlar.kut("TUZALDI: Zaxira nusxa")
    assert len(yaxshi_nusxalar()) == len(yaxshi) + 1
    otdi("xato parol, chala dump va to'liqsiz dump: nusxa hisobga o'tmadi, xabar ketdi, tuzalgani ham aytildi")

    # Diskdagi ombor buzildi
    buz = "find /zaxira/data -type f | while read f; do chmod u+w $f; printf buzildi | dd of=$f bs=1 seek=60 conv=notrunc 2>/dev/null; done"
    compose("exec", "-T", "zaxira", "sh", "-c", buz)
    zaxira("tekshir", kod=None)
    zaxira("hozir", kod=None)
    xabarlar.kut("MUAMMO: Zaxira nusxa: ")
    assert "bir xil" in zaxira("tekshir", "--tashqi"), "tashqi nusxa butun qolishi kerak"
    compose("exec", "-T", "zaxira", "sh", "-c", "rm -rf /zaxira/*")
    zaxira("hozir")
    xabarlar.kut("TUZALDI: Zaxira nusxa")
    zaxira("hozir", muhit=["BACKUP_REMOTE=sftp:yoq@s3:/yoq"])
    xabarlar.kut("MUAMMO: Serverdan tashqaridagi zaxira")
    zaxira("hozir")
    xabarlar.kut("TUZALDI: Serverdan tashqaridagi zaxira")
    otdi("buzilgan ombor va ishlamayotgan tashqi xotira: xabar ketdi, tashqi nusxa butun qoldi")


# --- Kuzatuv ---

class Xabarlar:
    """Soxta Telegram'ga shu serverdan kelgan yangi xabarlar."""

    def __init__(self, server):
        self._server = server
        self._korilgan = len(self._hammasi())

    def _hammasi(self):
        xom = compose("exec", "-T", "telegram", "wget", "-qO-", "http://127.0.0.1:8000/xabarlar")
        return [x["text"] for x in json.loads(xom) if x["text"].startswith(f"[{self._server}]")]

    def yangi(self):
        return "\n".join(self._hammasi()[self._korilgan:])

    def kut(self, matn, soniya=60):
        """Matn ko'ringuncha kutadi, oldingilari qayta hisobga olinmaydi."""
        kut(lambda: matn in self.yangi(), f"xabar: {matn}. Kelganlari: {self.yangi()}", soniya)
        self._korilgan = len(self._hammasi())


def kuzatuv():
    for loyiha in (LOYIHA, JUDGE):
        holat = compose("exec", "-T", "kuzatuv", "python", "-I", "/app/kuzatuv.py", "--holat", loyiha=loyiha, kod=None)
        # Caddy'ning ichki markazi sertifikatni 12 soatga beradi, shuning uchun bu tekshiruv sinovda doim muammo ko'rsatadi
        yomon = [q for q in holat.splitlines() if not q.endswith(": joyida")]
        assert len(yomon) == 1 and yomon[0].startswith("HTTPS sertifikat: 0 kundan keyin tugaydi"), holat
    assert int(compose("exec", "-T", "telegram", "wget", "-qO-", "http://127.0.0.1:8000/pinglar")) > 0
    otdi("ikkala serverda hamma tekshiruv ishlaydi, tashqi ping boryapti")

    sayt, tashqi = Xabarlar("sayt serveri"), Xabarlar("tekshiruvchi serveri")
    ish("docker", "restart", f"{LOYIHA}-web-1")
    time.sleep(12)
    assert not sayt.yangi() and not tashqi.yangi(), "qisqa uzilish xabar bermasligi kerak"

    compose("stop", "web")
    sayt.kut("MUAMMO: Sayt: ulanib bo'lmadi")
    tashqi.kut("MUAMMO: Sayt (tashqaridan): ulanib bo'lmadi")
    time.sleep(10)
    assert not sayt.yangi() and not tashqi.yangi(), "bitta muammo uchun bitta xabar"
    compose("start", "web")
    sayt.kut("TUZALDI: Sayt")
    tashqi.kut("TUZALDI: Sayt (tashqaridan)")

    compose("stop", "backend")
    sayt.kut("MUAMMO: Server (backend): javob bermayapti")
    tashqi.kut("server javob bermayapti (HTTP 502)")
    sorov("/?pin=482913&kod=MAXFIYKOD")
    sorov("/api/games/pin/482913?kod=MAXFIYKOD", X_Player_Token="MAXFIYTOKEN", Cookie="refresh_token=MAXFIYCOOKIE", Authorization="Bearer MAXFIYJWT")
    compose("start", "backend")
    sayt.kut("TUZALDI: Server (backend)", 90)
    tashqi.kut("TUZALDI: Sayt (tashqaridan)")

    compose("stop", "worker", loyiha=JUDGE)
    sayt.kut("MUAMMO: Kod tekshiruvchi")
    compose("start", "worker", loyiha=JUDGE)
    sayt.kut("TUZALDI: Kod tekshiruvchi", 90)

    for _ in range(3):
        subprocess.run(["docker", "exec", f"{LOYIHA}-redis-1", "redis-cli", "shutdown", "nosave"], capture_output=True)
        kut(lambda: "PONG" in ish("sh", "-c", f"docker exec {LOYIHA}-redis-1 redis-cli ping || true"), "redis qayta yonishi")
        time.sleep(2)
    sayt.kut("o'chib yondi: redis")
    compose("stop", "zaxira")
    sayt.kut("MUAMMO: Konteyner: ishlamayapti: zaxira", 90)
    compose("up", "-d")
    sayt.kut("TUZALDI: Konteyner", 90)
    otdi("sayt, backend, tekshiruvchi, qayta yonish va to'xtagan konteyner: har biriga boshida va oxirida bitta xabar")


def jurnallar():
    web = compose("logs", "--no-log-prefix", "web")
    assert "/api/games/pin/***" in web and '"status":502' in web, "so'rovlar jurnalga yozilmayapti"
    for loyiha in (LOYIHA, JUDGE):
        hammasi = compose("logs", loyiha=loyiha)
        topildi = [s for s in ("MAXFIY", "482913", *sirlar.values()) if s in hammasi]
        assert not topildi, f"jurnalda maxfiy qiymat: {len(topildi)} ta"
        for id_ in compose("ps", "-aq", loyiha=loyiha).split():
            c = json.loads(ish("docker", "inspect", id_))[0]
            nom = c["Config"]["Labels"]["com.docker.compose.service"]
            jurnal = c["HostConfig"]["LogConfig"]
            if nom not in ("telegram", "s3"):
                assert jurnal == {"Type": "json-file", "Config": {"max-file": "3", "max-size": "10m"}}, (nom, jurnal)
    for iz in ("refresh_token", "Bearer", "Player-Token", "kod=", "pin="):
        assert iz.lower() not in web.lower(), f"web jurnalida {iz}"
    assert not re.search(r"/games/pin/\d", web)
    otdi("jurnallarda token, cookie, PIN va QR kodi yo'q, hamma xizmatda jurnal aylanadi")


if args.ochir:
    ochirish()
    sys.exit()
boshlandi = time.time()
try:
    qismlar = (yoqish, https, soxta_manzil, oyin, tiklash, qulf, buzuq_zaxira, kuzatuv, jurnallar)
    if args.davom:
        saqlangan = dict(q.split("=", 1) for q in (papka / f"{LOYIHA}.env").read_text().splitlines())
        sirlar = {nom: saqlangan[nom] for nom in sirlar}
        qismlar = [q for q in qismlar if q.__name__ in args.davom]
    for qism in qismlar:
        print(f"--- {qism.__name__}", flush=True)
        qism()
    print(f"HAMMASI O'TDI ({time.time() - boshlandi:.0f} soniya)")
finally:
    if not args.qoldir and not args.davom:
        ochirish()
