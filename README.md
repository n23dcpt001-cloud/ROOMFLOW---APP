# RoomFlow — Hệ thống Quản lý Nhà trọ & Căn hộ

**RoomFlow** là ứng dụng web full-stack hỗ trợ chủ trọ số hóa toàn bộ quy trình vận hành: quản lý khu trọ, phòng trọ, người thuê, hợp đồng, ghi nhận chỉ số điện nước, lập hóa đơn tự động, theo dõi thanh toán/công nợ, xuất hóa đơn PDF, gửi email nhắc hạn qua Next.js Server Action và thống kê doanh thu trên Dashboard.

---

## Tính năng chính

- **Xác thực & phân quyền (Auth / RBAC):** Đăng ký, đăng nhập, cấp JWT Access Token (`Bearer`) kết hợp Refresh Token xoay vòng (rotate) lưu dạng băm `SHA-256` trong PostgreSQL và gửi qua `HttpOnly` Cookie (`POST /api/auth/refresh`, `POST /api/auth/logout`). Middleware `authenticate` và `authorize('LANDLORD')` bảo vệ toàn bộ route nghiệp vụ.
- **Quản lý Khu trọ, Phòng trọ & Người thuê:** Đầy đủ CRUD cho khu trọ (`/properties`), phòng trọ kèm 3 trạng thái `AVAILABLE` / `OCCUPIED` / `MAINTENANCE` (`/rooms`) và thông tin người thuê (`/tenants`).
- **Quản lý Hợp đồng (`/contracts`):** Chặn tạo trùng hợp đồng đang hiệu lực (`ACTIVE`) trên cùng phòng, tự động đồng bộ trạng thái phòng (`AVAILABLE` ↔ `OCCUPIED`) trong `prisma.$transaction`, chặn xóa hợp đồng đã phát sinh hóa đơn.
- **Ghi nhận Điện nước (`/utilities`):** Tự gợi ý chỉ số cũ từ kỳ gần nhất, chặn số mới nhỏ hơn số cũ, chặn trùng kỳ `(roomId, month, year)` và tính tạm thành tiền theo đơn giá hợp đồng (mặc định 3.500đ/kWh điện, 15.000đ/m³ nước).
- **Hóa đơn & Thanh toán (`/invoices`):**
  - Xem trước và tự động lấy tiền phòng + chỉ số điện nước khi lập hóa đơn đơn lẻ hoặc **lập hàng loạt** theo tháng/khu trọ.
  - Hỗ trợ thêm/xóa các khoản phí phát sinh chi tiết (rác, wifi, gửi xe...).
  - Ghi nhận thanh toán từng phần hoặc thu đủ (`BANK_TRANSFER` / `CASH`), tự động đồng bộ trạng thái `UNPAID`, `PAID`, `OVERDUE`.
- **Xuất hóa đơn PDF:** Tạo và tải file `.pdf` khổ A4 chuẩn tiếng Việt trực tiếp từ Backend (`pdfkit`), gồm thông tin phòng/người thuê, chi tiết chỉ số điện nước, phụ phí, tổng kết công nợ và lịch sử thanh toán.
- **Gửi Email nhắc hạn qua Next.js Server Action:** Tích hợp `sendInvoiceReminderAction` (`'use server'`) ngay trong modal chi tiết hóa đơn. Chưa cấu hình SMTP thật thì Backend tự chuyển sang chế độ test **Ethereal** và trả về đường link xem thử email.
- **Validation với React Hook Form + Zod:** Áp dụng tại các biểu mẫu trọng tâm trên trang `/invoices` (tạo/sửa hóa đơn kèm danh sách phí phát sinh động `useFieldArray`, ghi nhận thanh toán, gửi email nhắc hạn).
- **Dashboard tổng quan (`/dashboard`):** Hiển thị số khu trọ, phòng, tỷ lệ lấp đầy, người thuê, hợp đồng đang hiệu lực, phát sinh kỳ, thực thu tháng, công nợ, biểu đồ doanh thu 6 tháng gần nhất, hợp đồng sắp hết hạn, hóa đơn và thanh toán gần đây.

---

## Công nghệ sử dụng

| Tầng | Công nghệ / Thư viện |
| :--- | :--- |
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack, Server Actions), React, Tailwind CSS, Axios, Lucide React, React Hook Form, Zod, `@hookform/resolvers` |
| **Backend** | Node.js, Express `5.3.0`, Prisma `6.19.3`, PostgreSQL, JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `nodemailer`, `pdfkit` |
| **Công cụ & Quản lý mã nguồn** | Git / GitHub (nhánh `main` ← `develop` ← `feat/*`), Postman |

