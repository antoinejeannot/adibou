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
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

CLIENT_LOG = os.environ.get("ADIBOU_CLIENT_LOG") or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".run", "client.log"
)
LOG_LOCK = threading.Lock()
LOG_MAX_BYTES = 20_000_000  # client.log is rotated to client.log.1 above this size
POST_MAX_BYTES = 64 * 1024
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
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".ini": "text/plain",
    }

    def send_response(self, code, message=None):
        self._status = code
        super().send_response(code, message)

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if getattr(self, "_status", 200) not in (200, 206, 304):
            self.send_header("Cache-Control", "no-store")  # never cache an error (retries must reach us)
        elif path.endswith("/") or path.endswith(NO_CACHE_SUFFIXES):
            self.send_header("Cache-Control", "no-cache")
        else:
            # Game data from the CD never changes.
            self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    # Single HTTP Range support (ScummVM's patched HTTP filesystem reads big files in blocks).
    # Other Range forms (multi-range, invalid) get the full 200 response, as RFC 9110 allows.
    def send_head(self):
        path = self.translate_path(self.path)
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", (self.headers.get("Range") or "").strip())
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
        self.send_header("Last-Modified", self.date_time_string(int(os.path.getmtime(path))))
        self.end_headers()
        return _Limited(f, end - start + 1)

    # Remote error reporter (config/remote-log.js). Remove this method to disable it.
    def do_POST(self):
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
            if os.path.exists(CLIENT_LOG) and os.path.getsize(CLIENT_LOG) > LOG_MAX_BYTES:
                os.replace(CLIENT_LOG, CLIENT_LOG + ".1")
            with open(CLIENT_LOG, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))


def main():
    directory, host, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
    if host in ("", "0.0.0.0", "::"):
        sys.exit(f"refusing to listen on all interfaces ({host!r}): give 127.0.0.1 or the Tailscale IP")
    handler = functools.partial(Handler, directory=directory)
    with ThreadingHTTPServer((host, port), handler) as httpd:
        print(f"Serving {directory} on http://{host}:{port}/", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
