'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  Check,
  DoorOpen,
  Droplets,
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import api from '@/lib/api';

const DEFAULT_ELECTRIC_PRICE = 3500;
const DEFAULT_WATER_PRICE = 15000;

const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1);

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const formatNumber = (value) => Number(value || 0).toLocaleString('vi-VN');

const parseNonNegativeInt = (rawValue) => {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }
  const num = Number(rawValue);
  return Number.isInteger(num) && num >= 0 ? num : null;
};

const getCurrentMonthYear = () => {
  const now = new Date();
  return {
    month: String(now.getMonth() + 1),
    year: String(now.getFullYear()),
  };
};

const createEmptyForm = (defaultRoomId = '', month = '', year = '') => {
  const current = getCurrentMonthYear();
  return {
    roomId: defaultRoomId,
    month: month || current.month,
    year: year || current.year,
    electricOld: '0',
    electricNew: '',
    waterOld: '0',
    waterNew: '',
  };
};

function UtilitiesContent() {
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get('roomId') || '';

  const [properties, setProperties] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  // Bộ lọc
  const [propertyFilter, setPropertyFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState(initialRoomId);
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal tạo / sửa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReading, setEditingReading] = useState(null);
  const [formData, setFormData] = useState(() => createEmptyForm());
  const [latestInfo, setLatestInfo] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal xác nhận xóa
  const [deletingReading, setDeletingReading] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const set = new Set();
    for (let y = currentYear + 1; y >= currentYear - 4; y -= 1) {
      set.add(y);
    }
    readings.forEach((item) => {
      if (item.year) set.add(item.year);
    });
    if (yearFilter) {
      const parsed = Number(yearFilter);
      if (Number.isInteger(parsed)) set.add(parsed);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [readings, yearFilter]);

  useEffect(() => {
    const nextRoomId = searchParams.get('roomId') || '';
    if (nextRoomId) {
      setRoomFilter(nextRoomId);
    }
  }, [searchParams]);

  const fetchMetadata = useCallback(async () => {
    try {
      const [propertiesRes, roomsRes] = await Promise.all([
        api.get('/properties'),
        api.get('/rooms'),
      ]);
      setProperties(propertiesRes.data?.data || []);
      setRooms(roomsRes.data?.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Không thể tải danh sách khu trọ và phòng'
      );
    } finally {
      setMetaLoaded(true);
    }
  }, []);

  const fetchReadings = useCallback(async () => {
    try {
      const params = {};
      if (propertyFilter) params.propertyId = propertyFilter;
      if (roomFilter) params.roomId = roomFilter;
      if (monthFilter) params.month = monthFilter;
      if (yearFilter) params.year = yearFilter;
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/utilities', { params });
      setReadings(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải danh sách chỉ số điện nước'
      );
    } finally {
      setLoading(false);
    }
  }, [propertyFilter, roomFilter, monthFilter, yearFilter, searchQuery]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    fetchReadings();
  }, [fetchReadings]);

  // Tự động gợi ý chỉ số cũ từ kỳ gần nhất khi thêm mới
  useEffect(() => {
    if (!isModalOpen || editingReading || !formData.roomId) {
      return undefined;
    }

    let cancelled = false;

    const loadLatest = async () => {
      setLoadingLatest(true);
      try {
        const params = {};
        const parsedMonth = parseNonNegativeInt(formData.month);
        const parsedYear = parseNonNegativeInt(formData.year);
        if (
          parsedMonth !== null &&
          parsedMonth >= 1 &&
          parsedMonth <= 12 &&
          parsedYear !== null &&
          parsedYear >= 2000 &&
          parsedYear <= 2100
        ) {
          params.month = parsedMonth;
          params.year = parsedYear;
        }

        const res = await api.get(
          `/utilities/room/${formData.roomId}/latest`,
          { params }
        );
        if (cancelled) return;

        const data = res.data?.data || null;
        setLatestInfo(data);
        setFormData((prev) => ({
          ...prev,
          electricOld: String(data?.suggestedElectricOld ?? 0),
          waterOld: String(data?.suggestedWaterOld ?? 0),
        }));
      } catch {
        if (!cancelled) {
          setLatestInfo(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingLatest(false);
        }
      }
    };

    loadLatest();

    return () => {
      cancelled = true;
    };
  }, [isModalOpen, editingReading, formData.roomId, formData.month, formData.year]);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const roomsForFilter = useMemo(() => {
    if (!propertyFilter) return rooms;
    return rooms.filter((r) => String(r.propertyId) === propertyFilter);
  }, [rooms, propertyFilter]);

  const handlePropertyFilterChange = (nextPropertyId) => {
    setPropertyFilter(nextPropertyId);
    if (nextPropertyId && roomFilter) {
      const stillInProperty = rooms.some(
        (r) =>
          String(r.id) === roomFilter &&
          String(r.propertyId) === nextPropertyId
      );
      if (!stillInProperty) {
        setRoomFilter('');
      }
    }
  };

  const openCreateModal = () => {
    const defaultRoomId =
      roomFilter ||
      (roomsForFilter[0] ? String(roomsForFilter[0].id) : '') ||
      (rooms[0] ? String(rooms[0].id) : '');

    setEditingReading(null);
    setLatestInfo(null);
    setFormData(createEmptyForm(defaultRoomId, monthFilter, yearFilter));
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (reading) => {
    setEditingReading(reading);
    setLatestInfo(null);
    setFormData({
      roomId: String(reading.roomId),
      month: String(reading.month),
      year: String(reading.year),
      electricOld: String(reading.electricOld),
      electricNew: String(reading.electricNew),
      waterOld: String(reading.waterOld),
      waterNew: String(reading.waterNew),
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingReading(null);
    setLatestInfo(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const month = parseNonNegativeInt(formData.month);
    const year = parseNonNegativeInt(formData.year);
    const electricOld = parseNonNegativeInt(formData.electricOld);
    const electricNew = parseNonNegativeInt(formData.electricNew);
    const waterOld = parseNonNegativeInt(formData.waterOld);
    const waterNew = parseNonNegativeInt(formData.waterNew);

    if (!editingReading) {
      const roomId = parseNonNegativeInt(formData.roomId);
      if (!roomId || roomId <= 0) {
        setFormError('Vui lòng chọn phòng cần ghi chỉ số.');
        return;
      }
    }

    if (month === null || month < 1 || month > 12) {
      setFormError('Tháng phải nằm trong khoảng từ 1 đến 12.');
      return;
    }

    if (year === null || year < 2000 || year > 2100) {
      setFormError('Năm không hợp lệ (2000 - 2100).');
      return;
    }

    if (
      electricOld === null ||
      electricNew === null ||
      waterOld === null ||
      waterNew === null
    ) {
      setFormError('Các chỉ số điện và nước phải là số nguyên không âm.');
      return;
    }

    if (electricNew < electricOld) {
      setFormError('Chỉ số điện mới phải lớn hơn hoặc bằng chỉ số điện cũ.');
      return;
    }

    if (waterNew < waterOld) {
      setFormError('Chỉ số nước mới phải lớn hơn hoặc bằng chỉ số nước cũ.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingReading) {
        await api.put(`/utilities/${editingReading.id}`, {
          month,
          year,
          electricOld,
          electricNew,
          waterOld,
          waterNew,
        });
        showNotice('success', 'Cập nhật chỉ số điện nước thành công.');
      } else {
        await api.post('/utilities', {
          roomId: Number(formData.roomId),
          month,
          year,
          electricOld,
          electricNew,
          waterOld,
          waterNew,
        });
        showNotice('success', 'Ghi chỉ số điện nước thành công.');
      }

      setIsModalOpen(false);
      setEditingReading(null);
      setLatestInfo(null);
      await fetchReadings();
    } catch (err) {
      setFormError(
        err.response?.data?.message || 'Lưu chỉ số điện nước thất bại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openDeleteModal = (reading) => {
    setDeletingReading(reading);
    setDeleteError('');
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingReading(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deletingReading) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await api.delete(`/utilities/${deletingReading.id}`);
      setDeletingReading(null);
      showNotice('success', 'Đã xóa bản ghi chỉ số điện nước.');
      await fetchReadings();
    } catch (err) {
      setDeleteError(
        err.response?.data?.message || 'Không thể xóa bản ghi này.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(
    propertyFilter || roomFilter || monthFilter || yearFilter || searchQuery
  );

  const clearFilters = () => {
    setPropertyFilter('');
    setRoomFilter('');
    setMonthFilter('');
    setYearFilter('');
    setSearchInput('');
    setSearchQuery('');
  };

  // Thống kê nhanh theo danh sách đang hiển thị
  const totals = useMemo(() => {
    return readings.reduce(
      (acc, item) => {
        acc.electricUsed += Number(item.electricUsed || 0);
        acc.waterUsed += Number(item.waterUsed || 0);
        acc.totalCost +=
          Number(item.electricCost || 0) + Number(item.waterCost || 0);
        return acc;
      },
      { electricUsed: 0, waterUsed: 0, totalCost: 0 }
    );
  }, [readings]);

  // Tính tạm tiền điện nước trong modal
  const preview = useMemo(() => {
    const activeContract = editingReading
      ? editingReading.room?.activeContract
      : latestInfo?.activeContract;

    const electricPrice = editingReading
      ? editingReading.electricPrice
      : activeContract?.electricityPrice ?? DEFAULT_ELECTRIC_PRICE;

    const waterPrice = editingReading
      ? editingReading.waterPrice
      : activeContract?.waterPrice ?? DEFAULT_WATER_PRICE;

    const eOld = parseNonNegativeInt(formData.electricOld);
    const eNew = parseNonNegativeInt(formData.electricNew);
    const wOld = parseNonNegativeInt(formData.waterOld);
    const wNew = parseNonNegativeInt(formData.waterNew);

    const electricUsed =
      eOld !== null && eNew !== null && eNew >= eOld ? eNew - eOld : null;
    const waterUsed =
      wOld !== null && wNew !== null && wNew >= wOld ? wNew - wOld : null;

    const electricCost =
      electricUsed !== null ? electricUsed * electricPrice : null;
    const waterCost = waterUsed !== null ? waterUsed * waterPrice : null;

    return {
      isDefaultPrice: !activeContract,
      tenantName: activeContract?.tenant?.fullName || null,
      electricPrice,
      waterPrice,
      electricUsed,
      waterUsed,
      electricCost,
      waterCost,
      totalCost:
        electricCost !== null && waterCost !== null
          ? electricCost + waterCost
          : null,
    };
  }, [editingReading, latestInfo, formData]);

  const canCreate = metaLoaded && rooms.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Điện nước</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ghi nhận chỉ số điện, nước hàng tháng và tự động tính tiền tạm tính
            theo hợp đồng.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={!canCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Ghi chỉ số
        </button>
      </div>

      {/* Warning khi chưa có phòng */}
      {metaLoaded && rooms.length === 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" />
            <span>
              Bạn cần tạo khu trọ và ít nhất một phòng trước khi ghi chỉ số điện
              nước.
            </span>
          </div>
          <Link
            href="/rooms"
            className="inline-flex shrink-0 items-center gap-1.5 font-medium text-amber-900 underline hover:text-amber-700"
          >
            <Building2 className="h-4 w-4" />
            <span>Đi tới trang Phòng trọ</span>
          </Link>
        </div>
      )}

      {/* Notice */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <Info className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-1 hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm phòng, khu trọ..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                aria-label="Xóa tìm kiếm"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={propertyFilter}
            onChange={(e) => handlePropertyFilterChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Tất cả khu trọ</option>
            {properties.map((property) => (
              <option key={property.id} value={String(property.id)}>
                {property.name}
              </option>
            ))}
          </select>

          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Tất cả phòng</option>
            {roomsForFilter.map((room) => (
              <option key={room.id} value={String(room.id)}>
                {room.roomNumber} · {room.property?.name}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Tất cả tháng</option>
            {MONTHS.map((m) => (
              <option key={m} value={String(m)}>
                Tháng {m}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Tất cả năm</option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                Năm {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Tổng cộng:{' '}
            <span className="font-semibold text-slate-900">
              {readings.length}
            </span>{' '}
            bản ghi
          </p>
        </div>
      </div>

      {/* Summary cards */}
      {!loading && readings.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Tổng điện tiêu thụ</p>
              <p className="text-lg font-bold text-slate-900">
                {formatNumber(totals.electricUsed)} kWh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Tổng nước tiêu thụ</p>
              <p className="text-lg font-bold text-slate-900">
                {formatNumber(totals.waterUsed)} m³
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Tổng tạm tính</p>
              <p className="text-lg font-bold text-indigo-700">
                {formatCurrency(totals.totalCost)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <Info className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table / Empty */}
      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Đang tải danh sách chỉ số điện nước...</span>
          </div>
        </div>
      ) : readings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Zap className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {hasFilters
              ? 'Không tìm thấy bản ghi phù hợp'
              : 'Chưa có chỉ số điện nước nào'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {hasFilters
              ? 'Thử thay đổi phòng, tháng/năm hoặc xóa bộ lọc để xem toàn bộ danh sách.'
              : 'Ghi chỉ số tháng đầu tiên để hệ thống tự gợi ý số cũ cho các kỳ tiếp theo và sẵn sàng lập hóa đơn.'}
          </p>
          {!hasFilters && canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Ghi chỉ số đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Phòng / Khu trọ</th>
                  <th className="px-4 py-3">Kỳ chốt</th>
                  <th className="px-4 py-3">Điện (kWh)</th>
                  <th className="px-4 py-3">Nước (m³)</th>
                  <th className="px-4 py-3">Tiền tạm tính</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {readings.map((reading) => {
                  const totalCost =
                    Number(reading.electricCost || 0) +
                    Number(reading.waterCost || 0);
                  return (
                    <tr
                      key={reading.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <DoorOpen className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {reading.room?.roomNumber || '--'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {reading.room?.property?.name || '--'}
                              {reading.room?.activeContract?.tenant?.fullName
                                ? ` · ${reading.room.activeContract.tenant.fullName}`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Tháng {String(reading.month).padStart(2, '0')}/
                          {reading.year}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          <span>
                            {formatNumber(reading.electricOld)} →{' '}
                            <strong className="text-slate-900">
                              {formatNumber(reading.electricNew)}
                            </strong>
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-amber-700">
                          Dùng: {formatNumber(reading.electricUsed)} kWh (
                          {formatCurrency(reading.electricCost)})
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                          <span>
                            {formatNumber(reading.waterOld)} →{' '}
                            <strong className="text-slate-900">
                              {formatNumber(reading.waterNew)}
                            </strong>
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-sky-700">
                          Dùng: {formatNumber(reading.waterUsed)} m³ (
                          {formatCurrency(reading.waterCost)})
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {formatCurrency(totalCost)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatNumber(reading.electricPrice)}đ/kWh ·{' '}
                          {formatNumber(reading.waterPrice)}đ/m³
                          {reading.isDefaultPrice ? ' (mặc định)' : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(reading)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            title="Chỉnh sửa"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(reading)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            title="Xóa"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={closeModal}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingReading
                  ? 'Chỉnh sửa chỉ số điện nước'
                  : 'Ghi chỉ số điện nước mới'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <Info className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {editingReading ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
                  <p className="text-xs text-slate-500">Phòng</p>
                  <p className="font-semibold text-slate-900">
                    {editingReading.room?.roomNumber} ·{' '}
                    {editingReading.room?.property?.name}
                  </p>
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Phòng <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.roomId}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        roomId: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  >
                    <option value="">-- Chọn phòng --</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={String(room.id)}>
                        {room.roomNumber} · {room.property?.name}
                        {room.activeContract?.tenant?.fullName
                          ? ` (${room.activeContract.tenant.fullName})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tháng <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.month}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        month: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={String(m)}>
                        Tháng {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Năm <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    step="1"
                    value={formData.year}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        year: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>
              </div>

              {!editingReading && formData.roomId && (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {loadingLatest ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      <span>Đang lấy chỉ số kỳ trước...</span>
                    </>
                  ) : latestInfo?.latestReading ? (
                    <>
                      <Info className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span>
                        Đã tự điền số cũ từ kỳ trước (Tháng{' '}
                        {String(latestInfo.latestReading.month).padStart(
                          2,
                          '0'
                        )}
                        /{latestInfo.latestReading.year}).
                      </span>
                    </>
                  ) : (
                    <>
                      <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        Phòng chưa có chỉ số kỳ trước, mặc định số cũ là 0 (bạn
                        có thể tự sửa).
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* Chỉ số điện */}
              <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3.5">
                <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-amber-800">
                  <Zap className="h-4 w-4" />
                  Chỉ số điện (kWh)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Số điện cũ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.electricOld}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          electricOld: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Số điện mới <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.electricNew}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          electricNew: e.target.value,
                        }))
                      }
                      placeholder="Nhập chỉ số mới"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Chỉ số nước */}
              <div className="rounded-lg border border-sky-200/80 bg-sky-50/40 p-3.5">
                <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-sky-800">
                  <Droplets className="h-4 w-4" />
                  Chỉ số nước (m³)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Số nước cũ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.waterOld}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          waterOld: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Số nước mới <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.waterNew}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          waterNew: e.target.value,
                        }))
                      }
                      placeholder="Nhập chỉ số mới"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Tạm tính tiền điện nước */}
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <span>
                    Đơn giá áp dụng:{' '}
                    <strong className="text-slate-900">
                      {formatNumber(preview.electricPrice)}đ/kWh
                    </strong>{' '}
                    ·{' '}
                    <strong className="text-slate-900">
                      {formatNumber(preview.waterPrice)}đ/m³
                    </strong>
                    {preview.isDefaultPrice
                      ? ' (giá mặc định - phòng chưa có hợp đồng)'
                      : preview.tenantName
                        ? ` (${preview.tenantName})`
                        : ''}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 border-t border-indigo-200/70 pt-2 text-center">
                  <div>
                    <p className="text-slate-500">Điện dùng</p>
                    <p className="mt-0.5 font-semibold text-amber-700">
                      {preview.electricUsed !== null
                        ? `${formatNumber(preview.electricUsed)} kWh`
                        : '--'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {preview.electricCost !== null
                        ? formatCurrency(preview.electricCost)
                        : '--'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Nước dùng</p>
                    <p className="mt-0.5 font-semibold text-sky-700">
                      {preview.waterUsed !== null
                        ? `${formatNumber(preview.waterUsed)} m³`
                        : '--'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {preview.waterCost !== null
                        ? formatCurrency(preview.waterCost)
                        : '--'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Tổng tạm tính</p>
                    <p className="mt-0.5 text-sm font-bold text-indigo-700">
                      {preview.totalCost !== null
                        ? formatCurrency(preview.totalCost)
                        : '--'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingReading ? 'Lưu thay đổi' : 'Lưu chỉ số'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingReading && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={closeDeleteModal}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Xác nhận xóa bản ghi điện nước
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Bạn có chắc chắn muốn xóa chỉ số tháng{' '}
              <span className="font-semibold text-slate-900">
                {String(deletingReading.month).padStart(2, '0')}/
                {deletingReading.year}
              </span>{' '}
              của phòng{' '}
              <span className="font-semibold text-slate-900">
                {deletingReading.room?.roomNumber}
              </span>
              ?
            </p>

            {deleteError && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                <Info className="h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deleting}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Xóa bản ghi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UtilitiesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Đang tải trang điện nước...</span>
          </div>
        </div>
      }
    >
      <UtilitiesContent />
    </Suspense>
  );
}
