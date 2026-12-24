#!/usr/bin/env python3
"""HTTP estático com Range — sem isto o Safari/Chrome não tocam o MP4 da abertura."""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


UPDATER: subprocess.Popen | None = None


class RangeHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def translate_path(self, path: str) -> str:
        # /jogos/ é a mesma pasta que /games/ (ver abrir() no menu.js)
        if path.startswith("/jogos/"):
            path = "/games/" + path[len("/jogos/"):]
        return super().translate_path(path)

    def _json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] != "/atualizar":
            return super().do_GET()
        code = UPDATER.poll() if UPDATER else 0
        payload = {"running": code is None, "ok": code == 0}
        if code is None:
            try:
                payload.update(json.loads((Path.cwd().parent / "state" / "progress.json").read_text(encoding="utf-8")))
            except (OSError, ValueError):
                pass
        self._json(200, payload)

    def do_POST(self) -> None:
        # Só a própria página, neste computador, pode pedir a atualização.
        global UPDATER
        self.close_connection = True
        port = self.server.server_address[1]
        allowed = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}
        if self.path != "/atualizar":
            return self._json(404, {"ok": False})
        if self.client_address[0] != "127.0.0.1" or self.headers.get("Origin") not in allowed:
            return self._json(403, {"ok": False})
        if UPDATER is None or UPDATER.poll() is not None:
            (Path.cwd().parent / "state" / "progress.json").unlink(missing_ok=True)
            UPDATER = subprocess.Popen(
                [sys.executable, str(Path(__file__).resolve().parent / "update.py"), "--agora"],
                env={**os.environ, "HECTOR_ARCADE_ROOT": str(Path.cwd().parent)},
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self._json(202, {"running": True, "ok": True})
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".json": "application/json",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html",
        ".wasm": "application/wasm",
        ".webmanifest": "application/manifest+json",
        ".mp3": "audio/mpeg",
    }

    def end_headers(self) -> None:
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        self._range = None  # a ligação é reutilizada: não herdar o intervalo do pedido anterior
        path = self.translate_path(self.path.split("?", 1)[0])
        if os.path.isdir(path):
            # A cópia nova de um jogo pode ter data mais antiga: nunca responder 304.
            del self.headers["If-Modified-Since"]
            return super().send_head()
        if not os.path.isfile(path):
            self.send_error(404, "File not found")
            return None
        ctype = self.guess_type(path)
        try:
            f = open(path, "rb")
        except OSError:
            self.send_error(404, "File not found")
            return None
        fs = os.fstat(f.fileno())
        size = fs.st_size
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes="):
            spec = rng.split("=", 1)[1].split(",")[0].strip()
            start_s, _, end_s = spec.partition("-")
            try:
                start = int(start_s) if start_s else 0
                end = int(end_s) if end_s else size - 1
            except ValueError:
                f.close()
                self.send_error(400, "Invalid Range")
                return None
            if start_s == "" and end_s:
                # last N bytes
                n = int(end_s)
                start = max(0, size - n)
                end = size - 1
            end = min(end, size - 1)
            if start < 0 or start > end:
                f.close()
                self.send_error(416, "Range Not Satisfiable")
                return None
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(end - start + 1))
            self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
            self.end_headers()
            self._range = (start, end + 1)
            return f
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
        self.end_headers()
        self._range = None
        return f

    def copyfile(self, source, outputfile):
        rng = getattr(self, "_range", None)
        if rng is None:
            return super().copyfile(source, outputfile)
        start, end = rng
        source.seek(start)
        left = end - start
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            outputfile.write(chunk)
            left -= len(chunk)


def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
    except OSError:
        ip = "127.0.0.1"
    finally:
        s.close()
    return ip


def write_qr(root: Path, url: str) -> None:
    payload = {"url": url}
    (root / "lan.json").write_text(json.dumps(payload), encoding="utf-8")


def main() -> int:
    port = int(os.environ.get("HECTOR_ARCADE_PORT", "8770"))
    root = Path(os.environ.get("HECTOR_ARCADE_WWW", ".")).resolve()
    os.chdir(root)
    ip = lan_ip()
    url = f"http://{ip}:{port}/"
    write_qr(root, url)
    httpd = ThreadingHTTPServer(("0.0.0.0", port), RangeHandler)
    print(f"Hector Arcade em {url}  (local http://127.0.0.1:{port}/)  ({root})", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
