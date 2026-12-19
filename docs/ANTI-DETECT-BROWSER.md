# Công nghệ giả lập trình duyệt giống thật – tránh bị detect bot

## Các cơ chế website dùng để phát hiện bot

1. **CDP (Chrome DevTools Protocol)**  
   Puppeteer/Playwright gửi lệnh `Runtime.Enable` → site có thể bắt sự kiện và biết đang chạy automation. Cloudflare, DataDome… dùng kỹ thuật này (nghiên cứu Antoine Vastel 2024).

2. **`navigator.webdriver === true`**  
   Trình duyệt do automation điều khiển thường set flag này → dễ bị check.

3. **Fingerprint không nhất quán**  
   User-Agent, viewport, timezone, locale, WebGL, canvas… không khớp với nhau → nghi ngờ bot.

4. **Hành vi không giống người**  
   Click/scroll/typing quá nhanh, đều đặn, không có delay ngẫu nhiên → behavior analysis bắt được.

5. **Headless / automation flags**  
   Chạy headless hoặc dùng Chromium có flag automation → dễ bị blacklist.

---

## Công nghệ nên dùng (giống thật nhất, ít bị detect)

### 1. Dùng Chrome/Edge thật (không dùng Chromium build của Playwright)

- **Playwright** mặc định tải Chromium riêng → fingerprint và một số behavior khác Chrome cài sẵn → dễ bị so sánh và detect.
- **Chrome/Edge cài trên máy** (browser thật) + kết nối qua CDP/port debug → fingerprint và hành vi giống user thật hơn.

**Cách làm với project hiện tại:**

- Chạy Chrome với `--remote-debugging-port=9222` (hoặc dùng profile có sẵn).
- Dùng **Puppeteer** hoặc **Playwright** connect tới `ws://127.0.0.1:9222/...` thay vì `launch()` Chromium.
- Project này dùng hướng “real browser”: **puppeteer-real-browser** (Puppeteer + Chrome thật + rebrowser-puppeteer-core).

→ **Kết luận:** Để “giống thật nhất”, ưu tiên **Chrome/Edge thật** + **Puppeteer** (có patch anti-detect) hoặc **Playwright** connect tới browser thật, không launch Chromium mặc định.

---

### 2. Patch CDP (bắt buộc nếu dùng Puppeteer/Playwright)

- Mọi thư viện automation đều dùng CDP; lệnh `Runtime.Enable` tạo tín hiệu dễ detect.
- **Rebrowser** cung cấp bản đã patch:
  - **Puppeteer:** `rebrowser-puppeteer` hoặc `rebrowser-puppeteer-core` (drop-in thay `puppeteer` / `puppeteer-core`).
  - **Playwright:** `rebrowser-playwright` (npm) – dùng thay `playwright` để giảm CDP leak.

→ Dùng **rebrowser-*** thay cho package gốc là bước quan trọng để “giống thật” về mặt kỹ thuật.

---

### 3. Stealth / ẩn automation

- **Puppeteer:** `puppeteer-extra` + `puppeteer-extra-plugin-stealth` (che `webdriver`, chỉnh một số API).
- **Playwright:** `playwright-extra` (cộng đồng) hoặc tự chỉnh args/options (xem bên dưới).

Project này dùng **puppeteer-real-browser** (đã gói Puppeteer + stealth + rebrowser-puppeteer-core) → vừa “real browser” vừa “stealth” vừa “patch CDP”.

---

### 4. Cấu hình launch/context “giống người thật”

- **Tắt flag automation:**  
  `--disable-blink-features=AutomationControlled`
- **Viewport / device:**  
  Kích thước phổ biến (1920x1080, 1366x768…), không dùng viewport lạ.
- **User-Agent:**  
  Khớp với Chrome/Edge bản mới, cùng hệ điều hành (Windows/macOS/Linux).
- **Locale, timezone:**  
  Đặt đúng vùng (ví dụ `vi-VN`, timezone Asia/Ho_Chi_Minh) và nhất quán với UA.
- **Headed (có cửa sổ):**  
  Chạy có UI thường ít bị coi là bot hơn headless (nhiều site phân biệt headless).

---

### 5. Hành vi giống người

- **Delay ngẫu nhiên** giữa click, scroll, chuyển trang (vài trăm ms – vài giây).
- **Typing** không gửi cả chuỗi một lúc: dùng `page.type()` với delay hoặc mô phỏng gõ từng ký tự.
- **Scroll** từ từ, không nhảy cóc một phát xuống cuối trang.
- **Di chuyển chuột** (nếu cần): move từ từ tới element rồi mới click.

---

## So sánh nhanh

| Hướng | Giống thật | Ghi chú |
|-------|------------|--------|
| Playwright mặc định (launch Chromium) | Trung bình | Chromium build riêng, CDP chưa patch → dễ detect. |
| Playwright + rebrowser-playwright | Tốt hơn | Giảm CDP leak; vẫn có thể dùng Chromium nên fingerprint chưa “thật” bằng Chrome cài sẵn. |
| Playwright connect Chrome thật + rebrowser | Rất tốt | Chrome thật + patch CDP + headed + fingerprint/behavior chuẩn. |
| Puppeteer + rebrowser-puppeteer-core + stealth | Rất tốt | Kết hợp Chrome thật (puppeteer-real-browser) thì giống thật nhất. |
| Puppeteer-real-browser (Chrome thật + rebrowser + stealth) | Rất tốt | Chrome thật + patch + stealth. (Lưu ý: maintainer có thông báo dừng cập nhật 2025.) |

---

## Gợi ý cho ứng dụng mới (browser-controller)

Để **giả lập trình duyệt giống thật nhất, ít bị detect bot**:

1. **Ưu tiên 1:**  
   Dùng **Chrome/Edge cài sẵn** + **Puppeteer** với:
   - `rebrowser-puppeteer-core` (hoặc `rebrowser-puppeteer`) thay cho `puppeteer-core`/`puppeteer`
   - `puppeteer-extra` + `puppeteer-extra-plugin-stealth`
   - Connect tới Chrome đang chạy với `--remote-debugging-port=9222` (hoặc dùng **puppeteer-real-browser** nếu vẫn tương thích).

2. **Ưu tiên 2 – Vẫn dùng Playwright:**  
   - Thay `playwright` bằng **rebrowser-playwright** (patch CDP).
   - Launch **Chrome/Edge đường dẫn thật** (executablePath trỏ tới chrome.exe/msedge.exe) thay vì Chromium của Playwright.
   - Bật headed, set args: `--disable-blink-features=AutomationControlled`, viewport/UA/locale/timezone nhất quán.

3. **Luôn làm thêm:**  
   - Fingerprint nhất quán (UA, viewport, locale, timezone).  
   - Hành vi giống người: delay, typing từng ký tự, scroll mượt.

Tóm lại: công nghệ “giống thật nhất” là **trình duyệt thật (Chrome/Edge)** + **driver đã patch CDP (rebrowser)** + **stealth (ẩn webdriver/automation)** + **cấu hình và hành vi giống người**. **Ứng dụng browser-controller** đã áp dụng: **puppeteer-real-browser** (Chrome thật + rebrowser + stealth).
