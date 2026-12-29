"""Tests of the /__stt proxy of scripts/server.py, against a fake speech-to-text server.
usage: python3 -I tests/server_stt_test.py   (exit 1 on a failure)"""

import http.client
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, "..", "scripts", "server.py")
SECRET = "the quick brown fox"  # must never appear in the server log
hits = {"redirect_target": 0}


class Upstream(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        mode = self.server.mode
        if mode == "ok":
            body = json.dumps({"text": SECRET, "extra": "x" * 10}).encode()
        elif mode == "redirect":
            self.send_response(302)
            self.send_header(
                "Location", f"http://127.0.0.1:{self.server.server_port}/target"
            )
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        elif mode == "big":
            body = json.dumps({"text": "a" * 100_000}).encode()
        elif mode == "slow":
            time.sleep(2)
            body = b'{"text": "slow"}'
        elif mode == "notjson":
            body = b"<html>"
        if self.path == "/target":
            hits["redirect_target"] += 1
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def start_server(stt_url, log):
    port = free_port()
    env = dict(
        os.environ,
        ADIBOU_STT_URL=stt_url,
        ADIBOU_CLIENT_LOG=os.path.join(tempfile.gettempdir(), "stt-test-client.log"),
    )
    p = subprocess.Popen(
        [sys.executable, "-I", SERVER, tempfile.gettempdir(), "127.0.0.1", str(port)],
        env=env,
        stdout=log,
        stderr=log,
    )
    for _ in range(50):
        try:
            socket.create_connection(("127.0.0.1", port), 0.1).close()
            return p, port
        except OSError:
            if p.poll() is not None:
                return p, None
            time.sleep(0.1)
    return p, None


def post(port, body=None, ctype="multipart/form-data; boundary=b", length=None):
    body = (
        body
        if body is not None
        else b'--b\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\n\r\nRIFF\r\n--b--\r\n'
    )
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=20)
    c.putrequest("POST", "/__stt")
    c.putheader("Content-Type", ctype)
    c.putheader("Content-Length", str(length if length is not None else len(body)))
    c.endheaders()
    c.send(body)
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, data


results = []


def check(name, cond, detail=""):
    results.append(cond)
    print(("ok   " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))


def main():
    up = ThreadingHTTPServer(("127.0.0.1", 0), Upstream)
    up.mode = "ok"
    threading.Thread(target=up.serve_forever, daemon=True).start()
    up_url = f"http://127.0.0.1:{up.server_port}/inference"

    # 1. Only a loopback http upstream is accepted
    for bad in (
        "http://example.com/inference",
        "https://127.0.0.1:1/x",
        "http://127.0.0.2:1/x",
        "http://localhost:1/x",
        "http://user:pw@127.0.0.1:1/x",
        "file:///etc/passwd",
    ):
        with tempfile.TemporaryFile() as log:
            p, port = start_server(bad, log)
            code = p.wait(5)
        check(f"refuses upstream {bad}", code != 0 and port is None, f"exit {code}")
    with tempfile.TemporaryFile() as log:
        p, port = start_server("http://[::1]:1/x", log)
        check("accepts http://[::1]:PORT", port is not None)
        p.terminate()
        p.wait()

    log = tempfile.NamedTemporaryFile(delete=False)
    p, port = start_server(up_url, log)
    try:
        st, data = post(port)
        check(
            "forwards and returns only {text}",
            st == 200 and json.loads(data) == {"text": SECRET},
            f"{st} {data[:60]!r}",
        )

        up.mode = "redirect"
        st, _ = post(port)
        check(
            "upstream redirect -> 502, not followed",
            st == 502 and hits["redirect_target"] == 0,
            f"{st}, target hits {hits['redirect_target']}",
        )

        up.mode = "big"
        st, _ = post(port)
        check("upstream reply > 64 KB -> 502", st == 502, str(st))

        up.mode = "notjson"
        st, _ = post(port)
        check("upstream reply not JSON -> 502", st == 502, str(st))

        up.mode = "ok"
        st, _ = post(port, length=600 * 1024, body=b"")
        check("upload > 512 KB -> 413 (body not read)", st == 413, str(st))

        st, _ = post(port, ctype="application/json", body=b"{}")
        check("not multipart -> 400", st == 400, str(st))

        # concurrency: 3 slow requests at once, one must get 503
        up.mode = "slow"
        out = []
        ts = [
            threading.Thread(target=lambda: out.append(post(port)[0])) for _ in range(3)
        ]
        for t in ts:
            t.start()
            time.sleep(0.05)
        for t in ts:
            t.join()
        check(
            "3 concurrent requests -> 2 served, 1 gets 503",
            sorted(out) == [200, 200, 503],
            str(sorted(out)),
        )

        # a client that stops sending its upload is dropped after the read timeout
        up.mode = "ok"
        s = socket.create_connection(("127.0.0.1", port))
        s.sendall(
            b"POST /__stt HTTP/1.1\r\nHost: x\r\nContent-Type: multipart/form-data; boundary=b\r\nContent-Length: 1000\r\n\r\nabc"
        )
        s.settimeout(15)
        t0 = time.time()
        try:
            got = s.recv(100)
        except socket.timeout:
            got = None
        dt = time.time() - t0
        check(
            "stalled upload is dropped after ~10 s",
            got == b"" and 9 < dt < 13,
            f"{dt:.1f} s, recv {got!r}",
        )
        s.close()
        st, _ = post(port)
        check("a slot is free again after the stalled upload", st == 200, str(st))
    finally:
        up.shutdown()
    st, _ = post(port)
    check("upstream down -> 502", st == 502, str(st))
    p.terminate()
    p.wait()
    log.close()
    text = open(log.name, encoding="utf-8", errors="replace").read()
    check(
        "server log never contains the transcript",
        SECRET not in text and "a" * 50 not in text,
    )
    os.unlink(log.name)

    print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)


main()