---

## Cấu trúc thư mục

    ROOMFLOW---APP/
    ├── backend/
    │   ├── prisma/
    │   │   └── schema.prisma            # Thiết kế CSDL PostgreSQL (Prisma)
    │   ├── src/
    │   │   ├── config/prisma.js         # Khởi tạo Prisma Client
    │   │   ├── controllers/             # auth, contract, utility, invoice, dashboard, property, room, tenant
    │   │   ├── middlewares/             # auth.middleware.js, error.middleware.js
    │   │   ├── routes/                  # auth, property, room, tenant, contract, utility, invoice, dashboard
    │   │   ├── services/                # email.service.js, pdf.service.js
    │   │   ├── utils/validators.js      # Hàm kiểm tra và chuẩn hóa dữ liệu
    │   │   ├── app.js                   # Cấu hình Express, CORS, cookies & routes
    │   │   └── server.js                # Điểm khởi chạy server
    │   ├── .env.example                 # Mẫu biến môi trường Backend
    │   └── package.json
    ├── frontend/
    │   ├── src/
    │   │   ├── app/
    │   │   │   ├── login/, register/    # Đăng nhập & Đăng ký
    │   │   │   └── (dashboard)/
    │   │   │       ├── dashboard/       # Trang tổng quan & thống kê
    │   │   │       ├── properties/      # Quản lý khu trọ
    │   │   │       ├── rooms/           # Quản lý phòng trọ
    │   │   │       ├── tenants/         # Quản lý người thuê
    │   │   │       ├── contracts/       # Quản lý hợp đồng
    │   │   │       ├── utilities/       # Ghi nhận điện nước
    │   │   │       └── invoices/        # page.js, actions.js (Server Action), schemas.js (Zod)
    │   │   └── lib/api.js               # Cấu hình Axios & interceptor tự làm mới token
    │   └── package.json
    ├── docs/
    │   └── api-contract.md              # Tài liệu hợp đồng API
    └── README.md

---

## Yêu cầu hệ thống

- **Node.js** (khuyến nghị bản LTS `18+` hoặc `20+`) và **npm**
- **PostgreSQL** đang chạy local hoặc cloud (Neon, Supabase, Render, Railway...)

---

## Hướng dẫn cài đặt & chạy local

### 1. Clone dự án

    git clone <URL-repo-ROOMFLOW---APP>
    cd ROOMFLOW---APP
    git checkout develop

*(Sau khi nhóm merge phát hành cuối kỳ, có thể dùng nhánh `main`.)*

### 2. Cài đặt & chạy Backend (cổng `5000`)

    cd backend
    npm install

Tạo file `backend/.env` từ file mẫu `backend/.env.example`, điền thông tin kết nối PostgreSQL và chuỗi bí mật JWT:

    PORT=5000
    NODE_ENV=development
    CLIENT_URL=http://localhost:3000

    DATABASE_URL="postgresql://postgres:password@localhost:5432/roomflow?schema=public"

    JWT_SECRET=thay_bang_chuoi_bi_mat_access_token
    JWT_ACCESS_EXPIRES_IN=1h
    JWT_REFRESH_SECRET=thay_bang_chuoi_bi_mat_refresh_token
    JWT_REFRESH_EXPIRES_IN=7d

    # Để trống SMTP_USER/SMTP_PASS sẽ tự dùng Ethereal để test email
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_SECURE=false
    SMTP_USER=
    SMTP_PASS=
    MAIL_FROM=RoomFlow <no-reply@roomflow.local>

    # Tùy chọn đường dẫn font Unicode khi deploy Linux/Docker
    PDF_FONT_PATH=
    PDF_FONT_BOLD_PATH=

Đồng bộ Prisma schema lên PostgreSQL và khởi chạy server:

    npx prisma generate
    npx prisma migrate dev
    npm run dev

*(Nếu chưa có thư mục migration hoặc chỉ muốn đẩy nhanh schema lên DB local, dùng `npx prisma db push`.)*

Kiểm tra nhanh tại `http://localhost:5000/api/health` → trả về `{"success":true,"message":"RoomFlow API is running"}`.

### 3. Cài đặt & chạy Frontend (cổng `3000`)

Mở một cửa sổ Terminal mới:

    cd frontend
    npm install

Tạo file `frontend/.env.local` với nội dung:

    NEXT_PUBLIC_API_URL=http://localhost:5000/api

