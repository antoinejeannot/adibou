#!/usr/bin/env python3
"""Static file server for dist/ (ScummVM web build + Adibou 2 data).

Usage: python3 -I scripts/server.py <dist_dir> <bind_address> <port>
"""

import datetime
import functools
import json
import os
import re
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote
from io import BytesIO

CLIENT_LOG = os.environ.get("ADIBOU_CLIENT_LOG") or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".run", "client.log"
)
LOG_LOCK = threading.Lock()
LOG_MAX_BYTES = 20_000_000  # client.log is rotated to client.log.1 above this size
POST_MAX_BYTES = 64 * 1024
# Speech to text for Anglais (config/recvoc.js): POST /__stt is forwarded (multipart: file=WAV,
# response_format=json) to a whisper.cpp-compatible server on this machine that answers {"text": ...}.
# Only {"text"} goes back. Neither the audio nor the text is logged.
STT_URL = os.environ.get("ADIBOU_STT_URL", "http://127.0.0.1:8643/inference")
STT_MAX_BYTES = 512 * 1024  # a 6 s turn at 16 kHz 16-bit mono is ~190 KB
STT_READ_TIMEOUT = 10  # seconds to receive the upload
STT_TIMEOUT = 8  # seconds for the speech-to-text server (the page gives up at 6)
STT_MAX_REPLY = 64 * 1024
STT_SLOTS = threading.BoundedSemaphore(2)  # requests at once; more get 503


def check_stt_url(url):
    """The upstream must be plain http on the loopback interface: audio never leaves the machine."""
    u = urllib.parse.urlsplit(url)
    if (
        u.scheme != "http"
        or u.hostname not in ("127.0.0.1", "::1")
        or u.username
        or u.password
    ):
        sys.exit(
            f"ADIBOU_STT_URL must be http://127.0.0.1:PORT/... or http://[::1]:PORT/...: {url!r}"
        )
    return url


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # a 3xx becomes an error


STT_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect)
# Test only: while this file exists, Range requests fail with 503 (never set by serve.sh).
FAIL_RANGE_FLAG = os.environ.get("ADIBOU_TEST_FAIL_RANGE_FLAG")
NO_CACHE_SUFFIXES = (".html", ".js", ".json", ".ini", ".wasm")


class _Limited:
    """File reader that stops after `left` bytes (body of a 206 response)."""

    def __init__(self, f, left):
        self.f, self.left = f, left

    def read(self, n=-1):
        n = self.left if n < 0 else min(n, self.left)
        data = self.f.read(n)
        self.left -= len(data)
        return data

    def close(self):
        self.f.close()


