#!/bin/bash
# Stop browser-controller service
# Usage: ./scripts/stop.sh

set -e
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
PID_FILE="${APP_DIR}/.browser-controller.pid"
PORT="${PORT:-3750}"

stop_by_pid() {
  if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if kill -0 "$PID" 2>/dev/null; then
      echo "[stop] Đang dừng service (PID=$PID)..."
      kill -TERM "$PID" 2>/dev/null || true
      for i in 1 2 3 4 5 6 7 8 9 10; do
        sleep 1
        if ! kill -0 "$PID" 2>/dev/null; then
          echo "[stop] Đã dừng."
          rm -f "$PID_FILE"
          return 0
        fi
      done
      echo "[stop] Gửi SIGKILL..."
      kill -9 "$PID" 2>/dev/null || true
      sleep 1
    fi
    rm -f "$PID_FILE"
  fi
}

stop_by_port() {
  PIDS=$(lsof -ti ":$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    echo "[stop] Đang dừng process trên port $PORT (PIDs: $PIDS)..."
    echo "$PIDS" | xargs kill -TERM 2>/dev/null || true
    sleep 2
    REMAIN=$(lsof -ti ":$PORT" 2>/dev/null || true)
    if [ -n "$REMAIN" ]; then
      echo "[stop] Gửi SIGKILL..."
      echo "$REMAIN" | xargs kill -9 2>/dev/null || true
    fi
    echo "[stop] Đã dừng."
  fi
}

stop_by_pid
stop_by_port

if [ -f "$PID_FILE" ]; then
  rm -f "$PID_FILE"
fi

echo "[stop] Service đã dừng."
