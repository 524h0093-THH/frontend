# CineSOA Frontend

React + TypeScript + Vite, nằm hoàn toàn trong `frontend/`. Backend là nguồn sự thật: UI không tự tính hạn, trạng thái booking/thanh toán hay quyền.

## Chạy

```bash
cd frontend
cp .env.example .env     # VITE_API_BASE_URL để trống = cùng origin
npm install
npm run dev              # http://localhost:5173, proxy /api -> VITE_DEV_PROXY_TARGET (mặc định http://localhost:80)
npm run build            # type-check + build vào dist/
```

Triển khai: copy `dist/` thay cho `frontend/static` mà Nginx đang phục vụ ở `/` (cần fallback `try_files $uri /index.html` cho SPA routes).

## Routes
`/`, `/login`, `/showtimes/:id/seats`, `/bookings/:id`, `/bookings/:id/payment`, `/tickets[?booking_id=]`, `/staff/check-in`, `/admin/{bookings|payments|refunds|tickets}`.

## Quy tắc đã áp dụng
- `Idempotency-Key` (UUID v4, có dự phòng khi không phải secure context) cho mỗi lần tạo booking; khóa lưu theo (suất, bộ ghế) trong sessionStorage nên refresh/retry dùng lại khóa, bị xóa khi gặp lỗi nghiệp vụ cuối cùng.
- Hạn giữ ghế lấy từ `effective_expires_at`; đếm ngược chỉ để hiển thị, về 0 thì tải lại booking từ backend.
- `payment-link`: 202 → poll backoff (1s→8s, tối đa 20 lần), 200 → hiện `pay_url` **nguyên vẹn** (không thêm query vào URL đã ký của provider), 409/404 → dừng; dừng khi unmount hoặc booking không còn thanh toán được.
- Hủy booking là bất đồng bộ (`CANCELLATION_PENDING`): UI khóa nút và hỏi lại backend tới khi `CANCELLED` (tối đa ~40s).
- QR: `GET /tickets` **không bao giờ** trả `qr_token` (backend chỉ lưu hash). Raw token chỉ có từ `POST /tickets/{id}/qr/reissue` (cooldown 60s → `QR_REISSUE_COOLDOWN`). Token chỉ nằm trong bộ nhớ tab, không ghi storage; tải lại trang thì phải bấm "Hiện mã QR" lại.
- Admin: tham số lọc khác nhau theo service (booking: `page_size`+`status_filter`; ticket: `limit`+`status_filter`; payment/refund: `limit`+`status`). Lọc `booking_id` đã bỏ vì backend không hỗ trợ. Mọi trường token/secret/hash bị lọc khỏi bảng.
- Admin refund retry: `POST /admin/refunds/{id}/retry` với `reason` bắt buộc (backend: ADMIN, `FAILED → REQUESTED`, ghi audit). Chỉ hiện nút với refund `FAILED`.
- `GET /bookings` của khách trả toàn bộ danh sách không phân trang → lọc status và chia trang ở client (chỉ để hiển thị).
- Check-in: `STAFF` và `ADMIN` (đúng với backend). `POST /check-ins` không trả `checked_in_at`, UI không tự bịa giờ check-in.
- Guard route theo role chỉ là UX; backend vẫn kiểm tra quyền.

## Còn lưu ý
- Backend hiện báo `refund_status: NOT_SUPPORTED` khi hủy booking đã thanh toán; UI hiển thị đúng thông điệp đó và không hứa hoàn tiền.
- Nút hủy chỉ hiện cho `HELD`/`CONFIRMED` (backend còn cho hủy `PAYMENT_PENDING`, UI cố ý không mở để tránh race với thanh toán đang chạy).
- `node_modules` trong bản zip gốc là bản cài cho Windows; hãy chạy `npm install` lại trên máy của bạn trước khi `npm run build`.