class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?", 1)[0]
        if path.startswith("/gamedata/"):
            key = unquote(path[10:]).replace("\\", "/").upper()
            return self.server.conduite.get(
                key, os.path.join(self.directory, ".missing-carbou")
            )
        if path.startswith("/remaster/"):
            path = "/carbou" + path
        return super().translate_path(path)

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".exe": "application/octet-stream",  # CarBou reads two lookup tables as bytes.
        ".wasm": "application/wasm",
        ".ini": "text/plain",
        ".webmanifest": "application/manifest+json",
    }

    def send_response(self, code, message=None):
        self._status = code
        super().send_response(code, message)

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if getattr(self, "_status", 200) not in (200, 206, 304) or path.startswith(
            "/__"
        ):
            self.send_header(
                "Cache-Control", "no-store"
            )  # never cache an error or an API answer
        elif path.endswith("/") or path.lower().endswith(
            NO_CACHE_SUFFIXES
        ):  # REC.INI is upper case
            self.send_header("Cache-Control", "no-cache")
        else:
            # Game data from the CD never changes.
            self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    # Single HTTP Range support (ScummVM's patched HTTP filesystem reads big files in blocks).
    # Other Range forms (multi-range, invalid) get the full 200 response, as RFC 9110 allows.
    def send_head(self):
        if self.path.split("?", 1)[0] == "/gamedata/INDEX":
            data = self.server.conduite_index
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return BytesIO(data)
        path = self.translate_path(self.path)
        m = re.fullmatch(
            r"bytes=(\d*)-(\d*)", (self.headers.get("Range") or "").strip()
        )
        if not m or not os.path.isfile(path) or m.group(1) == m.group(2) == "":
            return super().send_head()
        if FAIL_RANGE_FLAG and os.path.exists(FAIL_RANGE_FLAG):
            self.send_error(503, "test: Range requests disabled")
            return None
        size = os.path.getsize(path)
        if m.group(1):
            start = int(m.group(1))
            end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        else:
            start, end = max(size - int(m.group(2)), 0), size - 1
        if start >= size or int(m.group(2) or size) == 0 and not m.group(1):
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if end < start:
            return super().send_head()
        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header(
            "Last-Modified", self.date_time_string(int(os.path.getmtime(path)))
        )
        self.end_headers()
        return _Limited(f, end - start + 1)

    # Remote error reporter (config/remote-log.js). Remove this method to disable it.
    def do_POST(self):
        if self.path.split("?", 1)[0] == "/__stt":
            return self.proxy_stt()
        if self.path.split("?", 1)[0] != "/__log":
            self.send_error(404)
            return
        raw = self.headers.get("Content-Length", "")
        if not raw.isdigit():
            self.send_error(411)
            return
        if int(raw) > POST_MAX_BYTES:
            self.send_error(413)
            return
        body = self.rfile.read(int(raw)).decode("utf-8", "replace")
        line = json.dumps(
            {
                "server_time": datetime.datetime.now().isoformat(timespec="seconds"),
                "ua": self.headers.get("User-Agent", ""),
                "body": body,
            }
        )
        with LOG_LOCK:
            if (
                os.path.exists(CLIENT_LOG)
                and os.path.getsize(CLIENT_LOG) > LOG_MAX_BYTES
            ):
                os.replace(CLIENT_LOG, CLIENT_LOG + ".1")
            with open(CLIENT_LOG, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        self.send_response(204)
        self.end_headers()

    def proxy_stt(self):
        raw = self.headers.get("Content-Length", "")
        ctype = self.headers.get("Content-Type", "")
        if not raw.isdigit() or not ctype.startswith("multipart/form-data"):
            self.send_error(400)
            return
        if int(raw) > STT_MAX_BYTES:
            self.send_error(413)
            return
        if not STT_SLOTS.acquire(blocking=False):
            self.send_response(503)
            self.send_header("Retry-After", "1")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            self.connection.settimeout(STT_READ_TIMEOUT)
            try:
                body = self.rfile.read(int(raw))
            except OSError:  # includes the read timeout
                self.close_connection = True
                return
            if len(body) != int(raw):
                self.send_error(400)
                return
            req = urllib.request.Request(
                STT_URL, data=body, headers={"Content-Type": ctype}, method="POST"
            )
            try:
                with STT_OPENER.open(req, timeout=STT_TIMEOUT) as r:
                    reply = r.read(STT_MAX_REPLY + 1)
                if len(reply) > STT_MAX_REPLY:
                    raise ValueError("reply too large")
                text = json.loads(reply).get("text", "")
                if not isinstance(text, str):
                    raise ValueError("no text")
            except (urllib.error.URLError, OSError, ValueError, AttributeError) as e:
                sys.stderr.write(f"stt: {type(e).__name__}\n")  # never the content
                self.send_error(502)
                return
        finally:
            STT_SLOTS.release()
        out = json.dumps({"text": text}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))


def main():
    directory, host, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
    if host in ("", "0.0.0.0", "::"):
        sys.exit(
            f"refusing to listen on all interfaces ({host!r}): give 127.0.0.1 or the Tailscale IP"
        )
    check_stt_url(STT_URL)
    handler = functools.partial(Handler, directory=directory)
    # Tailscale serve multiplexes the browser's HTTP/2 requests and opens one backend connection per
    # request; CarBou loads hundreds of files at once. The default listen backlog of 5 overflowed and
    # Tailscale answered 502 for the refused connections.
    ThreadingHTTPServer.request_queue_size = 1024
    ThreadingHTTPServer.daemon_threads = True
    with ThreadingHTTPServer((host, port), handler) as httpd:
        root = Path(directory) / "data/games/adibou2/sciences/APPLI_05/CONDUITE"
        httpd.conduite = {
            p.relative_to(root).as_posix().upper(): str(p)
            for p in root.rglob("*")
            if p.is_file()
        }
        httpd.conduite_index = json.dumps(list(httpd.conduite)).encode()
        print(f"Serving {directory} on http://{host}:{port}/", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
