'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  Check,
  DoorOpen,
  Info,
  Layers,
  Loader2,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import api from '@/lib/api';

const STATUS_META = {
  AVAILABLE: {
    label: 'Trống',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  OCCUPIED: {
    label: 'Đang thuê',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  MAINTENANCE: {
    label: 'Bảo trì',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
};

const EMPTY_FORM = {
  propertyId: '',
  roomNumber: '',
  floor: '1',
  area: '',
  basePrice: '',
  status: 'AVAILABLE',
  description: '',
};

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

function RoomsContent() {
  const searchParams = useSearchParams();
  const initialPropertyId = searchParams.get('propertyId') || '';

  const [properties, setProperties] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  // Bộ lọc
  const [propertyFilter, setPropertyFilter] = useState(initialPropertyId);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal tạo / sửa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal xác nhận xóa
  const [deletingRoom, setDeletingRoom] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setPropertyFilter(searchParams.get('propertyId') || '');
  }, [searchParams]);

  const fetchProperties = useCallback(async () => {
    try {
      const res = await api.get('/properties');
      setProperties(res.data?.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải danh sách khu trọ'
      );
    }
  }, []);

  const fetchRooms = useCallback(async () => {
    try {
      const params = {};
      if (propertyFilter) params.propertyId = propertyFilter;
      if (statusFilter) params.status = statusFilter;
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/rooms', { params });
      setRooms(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải danh sách phòng trọ'
      );
    } finally {
      setLoading(false);
    }
  }, [propertyFilter, statusFilter, searchQuery]);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const openCreateModal = () => {
    const defaultPropertyId =
      propertyFilter || (properties[0] ? String(properties[0].id) : '');
    setEditingRoom(null);
    setFormData({
      ...EMPTY_FORM,
      propertyId: defaultPropertyId,
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (room) => {
    setEditingRoom(room);
    setFormData({
      propertyId: String(room.propertyId),
      roomNumber: room.roomNumber || '',
      floor: room.floor !== undefined && room.floor !== null ? String(room.floor) : '1',
      area: room.area !== undefined && room.area !== null ? String(room.area) : '',
      basePrice:
        room.basePrice !== undefined && room.basePrice !== null
          ? String(room.basePrice)
          : '',
      status: room.status || 'AVAILABLE',
      description: room.description || '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingRoom(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const propertyId = Number(formData.propertyId);
    const roomNumber = formData.roomNumber.trim();
    const floor = formData.floor === '' ? 1 : Number(formData.floor);
    const basePrice = Number(formData.basePrice);
    const area = formData.area === '' ? null : Number(formData.area);

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
      setFormError('Vui lòng chọn khu trọ.');
      return;
    }
    if (!roomNumber) {
      setFormError('Vui lòng nhập số phòng.');
      return;
    }
    if (!Number.isInteger(floor) || floor < 0) {
      setFormError('Tầng phải là số nguyên không âm.');
      return;
    }
    if (formData.basePrice === '' || !Number.isInteger(basePrice) || basePrice < 0) {
      setFormError('Giá thuê cơ bản phải là số nguyên không âm.');
      return;
    }
    if (area !== null && (!Number.isFinite(area) || area <= 0)) {
      setFormError('Diện tích phải là số lớn hơn 0.');
      return;
    }

    const payload = {
      propertyId,
      roomNumber,
      floor,
      area,
      basePrice,
      status: formData.status,
      description: formData.description.trim(),
    };

    setSubmitting(true);
    try {
      if (editingRoom) {
        await api.put(`/rooms/${editingRoom.id}`, payload);
        showNotice('success', 'Cập nhật phòng thành công.');
      } else {
        await api.post('/rooms', payload);
        showNotice('success', 'Thêm phòng thành công.');
      }

      setIsModalOpen(false);
      setEditingRoom(null);
      setFormData(EMPTY_FORM);
      await fetchRooms();
    } catch (err) {
      setFormError(
        err.response?.data?.message || 'Lưu thông tin phòng thất bại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openDeleteModal = (room) => {
    setDeletingRoom(room);
    setDeleteError('');
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingRoom(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deletingRoom) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await api.delete(`/rooms/${deletingRoom.id}`);
      setDeletingRoom(null);
      showNotice('success', 'Đã xóa phòng.');
      await fetchRooms();
    } catch (err) {
      setDeleteError(
        err.response?.data?.message || 'Không thể xóa phòng này.'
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Phòng trọ</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý danh sách phòng, giá cơ bản và trạng thái theo từng khu trọ.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={properties.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Thêm phòng
        </button>
      </div>

      {/* Warning khi chưa có khu trọ */}
      {!loading && properties.length === 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" />
            <span>
              Bạn cần tạo ít nhất một khu trọ trước khi thêm phòng mới.
            </span>
          </div>
          <Link
            href="/properties"
            className="inline-flex shrink-0 items-center gap-1.5 font-medium text-amber-900 underline hover:text-amber-700"
          >
            <Building2 className="h-4 w-4" />
            <span>Đi tới trang Khu trọ</span>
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
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm số phòng hoặc tên khu..."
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
            <option value="AVAILABLE">Trống</option>
            <option value="OCCUPIED">Đang thuê</option>
            <option value="MAINTENANCE">Bảo trì</option>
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
            Tổng cộng:{' '}
            <span className="font-semibold text-slate-900">{rooms.length}</span>{' '}
            phòng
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
            <span>Đang tải danh sách phòng...</span>
          </div>
        </div>
      ) : rooms.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <DoorOpen className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {hasFilters ? 'Không tìm thấy phòng phù hợp' : 'Chưa có phòng nào'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {hasFilters
              ? 'Thử đổi khu trọ, trạng thái hoặc xóa bộ lọc để xem toàn bộ danh sách.'
              : 'Thêm phòng đầu tiên vào khu trọ để sẵn sàng lập hợp đồng và ghi điện nước.'}
          </p>
          {!hasFilters && properties.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Thêm phòng đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Phòng</th>
                  <th className="px-4 py-3">Khu trọ</th>
                  <th className="px-4 py-3">Tầng / Diện tích</th>
                  <th className="px-4 py-3">Giá cơ bản</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Người thuê hiện tại</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.map((room) => {
                  const statusInfo =
                    STATUS_META[room.status] || STATUS_META.AVAILABLE;
                  return (
                    <tr
                      key={room.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <DoorOpen className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {room.roomNumber}
                            </p>
                            {room.description && (
                              <p className="max-w-[180px] truncate text-xs text-slate-500">
                                {room.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {room.property?.name || '--'}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5 text-slate-400" />
                            Tầng {room.floor}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                            {room.area ? `${room.area} m²` : 'Chưa cập nhật'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-medium text-slate-900">
                        {formatCurrency(room.basePrice)}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusInfo.className}`}
                        >
                          {statusInfo.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        {room.activeContract?.tenant ? (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 shrink-0 text-slate-400" />
                            <div>
                              <p className="font-medium text-slate-900">
                                {room.activeContract.tenant.fullName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {room.activeContract.tenant.phone}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Chưa có hợp đồng
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(room)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            title="Chỉnh sửa"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(room)}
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
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingRoom ? 'Chỉnh sửa phòng trọ' : 'Thêm phòng trọ mới'}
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

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Khu trọ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.propertyId}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      propertyId: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  required
                >
                  <option value="">-- Chọn khu trọ --</option>
                  {properties.map((property) => (
                    <option key={property.id} value={String(property.id)}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Số phòng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.roomNumber}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        roomNumber: e.target.value,
                      }))
                    }
                    placeholder="VD: P101"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Trạng thái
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
                    <option value="AVAILABLE">Trống</option>
                    <option value="OCCUPIED">Đang thuê</option>
                    <option value="MAINTENANCE">Bảo trì</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tầng
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={formData.floor}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        floor: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Diện tích (m²)
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={formData.area}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, area: e.target.value }))
                    }
                    placeholder="VD: 25"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Giá thuê (đ) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.basePrice}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        basePrice: e.target.value,
                      }))
                    }
                    placeholder="VD: 3500000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Mô tả / tiện nghi
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="VD: Có gác lửng, máy lạnh, ban công hướng mát..."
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
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingRoom ? 'Lưu thay đổi' : 'Tạo phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={closeDeleteModal}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Xác nhận xóa phòng
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Bạn có chắc chắn muốn xóa phòng{' '}
              <span className="font-semibold text-slate-900">
                {deletingRoom.roomNumber}
              </span>{' '}
              thuộc khu{' '}
              <span className="font-semibold text-slate-900">
                {deletingRoom.property?.name}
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
                Xóa phòng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RoomsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Đang tải trang phòng trọ...</span>
          </div>
        </div>
      }
    >
      <RoomsContent />
    </Suspense>
  );
}
