# AutoFlow v3.0 — Standalone Chrome Automation Studio

Ứng dụng điều khiển đa profile Chrome anti-detect, dựng workflow tự động hóa trực quan & Visual Crawler chạy **độc lập** bằng Node.js (không cần FoxProfile, không cần Electron).

## Điểm nổi bật (v2.0 → v3.0)

### 1. Local Chrome Multi-Profile Engine & Anti-Detect
- **Đa profile độc lập (`puppeteer-real-browser`)**: lưu trong `data/profiles/<name>/user-data/`, chạy song song nhiều luồng, gắn tags, import/export, xếp lưới cửa sổ Chrome (`⊞ Xếp cửa sổ`), tự phục hồi khi crash.
- **Timezone/locale tự theo IP proxy**: để trống Timezone/Locale khi tạo profile → AutoFlow tra IP thoát (lưu `geo.json`), đặt `TZ` cho cả tiến trình Chrome và CDP `Emulation.setTimezoneOverride` / `setLocaleOverride`, kèm chặn WebRTC lộ IP thật (`disable_non_proxied_udp`).
- **Hành vi người thật (v3.0)**:
  - Quỹ đạo chuột **đường cong cubic Bézier** có gia tốc Fitts, jitter vi mô, overshoot nhẹ và click ngẫu nhiên trong vùng 30–70% phần tử.
  - Gõ phím tốc độ biến thiên tự nhiên (tạm nghỉ sau dấu câu, tùy chọn mô phỏng gõ nhầm QWERTY + `Backspace`).
  - Cuộn trang quán tính nhiều nhịp ease-out. Bật từng node hoặc bật mặc định theo profile (`human_mode`).
- **Proxy Bridge, Health Monitor & Hot-Rotate (v3.0)**:
  - Hỗ trợ `http`, `https`, `socks5` có username/password không hiện popup qua `ProxyBridge` nội bộ.
  - Kiểm tra sức khỏe hàng loạt (`POST /api/proxies/check-all`), **Circuit Breaker** đưa proxy chết vào cooldown, và **xoay Proxy nóng (hot-swap)** ngay trên `ProxyBridge` mà không cần đóng Chrome (`POST /api/profiles/:name/rotate-proxy`, cờ `auto_rotate_proxy`).
- **Bảo mật Credentials AES-256-GCM Vault (v3.0)**:
  - Mã hoá dữ liệu nhạy cảm lưu trong SQLite (`profiles.proxy`, `proxies.value`, mật khẩu Social Accounts, Telegram/Discord/Webhook tokens, `webhooks.secret`).
  - Dùng `AUTOFLOW_ENCRYPTION_KEY` hoặc tự sinh khóa 32-byte tại `data/.autoflow.key` (quyền `0600`); tương thích ngược plaintext cũ và có nút mã hoá lại toàn bộ trong **Settings**.

### 2. Visual Workflow Studio (~85 node)
- **Canvas kéo-thả**: zoom/pan, auto-layout, nối cổng nhánh (`true`/`false`), vòng lặp re-entrant (`while_loop`, `repeat_task`, `loop_data`, `loop_elements` + `loop_breakpoint`), mẫu workflow sẵn có, test từng bước, Visual Element Picker, ghi thao tác trang (`◎ Ghi trang`).
- **Sub-workflow hoàn chỉnh (v3.0)**: `execute_workflow` hỗ trợ dropdown chọn workflow con, `inputMapping`, `outputMapping`, `isolateVariables` và chống đệ quy vòng lặp (`A → B → A`, tối đa 8 cấp).
- **Nhánh bắt lỗi Try/Catch (v3.0)**: bật cổng ra `error` (màu đỏ nét đứt trên canvas) cho mọi node hành động — khi lỗi sẽ gán `variables.$lastError` (và biến tùy chọn) rồi rẽ nhánh xử lý lỗi thay vì dừng cả flow, kèm node `throw_error`.
- **Network / XHR-API Sniffer & Resource Blocker (v3.0)**:
  - `resource_block`: chặn ảnh, font, media, CSS hoặc URL tracker để tăng tốc gấp 2–4 lần.
  - `network_sniffer` & `wait_response`: bắt trực tiếp JSON từ XHR/Fetch response mà không cần parse DOM.
- **Expression engine**: `{{variables.*}}`, `{{loopData.*}}`, `{{storage.*}}`, `{{common.*}}`, `{{social.*}}`, `{{$date}}`, `{{$randint}}`, `{{$randData}}`, `{{$getOTP}}`, `{{!!js}}`.

