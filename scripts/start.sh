#!/bin/bash
# Start browser-controller service
# Usage: ./scripts/start.sh

set -e
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
PID_FILE="${APP_DIR}/.browser-controller.pid"
LOG_FILE="${APP_DIR}/logs/app.log"

# Port từ env hoặc mặc định 3750
PORT="${PORT:-3750}"

# Tạo thư mục logs
mkdir -p "${APP_DIR}/logs"

# Kiểm tra đã chạy chưa
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "[start] Service đang chạy (PID=$OLD_PID, port=$PORT)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

# Kiểm tra port đã bị chiếm chưa
if lsof -i ":$PORT" >/dev/null 2>&1; then
  echo "[start] Port $PORT đã được sử dụng. Dừng service cũ trước: ./scripts/stop.sh"
  exit 1
fi

echo "[start] Đang khởi động service..."
export PORT
nohup node src/main/standalone.js >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"

sleep 2
if kill -0 $(cat "$PID_FILE") 2>/dev/null; then
  echo "[start] Service đã chạy (PID=$(cat "$PID_FILE"), port=$PORT)"
  echo "[start] API: http://127.0.0.1:$PORT"
  echo "[start] Log: $LOG_FILE"
else
  echo "[start] Lỗi khởi động. Xem log: $LOG_FILE"
  rm -f "$PID_FILE"
  exit 1
fi
