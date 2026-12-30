"""Kuzatuvning tez testlari: Docker'siz, soxta soat va soxta Telegram bilan. Kerak: python3, openssl.

  python3 server/sinov/test_kuzatuv.py
"""
import contextlib
import io
import json
import os
import pathlib
import socketserver
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import types
import unittest
from unittest import mock

BU = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(BU), str(BU.parent / "kuzatuv")]
import kuzatuv  # noqa: E402
from kuzatuv import KUN, SOAT, Kuzatuvchi, Muammo, Nomalum, Tekshiruv  # noqa: E402
from soxta_telegram import Soxta  # noqa: E402

TOKEN = "123456:MAXFIY-token"


class Asos(unittest.TestCase):

    def setUp(self):
        papka = tempfile.TemporaryDirectory()
        self.addCleanup(papka.cleanup)
        self.papka = pathlib.Path(papka.name)
        self.telegram = Soxta()
        threading.Thread(target=self.telegram.serve_forever, daemon=True).start()
        self.addCleanup(self.telegram.server_close)
        self.addCleanup(self.telegram.shutdown)
        self.jurnal = io.StringIO()
        chiqish = contextlib.redirect_stdout(self.jurnal)
        chiqish.__enter__()
        self.addCleanup(chiqish.__exit__, None, None, None)
        self.vaqt = 1_800_000_000.0

    def tearDown(self):
        self.assertNotIn("MAXFIY", self.jurnal.getvalue())

    def mijoz(self):
        return kuzatuv.Telegram(TOKEN, "42", f"http://127.0.0.1:{self.telegram.server_port}")

    def kuzatuvchi(self, *tekshiruvlar, telegram=None):
        k = Kuzatuvchi("sinov", tekshiruvlar, telegram or self.mijoz(), self.papka / "holat.json", soat=lambda: self.vaqt)
        k._holat["navbat"] = []
        return k

    def yur(self, k, soniya):
        for _ in range(round(soniya / 30)):
            self.vaqt += 30
            k.qadam()

    @property
    def matnlar(self):
        return [x["text"].removeprefix("[sinov]\n") for x in self.telegram.xabarlar]

    def boshi_va_oxiri(self, ishla, buz, tuzat, matn, kutish=0):
        """Muammo boshlanganda bitta, tugaganda bitta xabar."""
        k = self.kuzatuvchi(Tekshiruv("t", "Nom", ishla, kutish))
        self.yur(k, 300)
        self.assertEqual(self.matnlar, [])
        buz()
        self.yur(k, max(kutish, 60) + 600)
        self.assertEqual(len(self.matnlar), 1, self.matnlar)
        self.assertRegex(self.matnlar[0], f"^MUAMMO: Nom: .*{matn}")
        tuzat()
        self.yur(k, 300)
        self.assertEqual(len(self.matnlar), 2, self.matnlar)
        self.assertRegex(self.matnlar[1], r"^TUZALDI: Nom \(\d+ daqiqa davom etdi\)$")


