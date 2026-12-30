"""Sinov uchun soxta Telegram: kelgan xabarlarni saqlaydi. GET /xabarlar ro'yxatni, GET /pinglar tashqi ping sonini qaytaradi."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Soxta(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port=0, manzil="127.0.0.1"):
        super().__init__((manzil, port), Javobchi)
        self.xabarlar, self.yollar, self.pinglar, self.kod = [], [], 0, 200


class Javobchi(BaseHTTPRequestHandler):

    def do_GET(self):
        if self.path == "/ping":
            self.server.pinglar += 1
        self._javob(200, self.server.pinglar if self.path == "/pinglar" else self.server.xabarlar)

    def do_POST(self):
        tana = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.yollar.append(self.path)
        if self.server.kod != 200:
            return self._javob(self.server.kod, {"ok": False})
        if self.path.endswith("/getUpdates"):
            return self._javob(200, {"ok": True, "result": [{"message": {"chat": {"id": 42, "first_name": "Sinov"}}}]})
        self.server.xabarlar.append(tana)
        self._javob(200, {"ok": True})

    def _javob(self, kod, tana):
        tana = json.dumps(tana).encode()
        self.send_response(kod)
        self.send_header("Content-Length", str(len(tana)))
        self.end_headers()
        self.wfile.write(tana)

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    Soxta(8000, "0.0.0.0").serve_forever()
