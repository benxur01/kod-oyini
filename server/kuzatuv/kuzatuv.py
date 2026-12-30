"""Serverni kuzatadi va muammoni Telegram'ga yozadi. docs/server.md, "Kuzatuv".

  kuzatuv.py                 doimiy ishlaydi
  kuzatuv.py --holat         hamma narsani bir marta tekshirib, ekranga chiqaradi
  kuzatuv.py --sinov         Telegram'ga sinov xabari yuboradi
  kuzatuv.py --chat-id       botga yozgan suhbatlarning id sini ko'rsatadi
  kuzatuv.py --konteynerlar  Docker'dan konteynerlar ro'yxatini faylga yozib turadi (alohida, tarmoqsiz konteynerda)

Nimani tekshirish muhitdan tanlanadi: qiymati berilmagan tekshiruv o'tkazib yuboriladi. Bir xil skript sayt serverida ham,
tekshiruvchi (judge) serverida ham ishlaydi: server o'zining o'chganini o'zi ayta olmaydi, buni ikkinchisi aytadi.
"""
import http.client
import json
import os
import pathlib
import signal
import socket
import ssl
import sys
import time
import urllib.parse
from dataclasses import dataclass
from typing import Callable

DAQIQA, SOAT, KUN = 60, 3600, 86400
# Muammo shuncha vaqt tinimsiz ko'rinmay tursa, tugagan hisoblanadi
TUZALISH = 60
QAYTA_YONISH_OYNASI, QAYTA_YONISH_SONI = 15 * DAQIQA, 3
DISK_CHEGARA, DISK_TUZALDI = 85, 80
XOTIRA_CHEGARA, XOTIRA_TUZALDI = 10, 15
SERTIFIKAT_KUN = 10
MEMINFO = pathlib.Path("/proc/meminfo")
ZAXIRA_MUDDATI, TASHQI_MUDDATI = 26 * SOAT, 50 * SOAT


def yoz(matn):
    print(time.strftime("%F %T"), matn, flush=True)


class Nomalum(Exception):
    """Hozir tekshirib bo'lmadi va bu boshqa tekshiruvning ishi: holat o'zgarmaydi."""


@dataclass(frozen=True)
class Muammo:
    matn: str
    kutish: float | None = None   # None: tekshiruvning odatdagisi
    eslatma: float | None = None


@dataclass(frozen=True)
class Tekshiruv:
    nomi: str
    sarlavha: str
    ishla: Callable               # ishla(ochiq) -> None (joyida) yoki Muammo. ochiq: hozir muammo e'lon qilinganmi
    kutish: float                 # muammo shuncha davom etsagina xabar ketadi: server 30 soniya qayta yonsa, jim


# --- Aloqa ---

def soz(url, tana=None, manzil=None, tekshir=True, timeout=10):
    """HTTP(S) so'rov, yo'naltirishlarsiz. @param manzil (host, port): nom o'rniga shu yerga ulanadi. @return (kod, tana)"""
    qism = urllib.parse.urlsplit(url)
    port = qism.port or (443 if qism.scheme == "https" else 80)
    aloqa = http.client.HTTPConnection(qism.hostname, port, timeout=timeout)
    ulanish = socket.create_connection(manzil or (qism.hostname, port), timeout)
    try:
        if qism.scheme == "https":
            ulanish = tls(tekshir).wrap_socket(ulanish, server_hostname=qism.hostname)
        aloqa.sock = ulanish
        yol = (qism.path or "/") + (f"?{qism.query}" if qism.query else "")
        aloqa.request("POST" if tana is not None else "GET", yol, None if tana is None else json.dumps(tana).encode(),
                      {"Host": qism.netloc.rpartition("@")[2], "Content-Type": "application/json",
                       "User-Agent": "kod-oyini-kuzatuv"})
        javob = aloqa.getresponse()
        return javob.status, javob.read(1024 * 1024)
    finally:
        ulanish.close()


def tls(tekshir=True):
    kontekst = ssl.create_default_context(cafile=os.environ.get("MONITOR_CA") or None)
    if not tekshir:
        kontekst.check_hostname = False
        kontekst.verify_mode = ssl.CERT_NONE
    return kontekst