class Xabarlar(Asos):

    def setUp(self):
        super().setUp()
        self.natija = None
        self.t = Tekshiruv("t", "Nom", self.ishla, 90)

    def ishla(self, ochiq):
        if isinstance(self.natija, Exception):
            raise self.natija
        return self.natija

    def test_qisqa_uzilish_xabar_bermaydi(self):
        k = self.kuzatuvchi(self.t)
        for _ in range(10):
            self.natija = Muammo("yo'q")
            self.yur(k, 60)
            self.natija = None
            self.yur(k, 30)
        self.assertEqual(self.matnlar, [])

    def test_eslatma_har_olti_soatda(self):
        k = self.kuzatuvchi(self.t)
        self.natija = Muammo("yo'q")
        self.yur(k, 13 * SOAT)
        self.assertEqual([m.split(":")[0] for m in self.matnlar], ["MUAMMO", "HALI HAM", "HALI HAM"])
        self.assertIn("6 soatdan beri", self.matnlar[1])

    def test_tiklanish_barqaror_bolguncha_aytilmaydi(self):
        k = self.kuzatuvchi(self.t)
        self.natija = Muammo("yo'q")
        self.yur(k, 300)
        for _ in range(20):  # bir lahza yonib, yana o'chadi
            self.natija = None
            self.yur(k, 30)
            self.natija = Muammo("yo'q")
            self.yur(k, 30)
        self.assertEqual(len(self.matnlar), 1, self.matnlar)

    def test_bir_paytdagi_muammolar_bitta_xabarda(self):
        k = self.kuzatuvchi(self.t, Tekshiruv("u", "Boshqa", self.ishla, 90))
        self.natija = Muammo("yo'q")
        self.yur(k, 300)
        self.assertEqual(self.matnlar, ["MUAMMO: Nom: yo'q\nMUAMMO: Boshqa: yo'q"])

    def test_kuzatuv_qayta_yonsa_takrorlamaydi_va_tugaganini_aytadi(self):
        self.natija = Muammo("yo'q")
        self.yur(self.kuzatuvchi(self.t), 300)
        yangi = Kuzatuvchi("sinov", [self.t], self.mijoz(), self.papka / "holat.json", soat=lambda: self.vaqt)
        self.yur(yangi, 300)
        self.assertEqual(len(self.matnlar), 1)
        self.natija = None
        self.yur(yangi, 300)
        self.assertRegex(self.matnlar[1], "^TUZALDI")

    def test_telegram_ishlamasa_xabar_keyin_ketadi(self):
        k = self.kuzatuvchi(self.t)
        self.telegram.kod = 502
        self.natija = Muammo("yo'q")
        self.yur(k, 300)
        self.assertEqual(self.matnlar, [])
        self.natija = None
        self.yur(k, 300)
        self.telegram.kod = 200
        self.yur(k, 30)
        self.assertEqual(len(self.matnlar), 1)
        self.assertRegex(self.matnlar[0], "^MUAMMO.*\nTUZALDI")
        self.assertIn("HTTP 502", self.jurnal.getvalue())

    def test_noma_lum_holatni_ozgartirmaydi(self):
        k = self.kuzatuvchi(self.t)
        self.natija = Muammo("yo'q")
        self.yur(k, 300)
        self.natija = Nomalum()
        self.yur(k, 600)
        self.assertEqual(len(self.matnlar), 1)

    def test_kutilmagan_xato_kuzatuvni_toxtatmaydi(self):
        k = self.kuzatuvchi(self.t)
        self.natija = ValueError(TOKEN)
        self.yur(k, 300)
        self.assertEqual(self.matnlar, ["MUAMMO: Nom: tekshirib bo'lmadi (ValueError)"])

    def test_telegram_sozlanmagan_yoki_yetib_bolmaydi(self):
        self.natija = Muammo("yo'q")
        self.yur(self.kuzatuvchi(self.t, telegram=kuzatuv.Telegram("", "")), 300)
        self.assertIn("MUAMMO: Nom: yo'q", self.jurnal.getvalue())
        # Port yopiq, manzil buzuq: ikkalasida ham token jurnalga tushmaydi (tearDown)
        for api in ("http://127.0.0.1:1", "http://127.0.0.1:1/bo sh"):
            self.assertFalse(kuzatuv.Telegram(TOKEN, "42", api).yubor("x"))
        self.assertIn("ConnectionRefusedError", self.jurnal.getvalue())

    def test_chat_id(self):
        self.assertEqual(self.mijoz().suhbatlar(), {42: "Sinov"})


