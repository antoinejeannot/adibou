#!/bin/bash
# Serve Adibou 2 (dist/) and share it on the tailnet over HTTPS (never public).
#
#   ./serve.sh            start: local server on 127.0.0.1:$PORT + `tailscale serve` HTTPS on port $TS_HTTPS_PORT
#   ./serve.sh local      start the local server only (http://127.0.0.1:$PORT/), no Tailscale
#   ./serve.sh stop       stop the local server and remove ONLY our `tailscale serve` entry
#   ./serve.sh status     show what runs
#
# If `tailscale serve` fails (for example HTTPS certificates are not enabled on the
# tailnet), the script prints the error and falls back to plain HTTP bound to the
# Mac's Tailscale IP only: http://<tailscale-ip>:$PORT/ (not the home LAN).
#
# Never use `tailscale funnel` here: funnel makes the game public on the Internet.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DIST="$HERE/dist"
PORT="${PORT:-8642}"
TS_HTTPS_PORT="${TS_HTTPS_PORT:-10443}"
RUN="$HERE/.run"
PIDFILE="$RUN/server.pid"
LOG="$RUN/server.log"
TS="$(command -v tailscale || echo /usr/local/bin/tailscale)"
mkdir -p "$RUN"

server_running() { [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }

start_server() { # $1 = bind address (127.0.0.1 or the Tailscale IP, never empty)
  [[ -n "$1" ]] || { echo "start_server: empty bind address, refusing." >&2; exit 1; }
  if server_running; then
    echo "Local server already running (pid $(cat "$PIDFILE")). Use ./serve.sh stop first to change mode."
    return 0
  fi
  [[ -f "$DIST/index.html" ]] || { echo "dist/ is missing. Run scripts/package.sh first." >&2; exit 1; }
  nohup python3 -I "$HERE/scripts/server.py" "$DIST" "$1" "$PORT" >>"$LOG" 2>&1 &
  echo $! >"$PIDFILE"
  sleep 1
  if ! server_running; then echo "Server failed to start:" >&2; cat "$LOG" >&2; exit 1; fi
  echo "Local server: http://$1:$PORT/ (pid $(cat "$PIDFILE"), log $LOG)"
}

stop_server() {
  if server_running; then kill "$(cat "$PIDFILE")" && echo "Local server stopped."; fi
  rm -f "$PIDFILE"
}

ts_url() {
  "$TS" status --self --json 2>/dev/null | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))'
}

case "${1:-start}" in
  start)
    start_server 127.0.0.1
    if err="$("$TS" serve --bg --yes --https="$TS_HTTPS_PORT" "http://127.0.0.1:$PORT" 2>&1)"; then
      echo
      echo "Open on the tablet (Tailscale on):  https://$(ts_url):$TS_HTTPS_PORT/"
    else
      echo "tailscale serve FAILED:" >&2
      echo "$err" >&2
      echo "Falling back to plain HTTP on the Tailscale IP only." >&2
      stop_server
      TSIP="$("$TS" ip -4 2>/dev/null | head -1)"
      # Only ever bind the Tailscale address (100.64.0.0/10): with Tailscale down the address
      # is empty, and an empty bind address would listen on every interface (cafe Wi-Fi...).
      if ! python3 -I -c 'import ipaddress,sys; sys.exit(ipaddress.ip_address(sys.argv[1]) not in ipaddress.ip_network("100.64.0.0/10"))' "$TSIP" 2>/dev/null; then
        echo "No Tailscale IPv4 address (got '$TSIP'): not starting. Turn Tailscale on and retry." >&2
        exit 1
      fi
      start_server "$TSIP"
      echo
      echo "Open on the tablet (Tailscale on):  http://$TSIP:$PORT/"
    fi
    ;;
  local)
    start_server 127.0.0.1
    echo "Open: http://127.0.0.1:$PORT/"
    ;;
  stop)
    # Remove only our HTTPS entry; other `tailscale serve` entries stay. Never `tailscale serve reset`.
    "$TS" serve --https="$TS_HTTPS_PORT" off >/dev/null 2>&1 && echo "tailscale serve on :$TS_HTTPS_PORT removed." || echo "No tailscale serve entry on :$TS_HTTPS_PORT."
    stop_server
    ;;
  status)
    if server_running; then echo "Local server: running (pid $(cat "$PIDFILE"))"; else echo "Local server: stopped"; fi
    "$TS" serve status 2>&1 | grep -A2 ":$TS_HTTPS_PORT" || echo "tailscale serve: no entry on :$TS_HTTPS_PORT"
    ;;
  *)
    echo "Usage: $0 [start|local|stop|status]" >&2; exit 2 ;;
esac
