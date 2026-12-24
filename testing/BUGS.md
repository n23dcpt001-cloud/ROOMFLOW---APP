# Ghi nhận kiểm thử RoomFlow

## UI-01. Đăng xuất chưa thu hồi phiên làm mới

Trạng thái mở. Ưu tiên sửa trước khi dùng dữ liệu thật. Tái hiện trên Chromium, develop d4bdb17, máy thử local ngày 24/12/2026.

1. Đăng nhập bằng tài khoản thử. Nhấn F12, vào Network, bật Preserve log.
2. Lọc theo logout. Bấm Đăng xuất ở thanh trên.
3. Kiểm tra danh sách request và tên cookie trong Application > Cookies. Không chia sẻ giá trị cookie.

**Mong đợi** Ứng dụng gửi POST /api/auth/logout, máy chủ xóa cookie và thu hồi refresh token. Khi thử làm mới phiên cũ, API từ chối.

**Thực tế** Trang về /login. Không thấy POST /api/auth/logout và cookie refreshToken vẫn còn. Chưa kết luận có thể truy cập lại dữ liệu chỉ bằng F5.

**Vị trí cần kiểm tra** frontend/src/components/layout/Navbar.js gọi logout trong frontend/src/context/AuthContext.js. Hàm hiện chỉ dọn localStorage và trạng thái giao diện. Hai bước API-09 và API-10 gọi trực tiếp API đăng xuất và làm mới phiên đều đạt.

**Kiểm lại sau sửa** Đăng nhập mới, bấm Đăng xuất, xác nhận có request logout thành công, cookie biến mất, refresh thất bại và tải lại trang quản trị yêu cầu đăng nhập. Nhờ dev kiểm tra cả trường hợp mất mạng.

## TC-24. Chưa xác minh gửi thư qua Ethereal

Bảng 5.1 trong báo cáo ghi nhận HTTP 502 do không kết nối được Ethereal. API-54 và API-85 ở bộ mở rộng dùng SMTP giả lập trên máy. Thư đi tới máy thử, không đến hộp thư thật. Khi có môi trường thử đã bật Ethereal, gửi một thư nhắc hạn đến địa chỉ thử của nhóm, kiểm tra mã HTTP và đường dẫn xem trước. Không đổi cấu hình máy chủ đang phục vụ nhóm.

## Mẫu báo lỗi mới

- Mã, người kiểm tra, ngày, nhánh và phiên bản
- Màn hình, trình duyệt, điều kiện ban đầu
- Các bước, dữ liệu mẫu, kết quả mong đợi, thực tế
- Ảnh đã che thông tin nhạy cảm, người sửa, mã commit sửa
- Ngày chạy lại và kết quả