*(Tùy chọn: nếu Next.js Server Action chạy khác host mạng nội bộ với URL public, khai báo thêm `API_URL=http://localhost:5000/api`.)*

Khởi chạy ở chế độ phát triển:

    npm run dev

Truy cập `http://localhost:3000`, đăng ký tài khoản chủ trọ (`LANDLORD`) và đăng nhập để sử dụng.

### 4. Build kiểm tra Production (Frontend)

    cd frontend
    npm run build

Đã kiểm tra build thành công với 11 route chính (`/`, `/login`, `/register`, `/dashboard`, `/properties`, `/rooms`, `/tenants`, `/contracts`, `/utilities`, `/invoices`, `/_not-found`).

---

## Cấu hình Email & PDF

- **Email (Nodemailer):**
  - **Chế độ test (mặc định):** Để trống `SMTP_USER` và `SMTP_PASS` trong `backend/.env`, hệ thống tự tạo tài khoản **Ethereal** (cần kết nối Internet) và hiển thị đường link xem trước email ngay trên giao diện.
  - **Chế độ Gmail thật:** Điền `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=<gmail>`, `SMTP_PASS=<App 16 Password ký tự>`.
- **Xuất PDF tiếng Việt (`pdfkit`):**
  - Trên Windows, service tự dò font Unicode có sẵn (`Arial`, `Tahoma`, `Segoe UI`, `Times New Roman`).
  - Khi deploy trên **Linux / Docker**, cần đặt cặp font Unicode (ví dụ `Roboto-Regular.ttf` và `Roboto-Bold.ttf`) vào `backend/src/assets/fonts/` hoặc khai báo `PDF_FONT_PATH` và `PDF_FONT_BOLD_PATH` để tránh lỗi mất dấu.

---

## Tài liệu API

Chi tiết toàn bộ endpoint, phương thức, phân quyền và cấu trúc JSON xem tại [`docs/api-contract.md`](./docs/api-contract.md).

Các nhóm API chính:

- `/api/health` — Kiểm tra trạng thái Backend
- `/api/auth` — Đăng ký, đăng nhập, refresh token, đăng xuất, thông tin tài khoản
- `/api/properties`, `/api/rooms`, `/api/tenants` — CRUD khu trọ, phòng trọ, người thuê
- `/api/contracts` — Quản lý & thanh lý hợp đồng
- `/api/utilities` — Ghi nhận & tra cứu chỉ số điện nước
- `/api/invoices` — Lập hóa đơn đơn/hàng loạt, thanh toán, xuất PDF, gửi email nhắc hạn
- `/api/dashboard` — Số liệu tổng hợp, biểu đồ doanh thu 6 tháng & công nợ

---

## Lưu ý khi triển khai (Deploy)

- Đảm bảo `CLIENT_URL` ở Backend trùng chính xác với domain Frontend để CORS và cookie `refreshToken` hoạt động (`credentials: true`).
- Ở môi trường `NODE_ENV=production`, cookie `refreshToken` tự bật `secure: true` và `sameSite: 'none'`, nên cả Backend và Frontend cần chạy qua HTTPS nếu đặt khác domain.
- Không commit các file chứa thông tin nhạy cảm (`backend/.env`, `frontend/.env.local`).
- Nên đặt `JWT_SECRET` và `JWT_REFRESH_SECRET` thành hai chuỗi ngẫu nhiên khác nhau.

---

## Phân công nhóm thực hiện

- **Thái An:** Khởi tạo BE/FE, thiết kế Database & sơ đồ ERD, Auth/RBAC & Refresh Token, CRUD Khu trọ – Phòng – Người thuê, gửi Email + Next.js Server Action, Dashboard hoàn chỉnh, quản lý GitHub/API contract/Deploy.
- **Thanh Tài:** Luồng BE + FE cho Hợp đồng – Điện nước – Hóa đơn – Thanh toán, API thống kê doanh thu/công nợ, validation React Hook Form + Zod, xuất hóa đơn PDF theo tháng.
- **Hữu Minh:** Lập Test Checklist, kiểm thử API (Postman) & giao diện đầu–cuối (desktop/mobile), biên tập báo cáo PDF, slide thuyết trình và video demo.

---

## Quy ước nhánh Git

- `main`: Phiên bản hoàn chỉnh sẵn sàng nộp / triển khai.
- `develop`: Nhánh tích hợp chính trong quá trình phát triển.
- `feat/<ten-tinh-nang>`: Nhánh phát triển tính năng riêng, sau khi hoàn tất tạo Pull Request vào `develop`.