class Telegram:
    """Token faqat shu yerda. Xato matnida manzil (demak token ham) bo'lishi mumkin, shuning uchun faqat turi yoziladi."""

    def __init__(self, token, chat, api="https://api.telegram.org"):
        self._token, self._chat, self._api = token, chat, api.rstrip("/")
        self.sozlangan = bool(token and chat)

    def _chaqir(self, amal, tana):
        try:
            kod, javob = soz(f"{self._api}/bot{self._token}/{amal}", tana)
        except Exception as e:
            return None, type(e).__name__
        return (json.loads(javob) if kod == 200 else None), f"HTTP {kod}"

    def yubor(self, matn):
        if not self.sozlangan:
            return True
        javob, sabab = self._chaqir("sendMessage", {"chat_id": self._chat, "text": matn[:4000],
                                                    "link_preview_options": {"is_disabled": True}})
        if javob is None:
            yoz(f"Telegram'ga yuborilmadi: {sabab}")
        return javob is not None

    def suhbatlar(self):
        javob, sabab = self._chaqir("getUpdates", {})
        if javob is None:
            raise SystemExit(f"Telegram javob bermadi: {sabab}. TELEGRAM_BOT_TOKEN to'g'rimi?")
        topildi = {}
        for yangilik in javob["result"]:
            suhbat = (yangilik.get("message") or yangilik.get("my_chat_member") or {}).get("chat")
            if suhbat:
                topildi[suhbat["id"]] = suhbat.get("title") or suhbat.get("first_name") or ""
        return topildi


# --- Tekshiruvlar ---

class Sayt:
    """@param manzil None: haqiqiy DNS orqali, tashqaridan kelgan odamdek (judge serverida)"""

    def __init__(self, domen, manzil=None, api=False):
        self._url, self._manzil, self._api = f"https://{domen}", manzil, api
        self._host = urllib.parse.urlsplit(self._url).hostname

    def ochiladimi(self, ochiq):
        # Sertifikat xatosini alohida tekshiruv aytadi, bitta sabab uchun ikki xabar ketmasin
        try:
            kod, tana = soz(self._url + "/", manzil=self._manzil, tekshir=False)
        except OSError as e:
            return Muammo(f"ulanib bo'lmadi ({type(e).__name__})")
        if kod != 200 or b'id="root"' not in tana:
            return Muammo(f"kutilmagan javob (HTTP {kod})")
        if self._api:
            kod, _ = soz(self._url + "/api/auth/me", manzil=self._manzil, tekshir=False)
            if kod != 401:  # kirmagan odamga backendning to'g'ri javobi
                return Muammo(f"sahifa ochiladi, lekin server javob bermayapti (HTTP {kod})")
        return None

    def sertifikat(self, ochiq):
        port = urllib.parse.urlsplit(self._url).port or 443
        try:
            with socket.create_connection(self._manzil or (self._host, port), 10) as ulanish:
                with tls().wrap_socket(ulanish, server_hostname=self._host) as himoyalangan:
                    tugash = ssl.cert_time_to_seconds(himoyalangan.getpeercert()["notAfter"])
        except ssl.SSLCertVerificationError as e:
            return Muammo(f"yaroqsiz ({e.verify_message})")
        except OSError as e:
            raise Nomalum from e  # sayt ochilmayapti, uni boshqa tekshiruv aytadi
        kun = (tugash - time.time()) / KUN
        return Muammo(f"{kun:.0f} kundan keyin tugaydi, o'zi yangilanmayapti") if kun < SERTIFIKAT_KUN else None


def backend(url):
    def ishla(ochiq):
        try:
            kod, tana = soz(url)
        except OSError as e:
            return Muammo(f"javob bermayapti ({type(e).__name__})")
        if kod == 200 and json.loads(tana).get("status") == "UP":
            return None
        return Muammo(f"nosog'lom (HTTP {kod}): baza yoki Redis ishlamayotgan bo'lishi mumkin")
    return ishla


