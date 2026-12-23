# AutoFlow v2 — Standalone Chrome Automation Studio

Ứng dụng điều khiển đa profile Chrome anti-detect & dựng workflow tự động hóa chạy **độc lập** bằng Node.js (không cần FoxProfile, không cần Electron).

## Điểm nổi bật sau khi nâng cấp (v2.0)

- **Local Chrome Multi-Profile Engine (`puppeteer-real-browser`)**:
  - Nhiều profile Chrome độc lập (`data/profiles/<name>/user-data/`), chạy song song nhiều luồng.
  - **Proxy Bridge nội bộ**: hỗ trợ `http`, `https`, `socks5` có username/password không hiện hộp thoại đăng nhập, cộng thêm kiểm tra kết nối & GeoIP trực tiếp.
  - **Device Fingerprint nhất quán**: tạo & lưu `fingerprint.json` theo từng profile (OS Windows/macOS/Linux, User-Agent + UA-CH metadata, screen, WebGL, timezone, locale).
  - **Cookies & Session**: xuất/nhập Cookies (JSON & Netscape), tự lưu và khôi phục tab phiên trước (`tabs.json`).
  - **Chrome Extensions**: đăng ký thư mục unpacked extension và tự nạp qua `--load-extension=` theo từng profile.
- **Visual Workflow Studio (~80 node)**:
  - Canvas kéo-thả, zoom/pan, auto-layout, nối cổng nhánh (`true`/`false`), vòng lặp re-entrant (`while_loop`, `repeat_task`, `loop_data`, `loop_elements` + `loop_breakpoint`).
  - Expression engine: `{{variables.*}}`, `{{loopData.*}}`, `{{storage.*}}`, `{{common.*}}`, `{{social.*}}`, `{{$date}}`, `{{$randint}}`, `{{$randData}}`, `{{$getOTP}}`, `{{!!js}}`.
  - Hỗ trợ xuất/nhập workflow JSON và node **Chạy JS (Node)** (`js_code`) hỗ trợ `RefData`/`SetVariable`/`NextBlock`.
  - Debug theo bước, breakpoint (`Tiếp tục` / `Bước tiếp`), chạy batch nhiều profile song song, ghi thao tác trang (`◎ Ghi trang`).
- **Lưu trữ SQLite bền vững (`data/autoflow.sqlite`)**:
  - Profiles, Workflows, Proxies, Social Accounts (Gmail/Facebook/TikTok/Instagram/Threads/Pinterest), Storage tables, Schedules (interval & cron 5 trường + retry backoff + catch-up), Logs lịch sử chạy, Extensions.
- **Browser Live Inspector (`/browser`)**: điều khiển trực tiếp Chrome profile, quét DOM/XPath, click/nhập/scroll/lấy HTML, chụp ảnh màn hình.
- **Developer API v2 + OpenAPI (`/api-docs`) + Tương thích ngược AutoFlow v1**:
  - Giữ nguyên port `3750` (đổi qua `PORT` hoặc `AUTOFLOW_PORT`) và `scripts/start.sh`, `stop.sh`, `status.sh`.
  - Giữ tương thích toàn bộ API cũ: `GET /api/status`, `/api/browser/*`, `POST /api/flow/run`, `POST /api/scripts/execute/:flowId`.

## Anti-detect (v2.1)

- **Timezone/locale tự theo IP proxy**: để trống Timezone/Locale khi tạo profile → lúc mở, AutoFlow tra IP thoát của proxy (lưu `geo.json`, dùng lại nếu lần tra sau lỗi) và đặt timezone theo IP, locale theo quốc gia. Không có proxy → theo máy. Giá trị ghim tay luôn được ưu tiên (có cảnh báo nếu lệch IP). Nút **⌖ Check IP** trên mỗi profile.
- **Timezone cho cả tiến trình Chrome** (biến `TZ`), nên Web Worker cũng khớp, không chỉ trang chính.
- **Chặn WebRTC lộ IP thật** khi dùng proxy (`disable_non_proxied_udp`).
- **User-Agent/UA-CH lấy từ chính Chrome đang chạy** (đúng version, bỏ chữ `HeadlessChrome`). Cùng OS với máy: giữ nguyên toàn bộ prototype JS (không vá `Canvas`, `Audio`, `Screen`, `Navigator`, `Function.prototype.toString`) để qua kiểm tra *No masking detected* trên Pixelscan; khác OS: giả OS nhất quán và hiện cảnh báo ⚠.

Giới hạn: AutoFlow chỉ chạy Local Chrome (cô lập profile bằng `user-data-dir`, proxy, `TZ`, `--lang`, CDP timezone/locale và `puppeteer-real-browser`); nên chọn OS Fingerprint trùng với máy chạy thật để tránh lộ font/GPU và tránh bị phát hiện masking.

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
| `AUTOFLOW_DATA_DIR` | `./data` | Thư mục lưu SQLite, profiles và `files/` |
| `AUTOFLOW_API_TOKEN` | `(trống)` | Nếu đặt, mọi request `/api/*` cần `Authorization: Bearer <token>` |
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