class Tekshiruvlar(Asos):

    def test_disk(self):
        band = [50]
        def statvfs(_):
            return types.SimpleNamespace(f_blocks=100, f_bavail=100 - band[0], f_frsize=1024 ** 3, f_files=100, f_favail=90)
        with mock.patch("os.statvfs", statvfs):
            self.boshi_va_oxiri(kuzatuv.disk, lambda: band.__setitem__(0, 86), lambda: band.__setitem__(0, 70), "86 foiz band, 14.0 GB", 60)
            # Chegarada tebranish: 83 foiz yangi muammo emas, lekin e'lon qilingani ham tugamagan
            band[0] = 83
            self.assertIsNone(kuzatuv.disk(False))
            self.assertIsNotNone(kuzatuv.disk(True))

    def test_xotira(self):
        fayl = self.papka / "meminfo"
        def bosh(foiz):
            fayl.write_text(f"MemTotal: 4000000 kB\nMemFree: 1 kB\nMemAvailable: {40000 * foiz} kB\nHugePages_Total: 0\n")
        bosh(50)
        with mock.patch("kuzatuv.MEMINFO", fayl):
            self.boshi_va_oxiri(kuzatuv.xotira, lambda: bosh(5), lambda: bosh(40), "5 foiz", 300)

    def zaxira_fayli(self, nom, matn):
        (self.papka / nom).write_text(str(matn))

    def test_zaxira_xato(self):
        self.zaxira_fayli("oxirgi_yaxshi", int(time.time()))
        z = kuzatuv.Zaxira(self.papka)
        self.boshi_va_oxiri(z.mahalliy, lambda: self.zaxira_fayli("xato", "disk to'lgan"), lambda: (self.papka / "xato").unlink(),
                            "disk to'lgan")

    def test_zaxira_eskirgan(self):
        self.zaxira_fayli("oxirgi_yaxshi", int(time.time()))
        z = kuzatuv.Zaxira(self.papka)
        self.boshi_va_oxiri(z.mahalliy, lambda: self.zaxira_fayli("oxirgi_yaxshi", int(time.time() - 30 * SOAT)),
                            lambda: self.zaxira_fayli("oxirgi_yaxshi", int(time.time())), "30 soat oldin")

    def test_zaxira_hali_yoq(self):
        k = self.kuzatuvchi(Tekshiruv("z", "Zaxira", kuzatuv.Zaxira(self.papka).mahalliy, 0))
        self.yur(k, SOAT)
        self.assertEqual(self.matnlar, [])
        self.yur(k, 2 * SOAT)
        self.assertEqual(self.matnlar, ["MUAMMO: Zaxira: hali birorta ham nusxa olinmagan"])

    def test_tashqi_zaxira(self):
        self.zaxira_fayli("tashqi", "sozlangan")
        self.zaxira_fayli("tashqi_yaxshi", int(time.time()))
        z = kuzatuv.Zaxira(self.papka)
        self.boshi_va_oxiri(z.tashqi, lambda: self.zaxira_fayli("tashqi_xato", "yangilanmadi"),
                            lambda: (self.papka / "tashqi_xato").unlink(), "yangilanmadi")
        self.telegram.xabarlar.clear()
        self.zaxira_fayli("tashqi", "sozlanmagan")
        self.yur(self.kuzatuvchi(Tekshiruv("t", "Tashqi", z.tashqi, 0)), 8 * KUN)
        self.assertEqual([m.split(":")[0] for m in self.matnlar], ["MUAMMO", "HALI HAM"], "haftada bir eslatma")

    def test_konteynerlar(self):
        fayl, qayta = self.papka / "royxat.json", [5]
        joyida = [True]
        def yozib(ishla):
            def yangi(ochiq):
                fayl.write_text(json.dumps({"vaqt": self.vaqt, "konteynerlar": [
                    {"id": "a", "nom": "redis", "qayta": qayta[0], "joyida": joyida[0]},
                    {"id": "b", "nom": "web", "qayta": 0, "joyida": False}]}))
                return ishla(ochiq)
            return yangi
        k = kuzatuv.Konteynerlar(fayl)
        with mock.patch("kuzatuv.time.time", lambda: self.vaqt):
            kuzat = self.kuzatuvchi(Tekshiruv("q", "Konteynerlar", yozib(k.qayta_yonish), 0))
            self.yur(kuzat, 300)
            qayta[0] += 2
            self.yur(kuzat, 300)
            self.assertEqual(self.matnlar, [], "ikki marta qayta yonish hali muammo emas")
            qayta[0] += 1
            self.yur(kuzat, 60)
            self.assertRegex(self.matnlar[0], "martadan ko'p o'chib yondi: redis$")
            self.yur(kuzat, 20 * 60)
            self.assertEqual(len(self.matnlar), 2)
            self.assertRegex(self.matnlar[1], "^TUZALDI")
            self.telegram.xabarlar.clear()
            self.boshi_va_oxiri(yozib(k.toxtagan), lambda: joyida.__setitem__(0, False), lambda: joyida.__setitem__(0, True),
                                "ishlamayapti: redis$", 300)
            self.telegram.xabarlar.clear()
            fayl.unlink()
            self.yur(self.kuzatuvchi(Tekshiruv("q", "Konteynerlar", k.qayta_yonish, 0)), 600)
            self.assertRegex(self.matnlar[0], "xizmati ishlamayapti")

    def test_judge(self):
        javob = [b""]
        class Redis(socketserver.StreamRequestHandler):
            def handle(self):
                for matn in (b"+OK\r\n", javob[0]):
                    self.rfile.read1(4096)
                    self.wfile.write(matn)
        server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Redis)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        def jim(*vaqtlar):
            javob[0] = b"*%d\r\n" % len(vaqtlar) + b"".join(
                b"*4\r\n$4\r\nname\r\n$1\r\nw\r\n$4\r\nidle\r\n:%d\r\n" % ms for ms in vaqtlar)
        jim(500)
        ishla = kuzatuv.judge(server.server_address, "p")
        self.boshi_va_oxiri(ishla, lambda: jim(90_000), lambda: jim(90_000, 200), "90 soniyadan beri jim", 90)
        jim()
        self.assertIn("ulanmagan", ishla(False).matn)
        javob[0] = b"-NOGROUP yo'q\r\n"
        self.assertIn("ulanmagan", ishla(False).matn)
        self.assertIn("sozlanmagan", kuzatuv.judge(server.server_address, "")(False).matn)
        with self.assertRaises(Nomalum):
            kuzatuv.judge(("127.0.0.1", 1), "p")(False)

    def test_sayt_backend_va_sertifikat(self):
        javob = {"/": (200, b'<div id="root">'), "/api/auth/me": (401, b"{}"), "/actuator/health": (200, b'{"status":"UP"}')}
        class Sayt(socketserver.StreamRequestHandler):
            def handle(self):
                yol = self.rfile.readline().split()[1].decode()
                while self.rfile.readline().strip():
                    pass
                kod, tana = javob[yol]
                self.wfile.write(b"HTTP/1.1 %d x\r\nContent-Length: %d\r\n\r\n%s" % (kod, len(tana), tana))

        def sertifikat(kun):
            fayl = self.papka / f"{kun}.pem"
            subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes",
                            "-keyout", str(fayl) + ".key", "-out", str(fayl), "-subj", "/CN=localhost", "-days", str(kun),
                            "-addext", "subjectAltName=DNS:localhost"], check=True, capture_output=True)
            return fayl

        qisqa, uzun = sertifikat(5), sertifikat(60)
        birga = self.papka / "ca.pem"
        birga.write_text(qisqa.read_text() + uzun.read_text())
        kontekst = [None]
        def tanla(fayl):
            kontekst[0] = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            kontekst[0].load_cert_chain(fayl, str(fayl) + ".key")

        class Tls(socketserver.ThreadingTCPServer):
            def get_request(self):
                ulanish, manzil = super().get_request()
                return kontekst[0].wrap_socket(ulanish, server_side=True), manzil

            def handle_error(self, *_):
                pass
        server = Tls(("127.0.0.1", 0), Sayt)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

        tanla(uzun)
        s = kuzatuv.Sayt("localhost", server.server_address, api=True)
        with mock.patch.dict(os.environ, MONITOR_CA=str(birga)):
            self.boshi_va_oxiri(s.sertifikat, lambda: tanla(qisqa), lambda: tanla(uzun), "5 kundan keyin tugaydi", 300)
        self.assertIn("yaroqsiz", s.sertifikat(False).matn, "ishonchsiz sertifikat")
        self.telegram.xabarlar.clear()
        self.boshi_va_oxiri(s.ochiladimi, lambda: javob.update({"/api/auth/me": (502, b"")}),
                            lambda: javob.update({"/api/auth/me": (401, b"{}")}), "server javob bermayapti .HTTP 502", 90)
        with self.assertRaises(Nomalum):
            kuzatuv.Sayt("localhost", ("127.0.0.1", 1)).sertifikat(False)
        self.assertIn("ulanib bo'lmadi", kuzatuv.Sayt("localhost", ("127.0.0.1", 1)).ochiladimi(False).matn)

        oddiy = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Sayt)
        threading.Thread(target=oddiy.serve_forever, daemon=True).start()
        self.addCleanup(oddiy.server_close)
        self.addCleanup(oddiy.shutdown)
        self.telegram.xabarlar.clear()
        self.boshi_va_oxiri(kuzatuv.backend(f"http://127.0.0.1:{oddiy.server_address[1]}/actuator/health"),
                            lambda: javob.update({"/actuator/health": (503, b'{"status":"DOWN"}')}),
                            lambda: javob.update({"/actuator/health": (200, b'{"status":"UP"}')}), "nosog'lom .HTTP 503", 90)
        self.assertIn("javob bermayapti", kuzatuv.backend("http://127.0.0.1:1/")(False).matn)


if __name__ == "__main__":
    unittest.main()
