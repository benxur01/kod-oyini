"""Docker Engine API ning kerakli qismi, unix soketi orqali. Qo'shimcha kutubxonasiz."""
import http.client
import json
import socket
import struct
import time
import urllib.parse

API = "/v1.44"


class DockerError(Exception):
    """Docker ishlamadi yoki rad etdi. Bu o'quvchining aybi emas."""

    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class _UnixConnection(http.client.HTTPConnection):

    def __init__(self, path, timeout):
        super().__init__("docker", timeout=timeout)
        self._path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self._path)


class Docker:

    def __init__(self, path):
        self._path = path

    def call(self, method, path, body=None, query=None, timeout=30):
        connection = _UnixConnection(self._path, timeout)
        try:
            connection.request(method, self._url(path, query), None if body is None else json.dumps(body),
                               {"Content-Type": "application/json"})
            response = connection.getresponse()
            raw = response.read()
        except (OSError, http.client.HTTPException) as e:
            raise DockerError(f"{method} {path}: {type(e).__name__}") from e
        finally:
            connection.close()
        if response.status >= 400:
            raise DockerError(f"{method} {path}: {response.status} {raw[:300].decode(errors='replace')}",
                              response.status)
        return json.loads(raw) if raw else None

    def attach(self, container_id):
        """Konteynerning stdin va stdout'iga ulangan oqim."""
        connection = _UnixConnection(self._path, 30)
        path = f"/containers/{container_id}/attach"
        try:
            connection.request("POST", self._url(path, {"stream": 1, "stdin": 1, "stdout": 1}),
                               headers={"Connection": "Upgrade", "Upgrade": "tcp"})
            sock = connection.sock
            head = b""
            while not head.endswith(b"\r\n\r\n"):
                byte = sock.recv(1)
                if not byte or len(head) > 8192:
                    raise DockerError("attach: javob tushunarsiz")
                head += byte
            if b" 101 " not in head.split(b"\r\n", 1)[0]:
                raise DockerError("attach: " + head.split(b"\r\n", 1)[0].decode(errors="replace"))
            return Attached(sock)
        except OSError as e:
            connection.close()
            raise DockerError(f"attach: {type(e).__name__}") from e
        except DockerError:
            connection.close()
            raise

    def remove(self, container_id):
        try:
            self.call("DELETE", f"/containers/{container_id}", query={"force": "true", "v": "true"})
        except DockerError as e:
            # 404: o'zi o'chib bo'lgan (AutoRemove), 409: hozir o'chirilyapti
            if e.status not in (404, 409):
                raise

    @staticmethod
    def _url(path, query):
        return API + path + ("?" + urllib.parse.urlencode(query) if query else "")


class Attached:
    """Docker'ning kadrlangan oqimi: 1 bayt manba, 3 bayt bo'sh, 4 bayt uzunlik."""

    def __init__(self, sock):
        self._sock = sock
        self._raw = bytearray()
        self._text = bytearray()

    def write(self, data, deadline):
        self._sock.settimeout(max(0.01, deadline - time.monotonic()))
        self._sock.sendall(data)

    def read_line(self, deadline, limit):
        """@return qator, oqim tugasa None. Vaqt tugasa TimeoutError, juda uzun qatorda ValueError."""
        while True:
            end = self._text.find(b"\n")
            if end >= 0:
                line = bytes(self._text[:end])
                del self._text[:end + 1]
                return line
            if len(self._text) > limit or len(self._raw) > limit:
                raise ValueError("qator juda uzun")
            left = deadline - time.monotonic()
            if left <= 0:
                raise TimeoutError
            self._sock.settimeout(left)
            chunk = self._sock.recv(65536)
            if not chunk:
                return None
            self._raw += chunk
            self._split_frames()

    def _split_frames(self):
        while len(self._raw) >= 8:
            source, size = struct.unpack(">BxxxI", self._raw[:8])
            if len(self._raw) < 8 + size:
                return
            if source == 1:
                self._text += self._raw[8:8 + size]
            del self._raw[:8 + size]

    def close(self):
        self._sock.close()
