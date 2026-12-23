# TNhan Garden — Vườn mẹo & công cụ cá nhân

Ứng dụng **PWA offline-first** lưu trữ ghi chú, mẹo thao tác, lệnh, checklist và tài liệu cá nhân. Vanilla JS thuần, **zero-CDN** (không thư viện ngoài), CSP chặt chẽ, chạy được trên mọi trình duyệt hiện đại — kể cả khi offline (nhờ Service Worker cache).

## Tính năng

- **Wiki mini ghi chú**: thêm/sửa/xóa thẻ, ghim, phân chủ đề động, thẻ markdown an toàn (v9) và **Reader Mode** đọc toàn màn hình.
- **Tìm kiếm mạnh**: Ctrl+K mở modal tìm kiếm, ô lọc nhanh trên sidebar (v16), tìm **không phân biệt dấu tiếng Việt**, lọc theo `#tag`.
- **Biến động `{{VAR}}`**: chèn giá trị động vào khối lệnh trong thẻ (vd `{{TEN_MAY}}`) khi sao chép.
- **Checklist & ghi chú nhanh**: mục `- [ ]` trong ghi chú, xem sao chép/sửa dễ dàng.
- **Quick Launch bar** (v10): pill link nhanh tới các app TNhan khác.
- **Bookmark/Link**: mỗi thẻ có thể gắn URL `http(s)://` (chặn `javascript:`/`data:`).
- **Bulk actions** (Admin): chọn nhiều, chuyển chủ đề, ghim/bỏ ghim, xóa hàng loạt.
- **Sao lưu**: xuất/nhập JSON (AES-GCM tùy chọn), xuất Markdown theo bộ lọc, khôi phục mẫu.
- **Đồng bộ file repo** (v17): tự nạp `./data/garden-notes.json` khi mở app; Admin xuất file để `git push` lên repo GitHub — dùng để mang ghi chú sang máy/trình duyệt khác.

## Chế độ Khách / Admin

- **Khách**: chỉ xem, tìm kiếm, sao chép lệnh, checklist. Không thêm/sửa/xóa.
- **Admin**: đầy đủ quyền + sao lưu, quản lý chủ đề, chọn nhiều, đồng bộ file.
- Xác thực dùng `FIXED_ADMIN_HASH` trong `js/app.js` — **SHA-256(salt:password) cố định**, giống nhau trên mọi trình duyệt/profile, không tự đặt mật khẩu mới. Hash nằm trong source public → chỉ là khóa giao diện chống bấm nhầm, **không phải bảo mật thật**. Ai có quyền sửa code đều đổi được chế độ Admin qua console.

## Đổi mật khẩu Admin

Không ghi mật khẩu thật vào repo. Để đổi mật khẩu:

1. Sinh hash mới (chạy Node, thay `MAT_KHAU_MOI`):
   ```
   node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');console.log(s+':'+c.createHash('sha256').update(s+':MAT_KHAU_MOI').digest('hex'))"
   ```
2. Dán `salt:hash` kết quả thay giá trị `FIXED_ADMIN_HASH` trong `js/app.js`.
3. Nâng `CACHE_NAME` trong `service-worker.js` (vd `tnhan-garden-v18`) để client nhận code mới.

## Đồng bộ qua `data/garden-notes.json` (v17)

File `data/garden-notes.json` trong repo lưu: `categories`, `notes`, `deletedNoteIds` (tombstone). Khi mở app, trình duyệt **tự tải file** (`connect-src 'self'` nên chỉ đọc được cùng origin — trên GitHub Pages là chính repo) và merge vào `localStorage`:

- Thẻ mới từ repo → thêm vào máy.
- Thẻ trùng `id` → chỉ ghi đè khi bản repo **mới hơn** (`updatedAt` lớn hơn) — bản local đang sửa dở được giữ.
- `deletedNoteIds` → thẻ bị xóa bên repo sẽ bị xóa ở máy nếu chưa sửa sau đó.
- Thẻ gắn `#private`/`#riengtu` có thể loại khi xuất (mặc định bật) để không lộ thông tin kín lên repo công khai.

**Quy trình:** Admin mở **Sao lưu → Đồng bộ file GitHub** → tích "Bỏ qua #private/#riengtu" (mặc định) → **Xuất garden-notes.json** → chép đè vào `data/garden-notes.json` → `git commit` + `git push`. Máy khác mở app sẽ tự nhận bản mới. **Không ghi mật khẩu, IP nội bộ hay dữ liệu nhạy cảm vào ghi chú nếu repo công khai.**

## Cấu trúc

```
index.html          # Markup (CSP-safe, không inline style/script)
css/style.css       # Dark/Light theme qua CSS variables
js/app.js           # UI logic (vanilla, DOM API)
js/store.js         # GardenStore: localStorage + merge/payload đồng bộ
js/search.js        # normalizeText (bỏ dấu) + GardenSearch
js/data.js          # 35 thẻ mẹo mẫu mặc định
service-worker.js   # Cache-first assets; Network-First cho data/garden-notes.json
data/garden-notes.json  # File đồng bộ (rỗng ban đầu)
tests/              # check-static.mjs + test-cdp.mjs (CDP headless)
```

## Chạy & kiểm thử

- Mở trực tiếp `index.html` hoặc serve tĩnh bất kỳ (`npx serve`, `python -m http.server`).
- Kiểm thử: `node --check js/*.js`, `node tests/check-static.mjs`, `node tests/test-cdp.mjs` (cần Chrome/Edge headless).

## App TNhan liên quan

- [tnhan-office](../tnhan-office) — văn phòng
- [tnhan-pdf](../tnhan-pdf) — xử lý PDF
- [tnhan-rescue](../tnhan-rescue) — cứu dữ liệu
- [tnhan-lich](../tnhan-lich) — lịch

> Lưu ý: `data/garden-notes.json` trên repo chỉ là **dữ liệu đồng bộ tùy chọn** — app vẫn hoạt động hoàn toàn offline với `localStorage`.
