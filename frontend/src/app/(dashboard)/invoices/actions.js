'use server';

import { cookies } from 'next/headers';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getApiBaseUrl = () =>
  (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:5000/api'
  ).replace(/\/+$/, '');

export async function sendInvoiceReminderAction({
  invoiceId,
  email,
  message,
  accessToken,
} = {}) {
  const safeId = Number(invoiceId);
  if (!Number.isInteger(safeId) || safeId <= 0) {
    return {
      success: false,
      message: 'ID hóa đơn không hợp lệ.',
    };
  }

  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
    return {
      success: false,
      message: 'Địa chỉ email người nhận không hợp lệ.',
    };
  }

  const trimmedMessage = typeof message === 'string' ? message.trim() : '';
  if (trimmedMessage.length > 2000) {
    return {
      success: false,
      message: 'Lời nhắn tối đa 2.000 ký tự.',
    };
  }

  const headers = {
    'Content-Type': 'application/json',
  };

  if (typeof accessToken === 'string' && accessToken.trim()) {
    headers.Authorization = `Bearer ${accessToken.trim()}`;
  }

  try {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }
  } catch {
    // Bỏ qua nếu không đọc được cookie ở ngữ cảnh gọi
  }

  try {
    const response = await fetch(
      `${getApiBaseUrl()}/invoices/${safeId}/send-reminder`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: trimmedEmail || undefined,
          message: trimmedMessage || undefined,
        }),
        cache: 'no-store',
      }
    );

    const rawText = await response.text();
    let payload = null;
    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch {
      payload = null;
    }

    if (!response.ok || !payload?.success) {
      return {
        success: false,
        message:
          payload?.message ||
          `Không thể gửi email nhắc thanh toán (HTTP ${response.status}).`,
      };
    }

    return {
      success: true,
      message: payload.message || 'Đã gửi email nhắc thanh toán.',
      data: payload.data || null,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err?.message ||
        'Không thể kết nối đến máy chủ Backend để gửi email.',
    };
  }
}
