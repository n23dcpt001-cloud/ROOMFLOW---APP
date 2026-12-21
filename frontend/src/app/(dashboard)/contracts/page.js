'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  Calendar,
  Check,
  DoorOpen,
  FileText,
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import api from '@/lib/api';

const STATUS_META = {
  ACTIVE: {
    label: 'Đang hiệu lực',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  EXPIRED: {
    label: 'Hết hạn',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  TERMINATED: {
    label: 'Đã thanh lý',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const ROOM_STATUS_LABEL = {
  AVAILABLE: 'Trống',
  OCCUPIED: 'Đang thuê',
  MAINTENANCE: 'Bảo trì',
};

const getTodayInputValue = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getOneYearLaterInputValue = () => {
  const now = new Date();
  const later = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
  const y = later.getFullYear();
  const m = String(later.getMonth() + 1).padStart(2, '0');
  const d = String(later.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDate = (value) => {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const y = date.getUTCFullYear();
  return `${d}/${m}/${y}`;
};

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const createEmptyForm = (defaultRoom = null, defaultTenant = null) => ({
  roomId: defaultRoom ? String(defaultRoom.id) : '',
  tenantId: defaultTenant ? String(defaultTenant.id) : '',
  startDate: getTodayInputValue(),
  endDate: getOneYearLaterInputValue(),
  monthlyRent:
    defaultRoom && defaultRoom.basePrice !== undefined
      ? String(defaultRoom.basePrice)
      : '',
  deposit: '0',
  electricityPrice: '3500',
  waterPrice: '15000',
  status: 'ACTIVE',
  note: '',
});

export default function ContractsPage() {
  const [properties, setProperties] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  // Bộ lọc
  const [propertyFilter, setPropertyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal tạo / sửa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState(null);
  const [formData, setFormData] = useState(() => createEmptyForm());
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal thanh lý / kết thúc
  const [terminatingContract, setTerminatingContract] = useState(null);
  const [terminateStatus, setTerminateStatus] = useState('TERMINATED');
  const [terminateNote, setTerminateNote] = useState('');
  const [terminateError, setTerminateError] = useState('');
  const [terminating, setTerminating] = useState(false);

  // Modal xác nhận xóa
  const [deletingContract, setDeletingContract] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const fetchMetadata = useCallback(async () => {
    try {
      const [propertiesRes, roomsRes, tenantsRes] = await Promise.all([
        api.get('/properties'),
        api.get('/rooms'),
        api.get('/tenants'),
      ]);
      setProperties(propertiesRes.data?.data || []);
      setRooms(roomsRes.data?.data || []);
      setTenants(tenantsRes.data?.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Không thể tải dữ liệu khu trọ, phòng hoặc người thuê'
      );
    } finally {
      setMetaLoaded(true);
    }
  }, []);

  const fetchContracts = useCallback(async () => {
    try {
      const params = {};
      if (propertyFilter) params.propertyId = propertyFilter;
      if (statusFilter) params.status = statusFilter;
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/contracts', { params });
      setContracts(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải danh sách hợp đồng'
      );
    } finally {
      setLoading(false);
    }
  }, [propertyFilter, statusFilter, searchQuery]);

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
    fetchContracts();
  }, [fetchContracts]);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const refreshAll = async () => {
    await Promise.all([fetchContracts(), fetchMetadata()]);
  };

  const availableRooms = rooms.filter((room) => room.status === 'AVAILABLE');

  const openCreateModal = () => {
    const defaultRoom = availableRooms[0] || null;
    const defaultTenant = tenants[0] || null;
    setEditingContract(null);
    setFormData(createEmptyForm(defaultRoom, defaultTenant));
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (contract) => {
    setEditingContract(contract);
    setFormData({
      roomId: String(contract.roomId),
      tenantId: String(contract.tenantId),
      startDate: toDateInputValue(contract.startDate),
      endDate: toDateInputValue(contract.endDate),
      monthlyRent: String(contract.monthlyRent ?? 0),
      deposit: String(contract.deposit ?? 0),
      electricityPrice: String(contract.electricityPrice ?? 3500),
      waterPrice: String(contract.waterPrice ?? 15000),
      status: contract.status || 'ACTIVE',
      note: contract.note || '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingContract(null);
    setFormError('');
  };

  const handleRoomChange = (roomIdValue) => {
    const selected = rooms.find((room) => String(room.id) === roomIdValue);
    setFormData((prev) => ({
      ...prev,
      roomId: roomIdValue,
      monthlyRent:
        !editingContract && selected
          ? String(selected.basePrice ?? '')
          : prev.monthlyRent,
    }));
  };

  const parseNonNegativeField = (rawValue, fallback = null) => {
    if (rawValue === '' || rawValue === null || rawValue === undefined) {
      return fallback;
    }
    const num = Number(rawValue);
    return Number.isInteger(num) && num >= 0 ? num : null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const { startDate, endDate } = formData;
    const monthlyRent = parseNonNegativeField(formData.monthlyRent);
    const deposit = parseNonNegativeField(formData.deposit, 0);
    const electricityPrice = parseNonNegativeField(
      formData.electricityPrice,
      3500
    );
    const waterPrice = parseNonNegativeField(formData.waterPrice, 15000);

    if (!editingContract) {
      const roomId = Number(formData.roomId);
      const tenantId = Number(formData.tenantId);
      if (!Number.isInteger(roomId) || roomId <= 0) {
        setFormError('Vui lòng chọn phòng còn trống.');
        return;
      }
      if (!Number.isInteger(tenantId) || tenantId <= 0) {
        setFormError('Vui lòng chọn người thuê.');
        return;
      }
    }

    if (!startDate || !endDate) {
      setFormError('Vui lòng chọn ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (endDate <= startDate) {
      setFormError('Ngày kết thúc phải sau ngày bắt đầu.');
      return;
    }
    if (monthlyRent === null) {
      setFormError('Giá thuê tháng phải là số nguyên không âm.');
      return;
    }
    if (deposit === null || electricityPrice === null || waterPrice === null) {
      setFormError('Tiền cọc, giá điện và giá nước phải là số nguyên không âm.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingContract) {
        await api.put(`/contracts/${editingContract.id}`, {
          startDate,
          endDate,
          monthlyRent,
          deposit,
          electricityPrice,
          waterPrice,
          status: formData.status,
          note: formData.note.trim(),
        });
        showNotice('success', 'Cập nhật hợp đồng thành công.');
      } else {
        await api.post('/contracts', {
          roomId: Number(formData.roomId),
          tenantId: Number(formData.tenantId),
          startDate,
          endDate,
          monthlyRent,
          deposit,
          electricityPrice,
          waterPrice,
          note: formData.note.trim(),
        });
        showNotice(
          'success',
          'Tạo hợp đồng thành công. Phòng đã chuyển sang trạng thái Đang thuê.'
        );
      }

      setIsModalOpen(false);
      setEditingContract(null);
      await refreshAll();
    } catch (err) {
      setFormError(
        err.response?.data?.message || 'Lưu thông tin hợp đồng thất bại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openTerminateModal = (contract) => {
    setTerminatingContract(contract);
    setTerminateStatus('TERMINATED');
    setTerminateNote(contract.note || '');
    setTerminateError('');
  };

  const closeTerminateModal = () => {
    if (terminating) return;
    setTerminatingContract(null);
    setTerminateError('');
  };

  const handleConfirmTerminate = async (e) => {
    e.preventDefault();
    if (!terminatingContract) return;
    setTerminating(true);
    setTerminateError('');

    try {
      const res = await api.patch(
        `/contracts/${terminatingContract.id}/terminate`,
        {
          status: terminateStatus,
          note: terminateNote.trim(),
        }
      );
      setTerminatingContract(null);
      showNotice(
        'success',
        res.data?.message || 'Đã kết thúc hợp đồng thành công.'
      );
      await refreshAll();
    } catch (err) {
      setTerminateError(
        err.response?.data?.message || 'Không thể kết thúc hợp đồng này.'
      );
    } finally {
      setTerminating(false);
    }
  };

  const openDeleteModal = (contract) => {
    setDeletingContract(contract);
    setDeleteError('');
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingContract(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deletingContract) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await api.delete(`/contracts/${deletingContract.id}`);
      setDeletingContract(null);
      showNotice('success', 'Đã xóa hợp đồng.');
      await refreshAll();
    } catch (err) {
      setDeleteError(
        err.response?.data?.message || 'Không thể xóa hợp đồng này.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(propertyFilter || statusFilter || searchQuery);

  const clearFilters = () => {
    setPropertyFilter('');
    setStatusFilter('');
    setSearchInput('');
    setSearchQuery('');
  };

  const canCreate = metaLoaded && rooms.length > 0 && tenants.length > 0;
  const activeCount = contracts.filter((c) => c.status === 'ACTIVE').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hợp đồng</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý hợp đồng thuê phòng, đơn giá điện nước và thanh lý hợp đồng.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={!canCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Tạo hợp đồng
        </button>
      </div>

      {/* Warning khi thiếu phòng hoặc người thuê */}
      {metaLoaded && (rooms.length === 0 || tenants.length === 0) && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" />
            <span>
              Bạn cần có ít nhất một phòng trọ và một người thuê trước khi lập
              hợp đồng.
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            {rooms.length === 0 && (
              <Link
                href="/rooms"
                className="inline-flex items-center gap-1 font-medium text-amber-900 underline hover:text-amber-700"
              >
                <DoorOpen className="h-4 w-4" />
                <span>Thêm phòng</span>
              </Link>
            )}
            {tenants.length === 0 && (
              <Link
                href="/tenants"
                className="inline-flex items-center gap-1 font-medium text-amber-900 underline hover:text-amber-700"
              >
                <Users className="h-4 w-4" />
                <span>Thêm người thuê</span>
              </Link>
            )}
          </div>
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
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm phòng, khu trọ, người thuê..."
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
            onChange={(e) => setPropertyFilter(e.target.value)}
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hiệu lực</option>
            <option value="EXPIRED">Hết hạn</option>
            <option value="TERMINATED">Đã thanh lý</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 lg:justify-end">
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              Xóa bộ lọc
            </button>
          )}
          <p className="text-sm text-slate-500">
            <span className="font-semibold text-emerald-700">
              {activeCount}
            </span>{' '}
            hiệu lực /{' '}
            <span className="font-semibold text-slate-900">
              {contracts.length}
            </span>{' '}
            hợp đồng
          </p>
        </div>
      </div>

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
            <span>Đang tải danh sách hợp đồng...</span>
          </div>
        </div>
      ) : contracts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <FileText className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {hasFilters
              ? 'Không tìm thấy hợp đồng phù hợp'
              : 'Chưa có hợp đồng nào'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {hasFilters
              ? 'Thử thay đổi khu trọ, trạng thái hoặc xóa bộ lọc để xem toàn bộ danh sách.'
              : 'Tạo hợp đồng đầu tiên để tự động chuyển phòng sang Đang thuê và cài đặt đơn giá điện nước.'}
          </p>
          {!hasFilters && canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Tạo hợp đồng đầu tiên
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
                  <th className="px-4 py-3">Người thuê</th>
                  <th className="px-4 py-3">Thời hạn</th>
                  <th className="px-4 py-3">Giá thuê / Cọc</th>
                  <th className="px-4 py-3">Đơn giá điện / nước</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.map((contract) => {
                  const statusInfo =
                    STATUS_META[contract.status] || STATUS_META.ACTIVE;
                  return (
                    <tr
                      key={contract.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <DoorOpen className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {contract.room?.roomNumber || '--'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {contract.room?.property?.name || '--'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 shrink-0 text-slate-400" />
                          <div>
                            <p className="font-medium text-slate-900">
                              {contract.tenant?.fullName || '--'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {contract.tenant?.phone || '--'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-start gap-1.5 text-xs text-slate-700">
                          <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <div>
                            <p>{formatDate(contract.startDate)}</p>
                            <p className="text-slate-500">
                              đến {formatDate(contract.endDate)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {formatCurrency(contract.monthlyRent)}
                        </p>
                        <p className="text-xs text-slate-500">
                          Cọc: {formatCurrency(contract.deposit)}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p>
                          Điện:{' '}
                          <span className="font-medium">
                            {formatCurrency(contract.electricityPrice)}
                          </span>
                          /kWh
                        </p>
                        <p className="mt-0.5">
                          Nước:{' '}
                          <span className="font-medium">
                            {formatCurrency(contract.waterPrice)}
                          </span>
                          /m³
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusInfo.className}`}
                        >
                          {statusInfo.label}
                        </span>
                        {contract._count?.invoices > 0 && (
                          <p className="mt-1 text-xs text-slate-400">
                            {contract._count.invoices} hóa đơn
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {contract.status === 'ACTIVE' && (
                            <>
                              <Link
                                href={`/utilities?roomId=${contract.roomId}`}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600"
                                title="Ghi chỉ số điện nước"
                              >
                                <Zap className="h-4 w-4" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => openTerminateModal(contract)}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-700"
                                title="Thanh lý / kết thúc hợp đồng"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(contract)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            title="Chỉnh sửa"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(contract)}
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
                {editingContract ? 'Chỉnh sửa hợp đồng' : 'Tạo hợp đồng mới'}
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

              {!editingContract && availableRooms.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                  <Info className="h-4 w-4 shrink-0" />
                  <span>
                    Hiện không còn phòng trống nào. Hãy thanh lý hợp đồng cũ
                    hoặc thêm phòng mới trước khi tạo hợp đồng.
                  </span>
                </div>
              )}

              {editingContract ? (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500">Phòng</p>
                    <p className="font-semibold text-slate-900">
                      {editingContract.room?.roomNumber} ·{' '}
                      {editingContract.room?.property?.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Người thuê</p>
                    <p className="font-semibold text-slate-900">
                      {editingContract.tenant?.fullName} (
                      {editingContract.tenant?.phone})
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Phòng thuê <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.roomId}
                      onChange={(e) => handleRoomChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    >
                      <option value="">-- Chọn phòng trống --</option>
                      {rooms.map((room) => {
                        const unavailable = room.status !== 'AVAILABLE';
                        return (
                          <option
                            key={room.id}
                            value={String(room.id)}
                            disabled={unavailable}
                          >
                            {room.roomNumber} · {room.property?.name} (
                            {ROOM_STATUS_LABEL[room.status] || room.status})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Người thuê <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.tenantId}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          tenantId: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      required
                    >
                      <option value="">-- Chọn người thuê --</option>
                      {tenants.map((tenant) => (
                        <option key={tenant.id} value={String(tenant.id)}>
                          {tenant.fullName} ({tenant.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ngày bắt đầu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ngày kết thúc <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Giá thuê tháng (đ) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.monthlyRent}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        monthlyRent: e.target.value,
                      }))
                    }
                    placeholder="VD: 3500000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tiền đặt cọc (đ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.deposit}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        deposit: e.target.value,
                      }))
                    }
                    placeholder="VD: 3500000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Đơn giá điện (đ/kWh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={formData.electricityPrice}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        electricityPrice: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Đơn giá nước (đ/m³)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={formData.waterPrice}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        waterPrice: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              {editingContract && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Trạng thái hợp đồng
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="ACTIVE">Đang hiệu lực</option>
                    <option value="EXPIRED">Hết hạn</option>
                    <option value="TERMINATED">Đã thanh lý</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Ghi chú điều khoản
                </label>
                <textarea
                  rows={2}
                  value={formData.note}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, note: e.target.value }))
                  }
                  placeholder="VD: Đóng tiền từ mùng 1 đến mùng 5 hàng tháng, miễn phí gửi 1 xe..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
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
                  disabled={
                    submitting ||
                    (!editingContract && availableRooms.length === 0)
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingContract ? 'Lưu thay đổi' : 'Tạo hợp đồng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Terminate Confirm Modal */}
      {terminatingContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={closeTerminateModal}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Kết thúc / Thanh lý hợp đồng
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Hợp đồng phòng{' '}
              <span className="font-semibold text-slate-900">
                {terminatingContract.room?.roomNumber}
              </span>{' '}
              ({terminatingContract.tenant?.fullName}) sẽ kết thúc và phòng sẽ
              tự động chuyển về trạng thái{' '}
              <span className="font-semibold text-emerald-700">Trống</span>.
            </p>

            <form onSubmit={handleConfirmTerminate} className="mt-4 space-y-4">
              {terminateError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <Info className="h-4 w-4 shrink-0" />
                  <span>{terminateError}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Lý do kết thúc
                </label>
                <select
                  value={terminateStatus}
                  onChange={(e) => setTerminateStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="TERMINATED">Thanh lý hợp đồng</option>
                  <option value="EXPIRED">Đánh dấu hết hạn</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Ghi chú bàn giao
                </label>
                <textarea
                  rows={2}
                  value={terminateNote}
                  onChange={(e) => setTerminateNote(e.target.value)}
                  placeholder="VD: Đã hoàn trả tiền cọc, phòng nguyên trạng..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeTerminateModal}
                  disabled={terminating}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={terminating}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {terminating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Xác nhận kết thúc
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={closeDeleteModal}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Xác nhận xóa hợp đồng
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Bạn có chắc chắn muốn xóa hợp đồng phòng{' '}
              <span className="font-semibold text-slate-900">
                {deletingContract.room?.roomNumber}
              </span>{' '}
              của{' '}
              <span className="font-semibold text-slate-900">
                {deletingContract.tenant?.fullName}
              </span>
              ?
            </p>

            {deletingContract._count?.invoices > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                <Info className="h-4 w-4 shrink-0" />
                <span>
                  Hợp đồng này đã có {deletingContract._count.invoices} hóa đơn
                  nên hệ thống sẽ chặn xóa. Hãy chọn thanh lý thay vì xóa.
                </span>
              </div>
            )}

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
                Xóa hợp đồng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