def redis_sorov(manzil, *buyruqlar):
    """Juda kichik Redis mijozi: javoblar oddiy ro'yxat, son va matn."""
    with socket.create_connection(manzil, 5) as ulanish, ulanish.makefile("rb") as oqim:
        def oqi():
            qator = oqim.readline().rstrip()
            tur, qiymat = qator[:1], qator[1:]
            if tur == b"-":
                return RuntimeError(qiymat.decode())
            if tur == b"*":
                return [oqi() for _ in range(int(qiymat))]
            if tur == b"$":
                return oqim.read(int(qiymat) + 2)[:-2].decode() if int(qiymat) >= 0 else None
            if tur == b":":
                return int(qiymat)
            if tur == b"+":
                return qiymat.decode()
            raise ConnectionError("Redis javobi tushunarsiz")

        for buyruq in buyruqlar:
            ulanish.sendall(b"*%d\r\n" % len(buyruq) + b"".join(b"$%d\r\n%s\r\n" % (len(b), b) for b in map(str.encode, buyruq)))
            javob = oqi()
        return javob


def judge(manzil, parol):
    """Navbatni o'qiyotgan worker bormi. "judge" foydalanuvchisi bilan: unda bazaga ham, boshqa kalitlarga ham huquq yo'q."""
    def ishla(ochiq):
        if not parol:
            return Muammo("JUDGE_REDIS_PASSWORD sozlanmagan, javoblar baholanmaydi")
        try:
            javob = redis_sorov(manzil, ("AUTH", "judge", parol), ("XINFO", "CONSUMERS", "judge:jobs", "workers"))
        except OSError as e:
            raise Nomalum from e  # Redis'ning o'zi ishlamasa, buni backend tekshiruvi aytadi
        jim = [] if isinstance(javob, RuntimeError) else [dict(zip(w[::2], w[1::2]))["idle"] / 1000 for w in javob]
        if not jim:
            return Muammo("ulanmagan, javoblar baholanmaydi")
        return Muammo(f"{min(jim):.0f} soniyadan beri jim, javoblar baholanmaydi") if min(jim) > 15 else None
    return ishla


def disk(ochiq):
    # Konteynerning "/" i Docker turgan diskda: baza, loglar va zaxira ham shu yerda
    d = os.statvfs("/")
    band = 100 * (1 - d.f_bavail / d.f_blocks)
    inode = 100 * (1 - d.f_favail / d.f_files) if d.f_files else 0
    if max(band, inode) >= (DISK_TUZALDI if ochiq else DISK_CHEGARA):
        return Muammo(f"{max(band, inode):.0f} foiz band, {d.f_bavail * d.f_frsize / 1024 ** 3:.1f} GB bo'sh")
    return None


def xotira(ochiq):
    qatorlar = MEMINFO.read_text().splitlines()
    kb = {nom: int(qiymat.split()[0]) for nom, qiymat in (q.split(":") for q in qatorlar)}
    bosh = 100 * kb["MemAvailable"] / kb["MemTotal"]
    if bosh < (XOTIRA_TUZALDI if ochiq else XOTIRA_CHEGARA):
        return Muammo(f"{bosh:.0f} foiz ({kb['MemAvailable'] // 1024} MB) bo'sh qoldi")
    return None


class Zaxira:
    """zaxira.sh yozadigan belgi fayllar."""

    def __init__(self, papka):
        self._papka = pathlib.Path(papka)

    def _oqi(self, nom):
        try:
            return (self._papka / nom).read_text().strip()
        except FileNotFoundError:
            return None

    def mahalliy(self, ochiq):
        xato, vaqt = self._oqi("xato"), self._oqi("oxirgi_yaxshi")
        if xato:
            return Muammo(xato)
        if vaqt is None:
            return Muammo("hali birorta ham nusxa olinmagan", kutish=2 * SOAT)
        yosh = time.time() - int(vaqt)
        return Muammo(f"oxirgi yaxshi nusxa {yosh / SOAT:.0f} soat oldin olingan") if yosh > ZAXIRA_MUDDATI else None

    def tashqi(self, ochiq):
        if self._oqi("tashqi") == "sozlanmagan":
            return Muammo("sozlanmagan: server yo'qolsa, zaxira ham yo'qoladi (BACKUP_REMOTE)", kutish=0, eslatma=7 * KUN)
        xato, vaqt = self._oqi("tashqi_xato"), self._oqi("tashqi_yaxshi")
        if xato:
            return Muammo(xato)
        if vaqt and time.time() - int(vaqt) > TASHQI_MUDDATI:
            return Muammo(f"oxirgi marta {(time.time() - int(vaqt)) / SOAT:.0f} soat oldin yangilangan")
        return None


