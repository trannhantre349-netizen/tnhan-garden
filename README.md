# TNhan Garden

Sổ tay & wiki mini cá nhân — kho mẹo thực tế (công thức Excel, lệnh PowerShell/CMD, xử lý máy in & mạng, thói quen sống, sửa lỗi Windows) được tổ chức theo chủ đề, có tìm kiếm nhanh và sao chép 1 chạm.

## Tính năng chính

- **34 thẻ mẹo mẫu** chia theo chủ đề (Excel & Office, PowerShell & CMD, Máy in & Mạng, Đời sống, Windows & Sự cố) — có thể khôi phục bất cứ lúc nào.
- **Tìm kiếm nhanh `Ctrl + K`**: tìm không dấu tiếng Việt (gõ `may in`, `xoa rac`, `spooler` vẫn khớp), điều hướng bằng `↑` `↓` `Enter`.
- **Lọc theo chủ đề & `#tag`**: bấm trực tiếp vào tag trên thẻ để lọc nhanh, chip trên thanh trạng thái để bỏ lọc.
- **Sắp xếp**: Mới nhất / Cũ nhất / Tiêu đề A–Z (thẻ đã ghim luôn lên đầu).
- **Chế độ Khách / Admin**:
  - *Khách (mặc định)*: chỉ xem, lọc, tìm kiếm, sao chép lệnh, đổi giao diện Sáng/Tối và cỡ chữ.
  - *Admin*: thêm/sửa/xóa thẻ, ghim, quản lý chủ đề động, sao lưu/khôi phục JSON.
- **Sao lưu JSON**: xuất/nhập toàn bộ dữ liệu qua file `.json`.
- **PWA offline-first**: cài được như app, hoạt động hoàn toàn offline qua Service Worker.

## Riêng tư & bảo mật

- Toàn bộ dữ liệu lưu trong `localStorage` / `sessionStorage` **của chính trình duyệt** — không gửi đi đâu, không máy chủ.
- Chế độ Admin chỉ là **khóa giao diện phía client** (tránh bấm nhầm khi chia sẻ màn hình), mật khẩu được băm **SHA-256 + salt** qua WebCrypto — **không phải** biện pháp bảo mật thật, không lưu bí mật quan trọng lên đây.
- CSP chặt (`default-src 'self'`), zero-CDN, không `innerHTML`/`eval`.

## Phím tắt

| Phím | Chức năng |
|---|---|
| `Ctrl + K` | Mở tìm kiếm nhanh |
| `↑` / `↓` / `Enter` | Điều hướng & chọn kết quả |
| `Esc` | Đóng hộp thoại |

## Chạy & cài đặt

```bash
# Cách đơn giản nhất: mở trực tiếp file index.html
# hoặc chạy server tĩnh bất kỳ, ví dụ:
python -m http.server 8000
# rồi truy cập http://localhost:8000
```

Để dùng offline hoàn chỉnh (Service Worker chỉ hoạt động qua http/https hoặc localhost), hãy host thư mục này lên **GitHub Pages** hoặc bất kỳ static host nào — không cần build step, không cần npm.

## Cấu trúc

```
index.html          Giao diện & các <dialog>
css/style.css       Toàn bộ stylesheet (mobile-first, dark/light)
js/data.js          34 thẻ mẹo mẫu mặc định
js/store.js         Store localStorage, chủ đề động, phân quyền Admin
js/search.js        Modal tìm kiếm Ctrl+K (không dấu TV)
js/app.js           Orchestrator UI, auth WebCrypto, render thẻ
service-worker.js   Cache offline-first (CACHE_NAME tự bump mỗi bản)
```
