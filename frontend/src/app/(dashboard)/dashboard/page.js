'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  DoorOpen,
  FileText,
  Loader2,
  Receipt,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';

const INVOICE_STATUS_META = {
  UNPAID: {
    label: 'Chưa thu',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  PAID: {
    label: 'Đã thu',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  OVERDUE: {
    label: 'Quá hạn',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

const PAYMENT_METHOD_LABEL = {
  BANK_TRANSFER: 'Chuyển khoản',
  CASH: 'Tiền mặt',
};

const EMPTY_DATA = {
  overview: {
    totalProperties: 0,
    totalRooms: 0,
    occupiedRooms: 0,
    availableRooms: 0,
    maintenanceRooms: 0,
    occupancyRate: 0,
    totalTenants: 0,
    activeContracts: 0,
  },
  financials: {
    month: 1,
    year: new Date().getFullYear(),
    invoicedAmount: 0,
    paidForPeriod: 0,
    outstandingAmount: 0,
    totalInvoicesCount: 0,
    paidInvoicesCount: 0,
    unpaidInvoicesCount: 0,
    overdueInvoicesCount: 0,
    collectedThisMonth: 0,
    totalDebtAllTime: 0,
    overdueAllTimeCount: 0,
    unpaidAllTimeCount: 0,
  },
  revenueChart: [],
  expiringContracts: [],
  recentInvoices: [],
  recentPayments: [],
};

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const formatCompactVnd = (value) => {
  const num = Number(value || 0);
  if (num >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (num >= 1_000) {
    return `${Math.round(num / 1_000)}k`;
  }
  return `${num}`;
};

const formatDateDisplay = (value) => {
  if (!value) return '--';
  const str = String(value);
  const ymd = /^\d{4}-\d{2}-\d{2}/.test(str)
    ? str.slice(0, 10)
    : (() => {
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
      })();
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
  }
  return '--';
};

const getDaysRemaining = (endDateValue) => {
  if (!endDateValue) return null;
  const end = new Date(endDateValue);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const endUtc = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate()
  );
  return Math.round((endUtc - todayUtc) / (1000 * 60 * 60 * 24));
};

const getErrorMessage = (err) =>
  err?.response?.data?.message ||
  err?.message ||
  'Không thể tải dữ liệu tổng quan';

const buildYearOptions = () => {
  const y = new Date().getFullYear();
  return [y - 2, y - 1, y, y + 1, y + 2];
};

export default function DashboardPage() {
  const { user } = useAuth();
  const yearOptions = useMemo(() => buildYearOptions(), []);

  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [propertyId, setPropertyId] = useState('');
  const [properties, setProperties] = useState([]);
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/properties')
      .then((res) => {
        if (!active) return;
        const list = res?.data?.data ?? res?.data;
        setProperties(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        // Bỏ qua lỗi tải danh sách khu trọ phụ để không chặn dashboard chính
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { month, year };
      if (propertyId) params.propertyId = propertyId;
      const res = await api.get('/dashboard', { params });
      setData(res?.data?.data || EMPTY_DATA);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [month, year, propertyId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const {
    overview,
    financials,
    revenueChart,
    expiringContracts,
    recentInvoices,
    recentPayments,
  } = data;

  const maxChartValue = useMemo(() => {
    const peak = Math.max(
      0,
      ...revenueChart.flatMap((item) => [
        Number(item.billedAmount || 0),
        Number(item.paidAmount || 0),
      ])
    );
    return peak > 0 ? peak : 1;
  }, [revenueChart]);

  const collectionRate =
    financials.invoicedAmount > 0
      ? Math.min(
          100,
          Math.round((financials.paidForPeriod / financials.invoicedAmount) * 100)
        )
      : 0;

  const totalRoomsSafe = overview.totalRooms > 0 ? overview.totalRooms : 1;
  const occupiedPct = (overview.occupiedRooms / totalRoomsSafe) * 100;
  const availablePct = (overview.availableRooms / totalRoomsSafe) * 100;
  const maintenancePct = (overview.maintenanceRooms / totalRoomsSafe) * 100;

  const periodLabel = `Tháng ${String(month).padStart(2, '0')}/${year}`;
  const openInvoicesTotal =
    financials.unpaidAllTimeCount + financials.overdueAllTimeCount;

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Xin chào, {user?.fullName || 'Chủ trọ'}!
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tổng quan vận hành và tình hình thu phí RoomFlow — {periodLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">Tất cả khu trọ</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            title="Làm mới số liệu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        <Link
          href="/utilities"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
        >
          <Zap className="h-3.5 w-3.5 text-amber-500" />
          Ghi điện nước
        </Link>
        <Link
          href="/invoices"
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          <Receipt className="h-3.5 w-3.5" />
          Quản lý hóa đơn &amp; thu tiền
        </Link>
        <Link
          href="/contracts"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
        >
          <FileText className="h-3.5 w-3.5 text-slate-500" />
          Hợp đồng
        </Link>
        <Link
          href="/rooms"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
        >
          <DoorOpen className="h-3.5 w-3.5 text-emerald-600" />
          Phòng trọ
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500">Khu trọ &amp; Phòng trọ</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {overview.occupiedRooms}/{overview.totalRooms} phòng
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Building2 className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {overview.totalProperties} khu trọ • Tỷ lệ lấp đầy{' '}
            <strong className="text-indigo-700">{overview.occupancyRate}%</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500">Hợp đồng hiệu lực</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {overview.activeContracts}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <FileText className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {overview.totalTenants} người thuê{' '}
            {propertyId ? 'đang ở khu này' : 'trong hệ thống'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500">
                Thực thu {String(month).padStart(2, '0')}/{year}
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {formatCurrency(financials.collectedThisMonth)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Phát sinh kỳ: {formatCurrency(financials.invoicedAmount)} (
            {collectionRate}% đã thu)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500">Tổng công nợ hiện tại</p>
              <p className="mt-1 text-2xl font-bold text-rose-700">
                {formatCurrency(financials.totalDebtAllTime)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {openInvoicesTotal} hóa đơn chưa thu xong •{' '}
            <span className="font-medium text-rose-600">
              {financials.overdueAllTimeCount} quá hạn
            </span>
          </p>
        </div>
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* 6-Month Revenue Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Doanh thu 6 tháng gần nhất
              </h2>
              <p className="text-xs text-slate-500">
                So sánh tổng tiền hóa đơn phát sinh và số tiền đã thu theo kỳ.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-indigo-200" />
                Phải thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-indigo-600" />
                Đã thu
              </span>
            </div>
          </div>

          {loading ? (
            <div className="flex h-60 items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              Đang tải biểu đồ...
            </div>
          ) : revenueChart.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-sm text-slate-500">
              Chưa có dữ liệu hóa đơn trong 6 tháng gần đây.
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-6 gap-2 sm:gap-4">
              {revenueChart.map((item) => {
                const billedHeight =
                  item.billedAmount > 0
                    ? Math.max(4, Math.round((item.billedAmount / maxChartValue) * 100))
                    : 0;
                const paidHeight =
                  item.paidAmount > 0
                    ? Math.max(4, Math.round((item.paidAmount / maxChartValue) * 100))
                    : 0;

                return (
                  <div
                    key={item.label}
                    className="group flex flex-col items-center gap-2"
                  >
                    <div className="text-[11px] font-medium text-slate-500">
                      {item.billedAmount > 0
                        ? formatCompactVnd(item.billedAmount)
                        : '--'}
                    </div>

                    <div
                      className="flex h-44 w-full items-end justify-center gap-1 rounded-lg bg-slate-50 px-1 pb-0 pt-2 sm:gap-1.5 sm:px-2"
                      title={`Kỳ ${item.label}\nPhải thu: ${formatCurrency(item.billedAmount)}\nĐã thu: ${formatCurrency(item.paidAmount)}`}
                    >
                      <div
                        className="w-1/2 max-w-6 rounded-t-md bg-indigo-200 transition-all group-hover:bg-indigo-300"
                        style={{ height: `${billedHeight}%` }}
                      />
                      <div
                        className="w-1/2 max-w-6 rounded-t-md bg-indigo-600 transition-all group-hover:bg-indigo-700"
                        style={{ height: `${paidHeight}%` }}
                      />
                    </div>

                    <div className="text-center">
                      <p className="text-xs font-medium text-slate-700">
                        {item.label}
                      </p>
                      <p className="hidden text-[10px] text-emerald-700 sm:block">
                        Thu: {formatCompactVnd(item.paidAmount)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Room Status & Period Breakdown */}
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Trạng thái phòng trọ
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tổng cộng {overview.totalRooms} phòng
            </p>

            <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              {overview.totalRooms > 0 && (
                <>
                  <div
                    className="bg-emerald-500 transition-all"
                    style={{ width: `${occupiedPct}%` }}
                    title={`Đang thuê: ${overview.occupiedRooms}`}
                  />
                  <div
                    className="bg-sky-400 transition-all"
                    style={{ width: `${availablePct}%` }}
                    title={`Trống: ${overview.availableRooms}`}
                  />
                  <div
                    className="bg-amber-400 transition-all"
                    style={{ width: `${maintenancePct}%` }}
                    title={`Bảo trì: ${overview.maintenanceRooms}`}
                  />
                </>
              )}
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Đang thuê
                </span>
                <span className="font-semibold text-slate-900">
                  {overview.occupiedRooms}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <DoorOpen className="h-4 w-4 text-sky-500" />
                  Phòng trống
                </span>
                <span className="font-semibold text-slate-900">
                  {overview.availableRooms}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <Wrench className="h-4 w-4 text-amber-500" />
                  Đang bảo trì
                </span>
                <span className="font-semibold text-slate-900">
                  {overview.maintenanceRooms}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Hóa đơn kỳ {String(month).padStart(2, '0')}/{year}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {financials.totalInvoicesCount} hóa đơn đã lập
            </p>

            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Đã thanh toán</span>
                <span className="font-semibold text-emerald-700">
                  {financials.paidInvoicesCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Chưa thanh toán</span>
                <span className="font-semibold text-amber-700">
                  {financials.unpaidInvoicesCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Quá hạn</span>
                <span className="font-semibold text-rose-700">
                  {financials.overdueInvoicesCount}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-slate-600">Còn nợ của kỳ</span>
                <span className="font-bold text-rose-700">
                  {formatCurrency(financials.outstandingAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Operational Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Expiring Contracts */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Hợp đồng sắp hết hạn
              </h2>
            </div>
            <Link
              href="/contracts"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Xem hết
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">Trong 30 ngày tới</p>

          <div className="mt-4 flex-1 space-y-2.5">
            {expiringContracts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                Không có hợp đồng nào sắp hết hạn trong 30 ngày tới.
              </p>
            ) : (
              expiringContracts.map((c) => {
                const daysLeft = getDaysRemaining(c.endDate);
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        Phòng {c.room?.roomNumber} • {c.tenant?.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {c.room?.property?.name} • Hết hạn{' '}
                        {formatDateDisplay(c.endDate)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        daysLeft !== null && daysLeft <= 7
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {daysLeft === null
                        ? '--'
                        : daysLeft === 0
                          ? 'Hôm nay'
                          : `Còn ${daysLeft} ngày`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Invoices */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Hóa đơn gần đây
              </h2>
            </div>
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Xem hết
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">5 hóa đơn mới nhất</p>

          <div className="mt-4 flex-1 space-y-2.5">
            {recentInvoices.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                Chưa có hóa đơn nào được tạo.
              </p>
            ) : (
              recentInvoices.map((inv) => {
                const meta =
                  INVOICE_STATUS_META[inv.status] || INVOICE_STATUS_META.UNPAID;
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {inv.invoiceCode}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        P{inv.roomNumber || '--'} • {inv.tenantName || '--'} •{' '}
                        {String(inv.month).padStart(2, '0')}/{inv.year}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold text-slate-900">
                        {formatCurrency(inv.totalAmount)}
                      </p>
                      <span
                        className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.className}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Payments */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Thanh toán gần đây
              </h2>
            </div>
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Hóa đơn
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">5 giao dịch mới nhất</p>

          <div className="mt-4 flex-1 space-y-2.5">
            {recentPayments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                Chưa có giao dịch thanh toán nào.
              </p>
            ) : (
              recentPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      P{p.roomNumber || '--'} • {p.tenantName || '--'}
                    </p>
                    <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                      <Clock className="h-3 w-3 shrink-0" />
                      {formatDateDisplay(p.paidAt)} •{' '}
                      {PAYMENT_METHOD_LABEL[p.method] || p.method}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs font-bold text-emerald-700">
                    +{formatCurrency(p.amount)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