class Konteynerlar:
    """`--konteynerlar` yozgan fayl. Qayta yonishlar tarixi xotirada: kuzatuv qayta yonsa, sanoq noldan boshlanadi."""

    # Bularning ishlamayotganini alohida tekshiruvlar aytadi
    OZI = {"web", "backend"}

    def __init__(self, fayl):
        self._fayl = pathlib.Path(fayl)
        self._sanoq, self._yonishlar = {}, []

    def _oqi(self):
        try:
            malumot = json.loads(self._fayl.read_text())
        except (FileNotFoundError, ValueError):
            return None
        return malumot if time.time() - malumot["vaqt"] < 5 * DAQIQA else None

    def qayta_yonish(self, ochiq):
        malumot = self._oqi()
        if malumot is None:
            return Muammo("holati noma'lum: \"konteynerlar\" xizmati ishlamayapti", kutish=5 * DAQIQA)
        hozir = time.time()
        for k in malumot["konteynerlar"]:
            oldin = self._sanoq.get(k["id"])
            if oldin is not None and k["qayta"] > oldin:
                self._yonishlar += [(hozir, k["nom"])] * (k["qayta"] - oldin)
            self._sanoq[k["id"]] = k["qayta"]
        self._yonishlar = [(vaqt, nom) for vaqt, nom in self._yonishlar if hozir - vaqt < QAYTA_YONISH_OYNASI]
        nomlar = [nom for _, nom in self._yonishlar]
        yomon = sorted(nom for nom in set(nomlar) if nomlar.count(nom) >= QAYTA_YONISH_SONI)
        return Muammo(f"15 daqiqada {QAYTA_YONISH_SONI} martadan ko'p o'chib yondi: {', '.join(yomon)}") if yomon else None

    def toxtagan(self, ochiq):
        malumot = self._oqi()
        if malumot is None:
            raise Nomalum
        yomon = sorted(k["nom"] for k in malumot["konteynerlar"] if k["nom"] not in self.OZI and not k["joyida"])
        return Muammo(f"ishlamayapti: {', '.join(yomon)}") if yomon else None


def konteynerlar_yozuvchi(fayl, loyiha, oraliq):
    """Docker soketi faqat shu jarayonda. Konteynerida tarmoq yo'q: tashqaridan hech kim unga so'rov yubora olmaydi."""
    def sora(yol):
        aloqa = http.client.HTTPConnection("docker", timeout=10)
        aloqa.sock = socket.socket(socket.AF_UNIX)
        aloqa.sock.settimeout(10)
        aloqa.sock.connect("/var/run/docker.sock")
        try:
            aloqa.request("GET", yol)
            javob = aloqa.getresponse()
            tana = javob.read()
            if javob.status != 200:
                raise OSError(f"Docker: HTTP {javob.status}")
            return json.loads(tana)
        finally:
            aloqa.close()

    fayl = pathlib.Path(fayl)
    filtr = urllib.parse.quote(json.dumps({"label": [f"com.docker.compose.project={loyiha}", "com.docker.compose.oneoff=False"]}))
    while True:
        try:
            topildi = []
            for k in sora(f"/containers/json?all=1&filters={filtr}"):
                toliq = sora(f"/containers/{k['Id']}/json")
                if toliq["HostConfig"]["RestartPolicy"]["Name"] in ("", "no"):
                    continue
                holat = toliq["State"]
                topildi.append({"id": k["Id"], "nom": k["Labels"]["com.docker.compose.service"], "qayta": toliq["RestartCount"],
                                "joyida": holat["Running"] and holat.get("Health", {}).get("Status") != "unhealthy"})
            vaqtincha = fayl.with_suffix(".yangi")
            vaqtincha.write_text(json.dumps({"vaqt": time.time(), "konteynerlar": topildi}))
            vaqtincha.replace(fayl)
        except Exception as e:
            yoz(f"Konteynerlar ro'yxati olinmadi: {type(e).__name__}")
        time.sleep(oraliq)


# --- Xabarlar ---