### 3. Visual Crawler Studio, Scheduler & Analytics
- **Visual Crawler**: tách cột bằng Visual Picker, phân trang (`click`, `url_param`, `scroll`), đi theo link chi tiết, xuất CSV/Excel/JSON/Storage.
- **Crawler nâng cao (v3.0)**: chặn tài nguyên, bắt thẳng mảng JSON từ XHR/API (`captureApiUrlPattern` + `captureApiJsonPath`), tự xoay proxy khi lỗi, **chống trùng lặp bền vững SQLite (`crawler_seen`)** kèm phát hiện mục mới/thay đổi (`_diff`) và gửi cảnh báo Telegram/Discord/Webhook.
- **Cron Parser v3 & Lập lịch đa mục tiêu (v3.0)**: lên lịch chạy cả **Workflow** và **Crawler**; hỗ trợ đầy đủ cron 5 trường (`9-17`, `*/5`, `9-17/2`, `MON-FRI`, `JAN-DEC`, `0`/`7`, `@hourly`/`@daily`/`@weekly`/`@monthly`), validate tức thì và hiển thị `nextRunAt`.
- **Dashboard Analytics & Notifications**: KPI, biểu đồ 7 ngày, lỗi gần nhất, lịch sử Chrome crash, cảnh báo Telegram / Discord / Generic Webhook.

### 4. Triển khai & Tích hợp ngoài (v3.0)
- **Inbound Webhook Triggers (`POST /api/hooks/:slug`)**: kích hoạt Workflow hoặc Crawler từ bên ngoài (n8n, Zapier, GitHub Actions…), xác thực bằng `X-AutoFlow-Secret`, `Authorization: Bearer` hoặc chữ ký **HMAC-SHA256** (`X-AutoFlow-Signature`), hỗ trợ async (`202`) và sync wait (`200`), đẩy payload vào `{{variables.webhook.*}}`.
- **Workspace Backup & Restore `.zip`**: xuất snapshot SQLite nhất quán (WAL-safe `db.backup()`) + metadata profile (`fingerprint.json`, `cookies.json`, `tabs.json`, `geo.json`) + tùy chọn `data/files/` thành file `.zip` chuẩn; khôi phục trực tiếp có kiểm tra `PRAGMA integrity_check` và tự sao lưu dự phòng trước khi ghi đè mà không cần restart server.
- **Developer API v2 + OpenAPI (`/api-docs`) + Tương thích ngược v1**: giữ cổng `3750` và toàn bộ endpoint cũ (`/api/status`, `/api/browser/*`, `/api/flow/run`, `/api/scripts/execute/:flowId`).

## Cài đặt & Chạy

```bash
npm install
npm start
```

Mở trình duyệt:
- Studio UI: **http://127.0.0.1:3750/profiles**
- API Docs (OpenAPI): **http://127.0.0.1:3750/api-docs**

Chạy nền qua script:
```bash
./scripts/start.sh
./scripts/status.sh
./scripts/stop.sh
```

## Biến môi trường

| Biến | Mặc định | Mô tả |
|------|----------|-------|
| `PORT` / `AUTOFLOW_PORT` | `3750` | Cổng HTTP server |
| `HOST` | `127.0.0.1` | Host bind (`0.0.0.0` hoặc `AUTOFLOW_ALLOW_REMOTE=1` để truy cập từ xa) |
| `AUTOFLOW_DATA_DIR` | `./data` | Thư mục lưu SQLite, profiles, backups và `files/` |
| `AUTOFLOW_API_TOKEN` | `(trống)` | Nếu đặt, mọi request `/api/*` (trừ `/api/hooks/:slug`, `/api/health`, `/api/status`) cần `Authorization: Bearer <token>` |
| `AUTOFLOW_ENCRYPTION_KEY` | `(tự sinh file .autoflow.key)` | Khóa chính mã hoá AES-256-GCM cho Credential Vault (chuỗi 64 hex hoặc passphrase) |
| `CHROME_PATH` | `(tự tìm)` | Đường dẫn thực thi Chrome tuỳ chọn |

## CLI Workflow

```bash
npm run workflow -- list
npm run workflow -- types
npm run workflow -- import --file "/tmp/flow.autoflow.json"
npm run workflow -- export <id|name> --out /tmp/flow.autoflow.json
```

## Kiểm thử

```bash
npm test
```
