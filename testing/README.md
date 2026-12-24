# RoomFlow | Kiểm thử trên máy cá nhân

Bộ bổ sung cho nhánh develop, phiên bản d4bdb17. Không thay đổi mã nguồn ứng dụng. Từ thư mục gốc của một bản clone mới, dùng Node.js 24 LTS x64 có npm. Mở CMD thường, có mạng khi cài gói.

1. Chạy `node testing/start.cjs`. Lệnh dùng npm ci cho bản sao backend và công cụ kiểm thử, tạo PostgreSQL 16 riêng cho lượt chạy, chạy Prisma, mở máy chủ SMTP thử và API chỉ trên máy, sau đó chạy Newman. Đợi API READY. Kết quả gọn trong results/run-*.txt. Giữ cửa sổ mở.
2. Mở Postman Desktop. Import postman/RoomFlow.postman_collection.json, chọn No environment, chạy cả collection theo thứ tự mặc định 1 vòng, bật cookie. Không dùng dữ liệu thật. Không gửi lên Render hoặc Vercel. Mỗi lần chạy tạo 3 tài khoản thử riêng, xóa bản ghi nghiệp vụ của lượt thử và giữ tài khoản trong database tạm.
3. Muốn kiểm tra màn hình, mở CMD thứ hai từ gốc repo, chạy `node testing/web.cjs`. Sau Ready mở http://localhost:3000/register. Dùng tài khoản mẫu mới sau mỗi lần khởi động API. Xem results/UI-checklist.csv.
4. Khi xong bấm Ctrl+C ở cửa sổ web, sau đó ở cửa sổ API. Chờ PostgreSQL dừng. Dữ liệu thử còn trên máy trong testing/.local, không commit thư mục này. Khởi động lại tạo database khác.

## Diễn giải kết quả

- Mốc tham chiếu ở results/run-1798094507632.txt chạy ngày 24/12/2026 trên Linux x64, Node 24, PostgreSQL 16, nhánh develop d4bdb17, Newman 6.2.3 và SMTP nội bộ. Bộ 100 request có 292 phép kiểm tra đạt, 0 lỗi. Đã kiểm tra cả 44 cặp phương thức và đường dẫn theo 8 nhóm API cùng GET /api/health. Đây là độ phủ đường dẫn, chưa bao quát mọi giá trị đầu vào.
- results/API-100.csv đối chiếu mã, dữ liệu mẫu, HTTP dự kiến và thực tế theo thứ tự chạy. Các biến nằm trong bộ nhớ của từng lượt. Mở collection để xem chính xác điều kiện kiểm tra. Một số trường hợp trả 400, 401, 403, 404 hoặc 409 đúng thiết kế.
- results/UI-checklist.csv và results/evidence gồm ví dụ trên Chromium máy tính và chế độ giả lập điện thoại 393 × 852. Xem BUGS.md để tái hiện lỗi UI-01 và theo dõi TC-24.
- Không gộp kết quả với bảng 5.1 của báo cáo nhóm. Bảng đó dùng bộ 24 ca riêng, 23 đạt và 1 ca chờ thử lại qua Ethereal. SMTP nội bộ chỉ nhận và bỏ thư thử, không gửi ra Internet.
- Khởi động cần các cổng 5000, 5441 và 2525 trống. Giao diện dùng thêm 3000. Lần đầu cần tải các gói npm, bộ chạy PostgreSQL nhúng và Prisma. Không dùng quyền quản trị hay thay DATABASE_URL bằng dữ liệu thật. Đã chạy thực tế trên Linux x64. Chưa chạy xác minh trên Windows.

## Bàn giao

Chỉ đưa testing/ lên nhánh test/roomflow-qa. Không đưa .env, .local, node_modules, tệp thư, token, cookie, mật khẩu hoặc bản xuất chi tiết từ Runner lên Git. Khi kiểm lại, thêm ảnh tổng kết Postman đã che thông tin cá nhân và ghi rõ môi trường. Có thể tạo pull request vào develop để nhóm xem.