class Kuzatuvchi:

    def __init__(self, server, tekshiruvlar, telegram, fayl, eslatma=6 * SOAT, tezlik=1.0, soat=time.time):
        """@param tezlik sinov uchun: hamma kutishlar shuncha barobar qisqaradi"""
        self._server, self._tekshiruvlar, self._telegram = server, tekshiruvlar, telegram
        self._fayl, self._eslatma, self._tezlik, self._soat = pathlib.Path(fayl), eslatma, tezlik, soat
        try:
            self._holat = json.loads(self._fayl.read_text())
        except (FileNotFoundError, ValueError):
            self._holat = {"muammolar": {}, "navbat": [f"Kuzatuv yoqildi: {', '.join(t.sarlavha for t in tekshiruvlar)}"]}

    def qadam(self):
        """Hammasini bir marta tekshiradi. Bir paytdagi yangiliklar bitta xabarda ketadi."""
        hozir, yangi = self._soat(), []
        for t in self._tekshiruvlar:
            yangi += self._bittasi(t, hozir)
        for matn in yangi:
            yoz(matn)
        # Telegram ishlamay tursa xabarlar yo'qolmaydi, tiklanganda birga ketadi
        self._holat["navbat"] = (self._holat["navbat"] + yangi)[-30:]
        self._saqla()
        if self._holat["navbat"] and self._telegram.yubor(f"[{self._server}]\n" + "\n".join(self._holat["navbat"])):
            self._holat["navbat"] = []
            self._saqla()

    def _bittasi(self, t, hozir):
        muammolar = self._holat["muammolar"]
        m = muammolar.get(t.nomi)
        try:
            natija = t.ishla(bool(m and m["aytilgan"]))
        except Nomalum:
            return []
        except Exception as e:
            natija = Muammo(f"tekshirib bo'lmadi ({type(e).__name__})")

        if natija is None:
            if not m:
                return []
            m["yaxshi"] = m.get("yaxshi") or hozir
            if m["aytilgan"] and hozir - m["yaxshi"] < TUZALISH / self._tezlik:
                return []
            del muammolar[t.nomi]
            return [f"TUZALDI: {t.sarlavha} ({davom(m['yaxshi'] - m['boshi'])} davom etdi)"] if m["aytilgan"] else []

        if not m:
            m = muammolar[t.nomi] = {"boshi": hozir, "aytilgan": None}
        m["yaxshi"] = None
        kutish = t.kutish if natija.kutish is None else natija.kutish
        eslatma = self._eslatma if natija.eslatma is None else natija.eslatma
        if not m["aytilgan"]:
            if hozir - m["boshi"] < kutish / self._tezlik:
                return []
            m["aytilgan"] = hozir
            return [f"MUAMMO: {t.sarlavha}: {natija.matn}"]
        if hozir - m["aytilgan"] < eslatma / self._tezlik:
            return []
        m["aytilgan"] = hozir
        return [f"HALI HAM: {t.sarlavha}: {natija.matn} ({davom(hozir - m['boshi'])}dan beri)"]

    def _saqla(self):
        vaqtincha = self._fayl.with_suffix(".yangi")
        vaqtincha.write_text(json.dumps(self._holat, ensure_ascii=False))
        vaqtincha.replace(self._fayl)


def davom(soniya):
    if soniya < SOAT:
        return f"{max(1, round(soniya / DAQIQA))} daqiqa"
    return f"{soniya / SOAT:.0f} soat" if soniya < 2 * KUN else f"{soniya / KUN:.0f} kun"


