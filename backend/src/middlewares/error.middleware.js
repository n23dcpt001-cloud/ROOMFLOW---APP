const errorHandler = (err, req, res, next) => {
  // JSON body sai cú pháp
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu JSON gửi lên không hợp lệ',
    });
  }

  // Lỗi từ Prisma
  if (err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target)
      ? err.meta.target.join(', ')
      : String(err.meta?.target || '');

    let message = 'Dữ liệu bị trùng lặp';
    if (target.includes('roomNumber')) {
      message = 'Số phòng này đã tồn tại trong khu trọ';
    } else if (target.includes('email')) {
      message = 'Email này đã tồn tại';
    } else if (
      target.includes('roomId') &&
      target.includes('month') &&
      target.includes('year')
    ) {
      message = 'Chỉ số điện nước của phòng trong tháng này đã được ghi';
    } else if (target.includes('invoiceCode')) {
      message = 'Mã hóa đơn này đã tồn tại';
    } else if (
      target.includes('contractId') &&
      target.includes('month') &&
      target.includes('year')
    ) {
      message = 'Hóa đơn của hợp đồng trong tháng này đã tồn tại';
    }

    return res.status(409).json({
      success: false,
      message,
    });
  }

  if (err.code === 'P2003') {
    return res.status(409).json({
      success: false,
      message: 'Không thể xóa hoặc cập nhật do dữ liệu đang được liên kết ở mục khác',
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy dữ liệu yêu cầu',
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? 'Đã xảy ra lỗi hệ thống'
        : err.message || 'Yêu cầu không hợp lệ',
  });
};

module.exports = { errorHandler };
