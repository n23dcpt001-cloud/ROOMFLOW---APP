# RoomFlow — API Contract

**Base URL (Local):** `http://localhost:5000/api`  
**Xác thực:** JWT Bearer token qua header `Authorization: Bearer <accessToken>` và `refreshToken` qua HttpOnly Cookie (`withCredentials: true`).  

**Định dạng phản hồi thành công:**

    {
      "success": true,
      "message": "Thông báo (tùy chọn)",
      "data": {}
    }

**Định dạng phản hồi lỗi (`4xx` / `5xx`):**

    {
      "success": false,
      "message": "Mô tả lỗi bằng tiếng Việt"
    }

---

## 1. Health Check

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Kiểm tra trạng thái hoạt động của Backend |

## 2. Xác thực (`/api/auth`)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Đăng ký tài khoản (`email`, `password`, `fullName`, `phone?`, `role?`) |
| `POST` | `/api/auth/login` | Public | Đăng nhập, trả về `accessToken` + `user`, đặt HttpOnly Cookie `refreshToken` |
| `POST` | `/api/auth/refresh` | Cookie/Body | Xoay vòng `refreshToken` và cấp `accessToken` mới |
| `POST` | `/api/auth/logout` | Public/Cookie | Thu hồi `refreshToken` trong DB và xóa cookie |
| `GET` | `/api/auth/me` | JWT | Lấy thông tin người dùng đang đăng nhập |

## 3. Khu trọ, Phòng trọ & Người thuê

| Nhóm | Prefix | Quyền | Nghiệp vụ chính |
| :--- | :--- | :--- | :--- |
| Khu trọ | `/api/properties` | `LANDLORD` | CRUD danh sách khu trọ của chủ trọ |
| Phòng trọ | `/api/rooms` | `LANDLORD` | CRUD phòng trọ kèm trạng thái (`AVAILABLE`, `OCCUPIED`, `MAINTENANCE`) |
| Người thuê | `/api/tenants` | `LANDLORD` | CRUD thông tin người thuê |

## 4. Hợp đồng (`/api/contracts`)

*Quyền:* `authenticate` + `authorize('LANDLORD')`

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/contracts` | Danh sách hợp đồng (lọc theo khu trọ, trạng thái, tìm kiếm) |
| `GET` | `/api/contracts/:id` | Chi tiết hợp đồng |
| `POST` | `/api/contracts` | Tạo hợp đồng mới, chặn trùng `ACTIVE` trên cùng phòng, tự đổi `Room.status` sang `OCCUPIED` |
| `PUT` | `/api/contracts/:id` | Cập nhật hợp đồng |
| `PATCH` | `/api/contracts/:id/terminate` | Thanh lý / kết thúc hợp đồng và đồng bộ lại `Room.status` |
| `DELETE` | `/api/contracts/:id` | Xóa hợp đồng (chặn nếu đã có hóa đơn) |

## 5. Chỉ số điện nước (`/api/utilities`)

*Quyền:* `authenticate` + `authorize('LANDLORD')`

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/utilities` | Danh sách chỉ số điện nước (lọc theo từ khóa, khu trọ, phòng, tháng, năm) |
| `GET` | `/api/utilities/room/:roomId/latest` | Lấy chỉ số kỳ gần nhất để gợi ý số cũ |
| `GET` | `/api/utilities/:id` | Chi tiết bản ghi điện nước |
| `POST` | `/api/utilities` | Ghi nhận chỉ số mới (chặn trùng kỳ và số mới < số cũ) |
| `PUT` | `/api/utilities/:id` | Cập nhật chỉ số điện nước |
| `DELETE` | `/api/utilities/:id` | Xóa bản ghi điện nước |

## 6. Hóa đơn, Thanh toán, PDF & Email (`/api/invoices`)

*Quyền:* `authenticate` + `authorize('LANDLORD')`

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/invoices` | Danh sách hóa đơn kèm `summary` (lọc `propertyId`, `roomId`, `contractId`, `month`, `year`, `status`, `search`) |
| `GET` | `/api/invoices/preview?contractId=&month=&year=` | Xem trước tiền phòng, điện nước, mã hóa đơn gợi ý và kiểm tra trùng kỳ |
| `POST` | `/api/invoices/generate-monthly` | Lập hóa đơn hàng loạt cho các hợp đồng `ACTIVE` chưa có hóa đơn trong kỳ |
| `GET` | `/api/invoices/:id` | Chi tiết hóa đơn kèm `items`, `payments`, `utilityReading` |
| `POST` | `/api/invoices` | Tạo hóa đơn mới (tự lấy điện nước nếu chưa truyền tay) |
| `PUT` | `/api/invoices/:id` | Cập nhật hóa đơn (tự tính lại `totalAmount` và `status`) |
| `DELETE` | `/api/invoices/:id` | Xóa hóa đơn (chặn nếu đã có giao dịch thanh toán) |
| `POST` | `/api/invoices/:id/payments` | Ghi nhận thanh toán (`amount`, `method`: `BANK_TRANSFER`/`CASH`, `paidAt?`, `note?`) |
| `DELETE` | `/api/invoices/:id/payments/:paymentId` | Xóa giao dịch thanh toán và đồng bộ lại trạng thái hóa đơn |
| `GET` | `/api/invoices/:id/pdf` | Xuất và tải về hóa đơn PDF (`application/pdf`) |
| `POST` | `/api/invoices/:id/send-reminder` | Gửi email nhắc hạn / xác nhận thanh toán (FE gọi qua Next.js Server Action `sendInvoiceReminderAction`) |

## 7. Thống kê Dashboard (`/api/dashboard`)

*Quyền:* `authenticate` + `authorize('LANDLORD')`

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/dashboard?month=&year=&propertyId=` | Trả về `overview`, `financials`, `revenueChart` (6 tháng gần nhất), `expiringContracts`, `recentInvoices`, `recentPayments` |