def tekshiruvlar(env):
    """Muhitga qarab ro'yxat: compose fayllari qaysi server ekanini shu qiymatlar bilan aytadi."""
    royxat = []
    if domen := env.get("DOMAIN"):
        ichki = env.get("MONITOR_WEB_HOST")  # sayt serverida: Caddy konteyneri. Judge serverida bo'sh
        port = urllib.parse.urlsplit(f"https://{domen}").port or 443
        sayt = Sayt(domen, (ichki, port) if ichki else None, api=not ichki)
        royxat.append(Tekshiruv("sayt", "Sayt" if ichki else "Sayt (tashqaridan)", sayt.ochiladimi, 90))
        royxat.append(Tekshiruv("sertifikat", "HTTPS sertifikat", sayt.sertifikat, 5 * DAQIQA))
    if url := env.get("MONITOR_BACKEND_URL"):
        royxat.append(Tekshiruv("backend", "Server (backend)", backend(url), 90))
    if (redis := env.get("MONITOR_REDIS_HOST")) and env.get("APP_JUDGE") != "none":
        royxat.append(Tekshiruv("judge", "Kod tekshiruvchi", judge((redis, 6379), env.get("JUDGE_REDIS_PASSWORD")), 90))
    if papka := env.get("MONITOR_BACKUP_DIR"):
        zaxira = Zaxira(papka)
        royxat.append(Tekshiruv("zaxira", "Zaxira nusxa", zaxira.mahalliy, 0))
        royxat.append(Tekshiruv("tashqi", "Serverdan tashqaridagi zaxira", zaxira.tashqi, 0))
    royxat.append(Tekshiruv("disk", "Disk", disk, DAQIQA))
    royxat.append(Tekshiruv("xotira", "Xotira", xotira, 5 * DAQIQA))
    konteynerlar = Konteynerlar(env.get("MONITOR_CONTAINERS_FILE", "/holat/konteyner/royxat.json"))
    royxat.append(Tekshiruv("qayta-yonish", "Konteynerlar", konteynerlar.qayta_yonish, 0))
    royxat.append(Tekshiruv("toxtagan", "Konteyner", konteynerlar.toxtagan, 5 * DAQIQA))
    return royxat


def main():
    env, buyruq = os.environ, sys.argv[1] if len(sys.argv) > 1 else ""
    oraliq = float(env.get("MONITOR_INTERVAL") or 30)
    holat = pathlib.Path(env.get("MONITOR_STATE_FILE", "/holat/kuzatuv/holat.json"))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    if buyruq == "--konteynerlar":
        konteynerlar_yozuvchi(env.get("MONITOR_CONTAINERS_FILE", "/holat/konteyner/royxat.json"), env["COMPOSE_PROJECT"], oraliq)
    if buyruq == "--tirikmi":
        sys.exit(time.time() - holat.stat().st_mtime > 5 * DAQIQA)

    server = env.get("MONITOR_NAME") or socket.gethostname()
    telegram = Telegram(env.get("TELEGRAM_BOT_TOKEN", ""), env.get("TELEGRAM_CHAT_ID", ""),
                        env.get("MONITOR_TELEGRAM_API") or "https://api.telegram.org")
    if buyruq == "--chat-id":
        for id_, nom in telegram.suhbatlar().items():
            print(id_, nom)
        return
    if buyruq == "--sinov":
        if not telegram.sozlangan:
            raise SystemExit("TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID bo'sh")
        sys.exit(not telegram.yubor(f"[{server}]\nSinov xabari: kuzatuv ulangan"))
    royxat = tekshiruvlar(env)
    if buyruq == "--holat":
        yomon = False
        for t in royxat:
            try:
                natija = t.ishla(False)
            except Nomalum:
                natija = Muammo("hozir tekshirib bo'lmadi")
            except Exception as e:
                natija = Muammo(f"tekshirib bo'lmadi ({type(e).__name__})")
            yomon |= natija is not None
            print(f"{t.sarlavha}: {natija.matn if natija else 'joyida'}")
        sys.exit(yomon)
    if buyruq:
        raise SystemExit(__doc__)

    if not telegram.sozlangan:
        yoz("Telegram sozlanmagan: muammolar faqat shu jurnalga yoziladi")
    kuzatuvchi = Kuzatuvchi(server, royxat, telegram, holat, float(env.get("MONITOR_REMIND_HOURS") or 6) * SOAT,
                            float(env.get("MONITOR_SPEED") or 1))
    ping, ping_vaqti = env.get("MONITOR_PING_URL"), 0
    while True:
        # Qadam qotib qolsa, jarayon o'chadi va Docker uni qayta yoqadi
        signal.alarm(4 * DAQIQA)
        kuzatuvchi.qadam()
        if ping and time.time() - ping_vaqti >= DAQIQA:
            ping_vaqti = time.time()
            try:
                soz(ping)
            except Exception as e:  # manzil maxfiy bo'lishi mumkin, faqat turi yoziladi
                yoz(f"Tashqi ping yuborilmadi: {type(e).__name__}")
        time.sleep(oraliq)


if __name__ == "__main__":
    main()
