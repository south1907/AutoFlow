#!/bin/bash
# Kiểm tra trạng thái browser-controller service
# Usage: ./scripts/status.sh

cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
PID_FILE="${APP_DIR}/.browser-controller.pid"
PORT="${PORT:-3750}"

echo "=== Browser Controller Status ==="
echo "Port: $PORT"
echo ""

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "Status: RUNNING (PID=$PID)"
    echo "API:   http://127.0.0.1:$PORT"
    echo "UI:    http://127.0.0.1:$PORT/"
  else
    echo "Status: STOPPED (PID file tồn tại nhưng process không chạy)"
  fi
else
  PIDS=$(lsof -ti ":$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    echo "Status: RUNNING (PIDs: $PIDS, port $PORT)"
    echo "API:   http://127.0.0.1:$PORT"
  else
    echo "Status: STOPPED"
  fi
fi
