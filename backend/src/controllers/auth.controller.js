const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

const hashToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const safeCompareHex = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
};

const getAccessSecret = () => process.env.JWT_SECRET;
const getRefreshSecret = () =>
  process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;

const signAccessToken = (user) =>
  jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    },
    getAccessSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h' }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    {
      userId: user.id,
      type: 'refresh',
    },
    getRefreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

const getRefreshCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
};

const getClearRefreshCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
};

const register = async (req, res) => {
  try {
    const { email, password, fullName, phone, role } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ email, mật khẩu và họ tên',
      });
    }

    const trimmedEmail = String(email).trim();
    const existingUser = await prisma.user.findUnique({
      where: { email: trimmedEmail },
    });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được sử dụng',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role === 'TENANT' ? 'TENANT' : 'LANDLORD';

    const user = await prisma.user.create({
      data: {
        email: trimmedEmail,
        password: hashedPassword,
        fullName: String(fullName).trim(),
        phone: phone || null,
        role: userRole,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Đăng ký tài khoản thành công',
      data: user,
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập email và mật khẩu',
      });
    }

    const trimmedEmail = String(email).trim();
    const user = await prisma.user.findUnique({ where: { email: trimmedEmail } });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashToken(refreshToken) },
    });

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Đăng nhập thành công',
      data: {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
  }
};

const refresh = async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!rawToken) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy refresh token',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(rawToken, getRefreshSecret());
    } catch {
      res.clearCookie('refreshToken', getClearRefreshCookieOptions());
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
      });
    }

    if (decoded?.type !== 'refresh' || !decoded?.userId) {
      res.clearCookie('refreshToken', getClearRefreshCookieOptions());
      return res.status(401).json({
        success: false,
        message: 'Refresh token không hợp lệ',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        refreshToken: true,
      },
    });

    const incomingHash = hashToken(rawToken);
    if (!user || !safeCompareHex(user.refreshToken, incomingHash)) {
      res.clearCookie('refreshToken', getClearRefreshCookieOptions());
      return res.status(401).json({
        success: false,
        message: 'Refresh token không hợp lệ hoặc đã bị thu hồi',
      });
    }

    // Xoay vòng (rotate) refresh token mới mỗi lần làm mới phiên
    const newAccessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: hashToken(newRefreshToken) },
    });

    res.cookie('refreshToken', newRefreshToken, getRefreshCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Làm mới phiên đăng nhập thành công',
      data: {
        accessToken: newAccessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
  }
};

const logout = async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (rawToken) {
      try {
        const decoded = jwt.verify(rawToken, getRefreshSecret());
        if (decoded?.type === 'refresh' && decoded?.userId) {
          await prisma.user.updateMany({
            where: {
              id: decoded.userId,
              refreshToken: hashToken(rawToken),
            },
            data: { refreshToken: null },
          });
        }
      } catch {
        // Token hết hạn hoặc không hợp lệ -> vẫn xóa cookie bình thường
      }
    }

    res.clearCookie('refreshToken', getClearRefreshCookieOptions());
    return res.status(200).json({
      success: true,
      message: 'Đăng xuất thành công',
    });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    console.error('GetMe error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
  }
};

module.exports = { register, login, refresh, logout, getMe };
