"""Loopback HTTP. Called by bpy.app.timers without spawning Python threads."""

import hmac
import json
import re
import secrets
import socket
from time import monotonic


ORIGIN = re.compile(r"https://plyta-git\.github\.io|http://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?")
MAX_BODY = 8 * 1024 * 1024 + 65536


def response(status, origin, data=None):
    body = b"" if data is None else json.dumps(data).encode()
    headers = [
        f"HTTP/1.1 {status}",
        "Connection: close",
        "Content-Type: application/json",
        "Cache-Control: no-store",
        f"Content-Length: {len(body)}",
        f"Access-Control-Allow-Origin: {origin}",
        "Access-Control-Allow-Private-Network: true",
        "Access-Control-Allow-Headers: Authorization, Content-Type",
        "Access-Control-Allow-Methods: POST, OPTIONS",
        "Access-Control-Max-Age: 600",
    ]
    return ("\r\n".join(headers) + "\r\n\r\n").encode() + body


class Request:
    def __init__(self, client):
        self.client = client
        client.setblocking(False)
        self.started = monotonic()
        self.data = bytearray()
        self.out = None

    def service(self, server):
        if monotonic() - self.started > 12:
            return False
        if self.out is None:
            data = self.client.recv(1024 * 1024)
            if not data:
                return False
            self.data.extend(data)
            end = self.data.find(b"\r\n\r\n", 0, 16384)
            if end < 0:
                return len(self.data) < 16384
            lines = self.data[:end].decode("ascii").split("\r\n")
            headers = {}
            for line in lines[1:]:
                key, value = line.split(":", 1)
                if key.lower() in headers:
                    return False
                headers[key.lower()] = value.strip()
            origin = headers.get("origin", "")
            if (not ORIGIN.fullmatch(origin)
                    or headers.get("host") != f"127.0.0.1:{server.port}"
                    or "transfer-encoding" in headers):
                return False
            if lines[0] == "OPTIONS /sync HTTP/1.1":
                result = response("204 No Content", origin)
            elif (lines[0] != "POST /sync HTTP/1.1"
                  or not hmac.compare_digest(headers.get("authorization", ""), "Bearer " + server.secret)):
                result = response("403 Forbidden", origin)
            else:
                size = int(headers.get("content-length", "0"))
                if not 0 < size <= MAX_BODY:
                    return False
                if len(self.data) < end + 4 + size:
                    return True
                payload = json.loads(self.data[end + 4:])
                if not isinstance(payload, dict):
                    return False
                result = response("200 OK", origin, server.sync(payload))
            self.out = memoryview(result)
            self.data.clear()
        sent = self.client.send(self.out)
        self.out = self.out[sent:]
        return bool(sent and len(self.out))


class Bridge:
    def __init__(self, sync):
        self.sync = sync
        self.clients = []
        self.secret = secrets.token_hex(16)
        self.server = socket.socket()
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.server.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        for self.port in range(38471, 38571):
            try:
                self.server.bind(("127.0.0.1", self.port))
                break
            except OSError:
                continue
        else:
            self.server.close()
            raise OSError("Brak wolnego portu")
        self.server.listen(6)
        self.server.setblocking(False)

    def poll(self):
        while len(self.clients) < 6:
            try:
                client, _ = self.server.accept()
            except BlockingIOError:
                break
            self.clients.append(Request(client))
        for request in self.clients[:]:
            try:
                if request.service(self):
                    continue
            except BlockingIOError:
                continue
            except (OSError, ValueError, RecursionError):
                pass
            request.client.close()
            self.clients.remove(request)

    def close(self):
        for request in self.clients:
            request.client.close()
        self.clients.clear()
        self.server.close()
