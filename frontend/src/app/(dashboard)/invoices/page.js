'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Droplets,
  ExternalLink,
  Eye,
  Info,
  Layers,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import api from '@/lib/api';
import { sendInvoiceReminderAction } from './actions';

const STATUS_META = {
  UNPAID: {
    label: 'Chưa thanh toán',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
  },
  PAID: {
    label: 'Đã thanh toán',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  OVERDUE: {
    label: 'Quá hạn',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: AlertCircle,
  },
};

const PAYMENT_METHOD_META = {
  BANK_TRANSFER: 'Chuyển khoản',
  CASH: 'Tiền mặt',
};

const EMPTY_SUMMARY = {
  count: 0,
  totalAmount: 0,
  paidAmount: 0,
  remainingAmount: 0,
  paidCount: 0,
  unpaidCount: 0,
  overdueCount: 0,
};

const formatCurrency = (value) =>
  `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const formatDateInput = (value) => {
  if (!value) return '';
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const formatDateDisplay = (value) => {
  if (!value) return '--';
  const ymd = formatDateInput(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
  }
  return '--';
};

const getTodayInput = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getDefaultDueDateInput = (month, year) =>
  `${year}-${String(month).padStart(2, '0')}-10`;

const getErrorMessage = (err) =>
  err?.response?.data?.message ||
  err?.message ||
  'Đã xảy ra lỗi, vui lòng thử lại';

const unwrapList = (res) => {
  const payload = res?.data?.data ?? res?.data;
  return Array.isArray(payload) ? payload : [];
};

const buildYearOptions = () => {
  const currentYear = new Date().getFullYear();
  return [
    currentYear - 2,
    currentYear - 1,
    currentYear,
    currentYear + 1,
    currentYear + 2,
  ];
};

export default function InvoicesPage() {
  const now = useMemo(() => new Date(), []);
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const yearOptions = useMemo(() => buildYearOptions(), []);

  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [properties, setProperties] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [form, setForm] = useState({
    contractId: '',
    month: String(currentMonth),
    year: String(currentYear),
    invoiceCode: '',
    dueDate: getDefaultDueDateInput(currentMonth, currentYear),
    roomCharge: '0',
    electricCharge: '0',
    waterCharge: '0',
    extraFee: '0',
    items: [],
  });

  // Batch generate modal
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchError, setBatchError] = useState('');
  const [batchResult, setBatchResult] = useState(null);
  const [batchForm, setBatchForm] = useState({
    month: String(currentMonth),
    year: String(currentYear),
    dueDate: getDefaultDueDateInput(currentMonth, currentYear),
    propertyId: '',
  });

  // Detail & Payment modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailInvoice, setDetailInvoice] = useState(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    method: 'BANK_TRANSFER',
    paidAt: getTodayInput(),
    note: '',
  });

  // PDF & Email reminder states
  const [pdfLoading, setPdfLoading] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderSubmitting, setReminderSubmitting] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const [reminderSuccess, setReminderSuccess] = useState(null);
  const [reminderForm, setReminderForm] = useState({
    email: '',
    message: '',
  });

  // Delete invoice modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const showBanner = useCallback((type, message) => {
    setBanner({ type, message });
  }, []);

  const fetchMeta = useCallback(async () => {
    try {
      const [propRes, contractRes] = await Promise.all([
        api.get('/properties'),
        api.get('/contracts'),
      ]);
      setProperties(unwrapList(propRes));
      setContracts(unwrapList(contractRes));
    } catch (err) {
      showBanner('error', getErrorMessage(err));
    }
  }, [showBanner]);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (propertyId) params.propertyId = propertyId;
      if (statusFilter) params.status = statusFilter;
      if (monthFilter) params.month = monthFilter;
      if (yearFilter) params.year = yearFilter;

      const res = await api.get('/invoices', { params });
      setInvoices(Array.isArray(res?.data?.data) ? res.data.data : []);
      setSummary(res?.data?.summary || EMPTY_SUMMARY);
    } catch (err) {
      showBanner('error', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, propertyId, statusFilter, monthFilter, yearFilter, showBanner]);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInvoices();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchInvoices]);

  const activeContracts = useMemo(
    () => contracts.filter((c) => c.status === 'ACTIVE'),
    [contracts]
  );

  // Auto preview when creating invoice
  const loadPreview = useCallback(async (contractIdVal, monthVal, yearVal) => {
    if (!contractIdVal || !monthVal || !yearVal) {
      setPreviewData(null);
      return;
    }
    setPreviewLoading(true);
    setFormError('');
    try {
      const res = await api.get('/invoices/preview', {
        params: {
          contractId: contractIdVal,
          month: monthVal,
          year: yearVal,
        },
      });
      const data = res?.data?.data;
      setPreviewData(data || null);
      if (data) {
        setForm((prev) => ({
          ...prev,
          invoiceCode: data.suggestedInvoiceCode || prev.invoiceCode,
          dueDate: data.suggestedDueDate || prev.dueDate,
          roomCharge: String(data.roomCharge ?? 0),
          electricCharge: String(data.electricCharge ?? 0),
          waterCharge: String(data.waterCharge ?? 0),
        }));
      }
    } catch (err) {
      setPreviewData(null);
      setFormError(getErrorMessage(err));
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const openCreateModal = () => {
    const defaultContract = activeContracts[0];
    const defaultContractId = defaultContract ? String(defaultContract.id) : '';
    setEditingInvoice(null);
    setPreviewData(null);
    setFormError('');
    setForm({
      contractId: defaultContractId,
      month: String(currentMonth),
      year: String(currentYear),
      invoiceCode: '',
      dueDate: getDefaultDueDateInput(currentMonth, currentYear),
      roomCharge: '0',
      electricCharge: '0',
      waterCharge: '0',
      extraFee: '0',
      items: [],
    });
    setFormOpen(true);
    if (defaultContractId) {
      loadPreview(defaultContractId, String(currentMonth), String(currentYear));
    }
  };

  const openEditModal = (invoice) => {
    setEditingInvoice(invoice);
    setPreviewData(null);
    setFormError('');
    setForm({
      contractId: String(invoice.contractId),
      month: String(invoice.month),
      year: String(invoice.year),
      invoiceCode: invoice.invoiceCode || '',
      dueDate: formatDateInput(invoice.dueDate),
      roomCharge: String(invoice.roomCharge ?? 0),
      electricCharge: String(invoice.electricCharge ?? 0),
      waterCharge: String(invoice.waterCharge ?? 0),
      extraFee: String(invoice.extraFee ?? 0),
      items: Array.isArray(invoice.items)
        ? invoice.items.map((item) => ({
            name: item.name || '',
            amount: String(item.amount ?? 0),
            description: item.description || '',
          }))
        : [],
    });
    setFormOpen(true);
  };

  const handleFormFieldChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (!editingInvoice && ['contractId', 'month', 'year'].includes(field)) {
        const nextContractId = field === 'contractId' ? value : prev.contractId;
        const nextMonth = field === 'month' ? value : prev.month;
        const nextYear = field === 'year' ? value : prev.year;
        loadPreview(nextContractId, nextMonth, nextYear);
      }
      return next;
    });
  };

  const addItemRow = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { name: '', amount: '', description: '' }],
    }));
  };

  const updateItemRow = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const removeItemRow = (index) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const computedItemsTotal = useMemo(
    () => form.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [form.items]
  );

  const effectiveExtraFee =
    form.items.length > 0 ? computedItemsTotal : Number(form.extraFee || 0);

  const computedTotal =
    (Number(form.roomCharge) || 0) +
    (Number(form.electricCharge) || 0) +
    (Number(form.waterCharge) || 0) +
    effectiveExtraFee;

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!editingInvoice && !form.contractId) {
      setFormError('Vui lòng chọn hợp đồng.');
      return;
    }

    const cleanedItems = [];
    for (let i = 0; i < form.items.length; i += 1) {
      const row = form.items[i];
      if (!row.name.trim()) {
        setFormError(`Dòng phí phát sinh #${i + 1} chưa nhập tên khoản thu.`);
        return;
      }
      const amt = Number(row.amount);
      if (!Number.isInteger(amt) || amt < 0) {
        setFormError(
          `Số tiền của khoản "${row.name.trim()}" phải là số nguyên không âm.`
        );
        return;
      }
      cleanedItems.push({
        name: row.name.trim(),
        amount: amt,
        description: row.description.trim() || null,
      });
    }

    const payload = {
      roomCharge: Number(form.roomCharge || 0),
      electricCharge: Number(form.electricCharge || 0),
      waterCharge: Number(form.waterCharge || 0),
      extraFee:
        cleanedItems.length > 0
          ? computedItemsTotal
          : Number(form.extraFee || 0),
      dueDate: form.dueDate,
      items: cleanedItems,
    };

    setFormSubmitting(true);
    try {
      if (editingInvoice) {
        await api.put(`/invoices/${editingInvoice.id}`, payload);
        showBanner(
          'success',
          `Đã cập nhật hóa đơn ${editingInvoice.invoiceCode}.`
        );
      } else {
        await api.post('/invoices', {
          ...payload,
          contractId: Number(form.contractId),
          month: Number(form.month),
          year: Number(form.year),
          invoiceCode: form.invoiceCode.trim() || undefined,
        });
        showBanner('success', 'Tạo hóa đơn mới thành công.');
      }
      setFormOpen(false);
      fetchInvoices();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setFormSubmitting(false);
    }
  };

  // Batch generate handlers
  const openBatchModal = () => {
    setBatchError('');
    setBatchResult(null);
    setBatchForm({
      month: String(currentMonth),
      year: String(currentYear),
      dueDate: getDefaultDueDateInput(currentMonth, currentYear),
      propertyId: propertyId || '',
    });
    setBatchOpen(true);
  };

  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    setBatchError('');
    setBatchResult(null);
    setBatchSubmitting(true);
    try {
      const payload = {
        month: Number(batchForm.month),
        year: Number(batchForm.year),
        dueDate: batchForm.dueDate,
      };
      if (batchForm.propertyId) {
        payload.propertyId = Number(batchForm.propertyId);
      }
      const res = await api.post('/invoices/generate-monthly', payload);
      setBatchResult(res?.data?.data || null);
      showBanner(
        'success',
        res?.data?.message || 'Đã xử lý lập hóa đơn hàng loạt.'
      );
      fetchInvoices();
    } catch (err) {
      setBatchError(getErrorMessage(err));
    } finally {
      setBatchSubmitting(false);
    }
  };

  // Detail & Payment handlers
  const openDetailModal = async (invoice) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setPaymentError('');
    setConfirmDeletePaymentId(null);
    setReminderOpen(false);
    setReminderError('');
    setReminderSuccess(null);
    setReminderForm({
      email: invoice.contract?.tenant?.email || '',
      message: '',
    });
    setDetailInvoice(invoice);
    setPaymentForm({
      amount: invoice.remainingAmount > 0 ? String(invoice.remainingAmount) : '',
      method: 'BANK_TRANSFER',
      paidAt: getTodayInput(),
      note: '',
    });
    try {
      const res = await api.get(`/invoices/${invoice.id}`);
      const full = res?.data?.data;
      if (full) {
        setDetailInvoice(full);
        setPaymentForm((prev) => ({
          ...prev,
          amount: full.remainingAmount > 0 ? String(full.remainingAmount) : '',
        }));
        setReminderForm((prev) => ({
          ...prev,
          email: prev.email || full.contract?.tenant?.email || '',
        }));
      }
    } catch (err) {
      setPaymentError(getErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!detailInvoice) return;
    setPaymentError('');

    const amount = Number(paymentForm.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      setPaymentError('Số tiền thanh toán phải là số nguyên dương.');
      return;
    }

    setPaymentSubmitting(true);
    try {
      const res = await api.post(`/invoices/${detailInvoice.id}/payments`, {
        amount,
        method: paymentForm.method,
        paidAt: paymentForm.paidAt,
        note: paymentForm.note.trim() || null,
      });
      const updated = res?.data?.data;
      if (updated) {
        setDetailInvoice((prev) => ({
          ...updated,
          utilityReading: prev?.utilityReading || null,
        }));
        setPaymentForm({
          amount:
            updated.remainingAmount > 0 ? String(updated.remainingAmount) : '',
          method: 'BANK_TRANSFER',
          paidAt: getTodayInput(),
          note: '',
        });
      }
      showBanner('success', res?.data?.message || 'Đã ghi nhận thanh toán.');
      fetchInvoices();
    } catch (err) {
      setPaymentError(getErrorMessage(err));
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!detailInvoice) return;
    setDeletingPaymentId(paymentId);
    setPaymentError('');
    try {
      const res = await api.delete(
        `/invoices/${detailInvoice.id}/payments/${paymentId}`
      );
      const updated = res?.data?.data;
      if (updated) {
        setDetailInvoice((prev) => ({
          ...updated,
          utilityReading: prev?.utilityReading || null,
        }));
        setPaymentForm((prev) => ({
          ...prev,
          amount:
            updated.remainingAmount > 0 ? String(updated.remainingAmount) : '',
        }));
      }
      setConfirmDeletePaymentId(null);
      showBanner('success', 'Đã xóa giao dịch thanh toán.');
      fetchInvoices();
    } catch (err) {
      setPaymentError(getErrorMessage(err));
    } finally {
      setDeletingPaymentId(null);
    }
  };

  const handleExportPdf = async () => {
    if (!detailInvoice) return;
    setPdfLoading(true);
    setPaymentError('');
    try {
      const res = await api.get(`/invoices/${detailInvoice.id}/pdf`, {
        responseType: 'blob',
      });

      const disposition = res?.headers?.['content-disposition'] || '';
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const safeCode = String(
        detailInvoice.invoiceCode || `invoice-${detailInvoice.id}`
      ).replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = match?.[1] || `${safeCode}.pdf`;

      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);

      showBanner('success', `Đã xuất file ${filename}.`);
    } catch (err) {
      let message = getErrorMessage(err);
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) message = parsed.message;
        } catch {
          // giữ thông báo lỗi mặc định
        }
      }
      setPaymentError(message);
    } finally {
      setPdfLoading(false);
    }
  };

  const handleSendReminder = async (e) => {
    e.preventDefault();
    if (!detailInvoice) return;
    setReminderError('');
    setReminderSuccess(null);

    const accessToken =
      typeof window !== 'undefined'
        ? localStorage.getItem('accessToken')
        : null;

    setReminderSubmitting(true);
    try {
      const result = await sendInvoiceReminderAction({
        invoiceId: detailInvoice.id,
        email: reminderForm.email,
        message: reminderForm.message,
        accessToken,
      });

      if (!result?.success) {
        setReminderError(result?.message || 'Không thể gửi email nhắc hạn.');
        return;
      }

      setReminderSuccess({
        message: result.message,
        to: result.data?.to || reminderForm.email,
        mode: result.data?.mode || null,
        previewUrl: result.data?.previewUrl || null,
      });
      showBanner('success', result.message);
    } catch (err) {
      setReminderError(getErrorMessage(err));
    } finally {
      setReminderSubmitting(false);
    }
  };

  // Delete invoice handler
  const handleConfirmDeleteInvoice = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    setDeleteError('');
    try {
      await api.delete(`/invoices/${deleteTarget.id}`);
      showBanner('success', `Đã xóa hóa đơn ${deleteTarget.invoiceCode}.`);
      setDeleteTarget(null);
      fetchInvoices();
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setPropertyId('');
    setStatusFilter('');
    setMonthFilter('');
    setYearFilter('');
  };

  const hasFilters = Boolean(
    search.trim() || propertyId || statusFilter || monthFilter || yearFilter
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Hóa đơn &amp; Thanh toán
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Lập hóa đơn theo tháng, tự động lấy chỉ số điện nước và theo dõi
            công nợ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openBatchModal}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
          >
            <Layers className="h-4 w-4" />
            Lập hàng loạt
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Tạo hóa đơn
          </button>
        </div>
      </div>

      {/* Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded p-1 hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Số hóa đơn</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {summary.count}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.paidCount} đã thu • {summary.unpaidCount} chưa thu •{' '}
            <span className="text-rose-600">
              {summary.overdueCount} quá hạn
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Tổng phải thu</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(summary.totalAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Theo bộ lọc hiện tại</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Đã thu</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {formatCurrency(summary.paidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.totalAmount > 0
              ? `${Math.round((summary.paidAmount / summary.totalAmount) * 100)}% tổng phải thu`
              : '0% tổng phải thu'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Còn nợ</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">
            {formatCurrency(summary.remainingAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Cần thu tiếp</p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã HĐ, phòng, người thuê, SĐT..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="UNPAID">Chưa thanh toán</option>
            <option value="PAID">Đã thanh toán</option>
            <option value="OVERDUE">Quá hạn</option>
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">Tất cả tháng</option>
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            >
              <option value="">Tất cả năm</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                title="Xóa bộ lọc"
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 px-3 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Đang tải danh sách hóa đơn...
          </div>
        ) : invoices.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Receipt className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">
              Chưa có hóa đơn nào
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {hasFilters
                ? 'Thử thay đổi bộ lọc hoặc xóa lọc để xem tất cả hóa đơn.'
                : 'Bấm "Tạo hóa đơn" hoặc "Lập hàng loạt" để bắt đầu.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Hóa đơn / Kỳ</th>
                  <th className="px-4 py-3">Phòng / Khu trọ</th>
                  <th className="px-4 py-3">Người thuê</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3 text-right">Đã thu / Còn lại</th>
                  <th className="px-4 py-3">Hạn thu</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const meta = STATUS_META[inv.status] || STATUS_META.UNPAID;
                  const StatusIcon = meta.icon;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {inv.invoiceCode}
                        </p>
                        <p className="text-xs text-slate-500">
                          Tháng {String(inv.month).padStart(2, '0')}/{inv.year}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          Phòng {inv.room?.roomNumber || '--'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {inv.room?.property?.name || '--'}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {inv.contract?.tenant?.fullName || '--'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {inv.contract?.tenant?.phone || '--'}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <p className="font-semibold text-slate-900">
                          {formatCurrency(inv.totalAmount)}
                        </p>
                        <p className="text-xs text-slate-400">
                          Phòng + Điện nước
                          {inv.extraFee > 0 ? ' + Phí' : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <p className="font-medium text-emerald-700">
                          {formatCurrency(inv.paidAmount)}
                        </p>
                        <p
                          className={`text-xs ${
                            inv.remainingAmount > 0
                              ? 'text-rose-600'
                              : 'text-slate-400'
                          }`}
                        >
                          Còn: {formatCurrency(inv.remainingAmount)}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {formatDateDisplay(inv.dueDate)}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {meta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(inv)}
                            title={
                              inv.remainingAmount > 0
                                ? 'Xem chi tiết & Ghi thu tiền'
                                : 'Xem chi tiết'
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                          >
                            {inv.remainingAmount > 0 ? (
                              <>
                                <Wallet className="h-3.5 w-3.5" />
                                Thu tiền
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Chi tiết
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(inv)}
                            title="Sửa hóa đơn"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setDeleteTarget(inv);
                            }}
                            title="Xóa hóa đơn"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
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
        )}
      </div>

      {/* Create / Edit Invoice Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingInvoice
                    ? `Sửa hóa đơn ${editingInvoice.invoiceCode}`
                    : 'Tạo hóa đơn mới'}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingInvoice
                    ? `Tháng ${String(editingInvoice.month).padStart(2, '0')}/${editingInvoice.year} • Phòng ${editingInvoice.room?.roomNumber}`
                    : 'Chọn hợp đồng và kỳ thu để tự động lấy tiền phòng & điện nước.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitForm}
              className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
            >
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {!editingInvoice && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Hợp đồng *
                      </label>
                      <select
                        value={form.contractId}
                        onChange={(e) =>
                          handleFormFieldChange('contractId', e.target.value)
                        }
                        required
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="">-- Chọn hợp đồng --</option>
                        {activeContracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            P{c.room?.roomNumber} - {c.room?.property?.name} (
                            {c.tenant?.fullName})
                          </option>
                        ))}
                      </select>
                      {activeContracts.length === 0 && (
                        <p className="mt-1 text-xs text-amber-600">
                          Chưa có hợp đồng đang hiệu lực.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Tháng *
                      </label>
                      <select
                        value={form.month}
                        onChange={(e) =>
                          handleFormFieldChange('month', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                          (m) => (
                            <option key={m} value={m}>
                              Tháng {m}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Năm *
                      </label>
                      <select
                        value={form.year}
                        onChange={(e) =>
                          handleFormFieldChange('year', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Preview box */}
                  {previewLoading ? (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      Đang lấy dữ liệu tiền phòng và chỉ số điện nước...
                    </div>
                  ) : previewData ? (
                    <div
                      className={`rounded-xl border p-3.5 text-xs ${
                        previewData.alreadyExists
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : previewData.hasReading
                            ? 'border-indigo-200 bg-indigo-50/70 text-indigo-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="space-y-1">
                          {previewData.alreadyExists ? (
                            <p className="font-semibold">
                              Hợp đồng này đã có hóa đơn{' '}
                              {previewData.existingInvoice?.invoiceCode} trong
                              kỳ {String(previewData.month).padStart(2, '0')}/
                              {previewData.year}. Bạn không thể tạo trùng.
                            </p>
                          ) : previewData.hasReading ? (
                            <>
                              <p className="font-semibold">
                                Đã tìm thấy chỉ số điện nước kỳ{' '}
                                {String(previewData.month).padStart(2, '0')}/
                                {previewData.year}:
                              </p>
                              <p>
                                Điện: {previewData.utilityReading.electricOld} →{' '}
                                {previewData.utilityReading.electricNew} (
                                {previewData.electricUsed} kWh ×{' '}
                                {formatCurrency(previewData.electricPrice)} ={' '}
                                <strong>
                                  {formatCurrency(previewData.electricCharge)}
                                </strong>
                                )
                              </p>
                              <p>
                                Nước: {previewData.utilityReading.waterOld} →{' '}
                                {previewData.utilityReading.waterNew} (
                                {previewData.waterUsed} m³ ×{' '}
                                {formatCurrency(previewData.waterPrice)} ={' '}
                                <strong>
                                  {formatCurrency(previewData.waterCharge)}
                                </strong>
                                )
                              </p>
                            </>
                          ) : (
                            <p>
                              Chưa có chỉ số điện nước kỳ{' '}
                              {String(previewData.month).padStart(2, '0')}/
                              {previewData.year}. Tiền điện &amp; nước tạm để 0
                              đ (bạn có thể nhập tay hoặc ghi điện nước trước).
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Mã hóa đơn
                  </label>
                  <input
                    type="text"
                    value={form.invoiceCode}
                    disabled={Boolean(editingInvoice)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        invoiceCode: e.target.value,
                      }))
                    }
                    placeholder="Tự sinh nếu để trống"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Hạn thanh toán *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, dueDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tiền phòng (đ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.roomCharge}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        roomCharge: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tiền điện (đ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.electricCharge}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        electricCharge: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tiền nước (đ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.waterCharge}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        waterCharge: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>

              {/* Extra fees / Invoice items */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Phí phát sinh
                    </p>
                    <p className="text-xs text-slate-500">
                      Thêm từng khoản chi tiết (rác, wifi, gửi xe...) hoặc nhập
                      tổng trực tiếp.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm khoản
                  </button>
                </div>

                {form.items.length > 0 ? (
                  <div className="space-y-2">
                    {form.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-12"
                      >
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            updateItemRow(idx, 'name', e.target.value)
                          }
                          placeholder="Tên khoản (vd: Wifi)"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-4 focus:border-indigo-500 focus:outline-none"
                        />
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.amount}
                          onChange={(e) =>
                            updateItemRow(idx, 'amount', e.target.value)
                          }
                          placeholder="Số tiền"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-3 focus:border-indigo-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateItemRow(idx, 'description', e.target.value)
                          }
                          placeholder="Ghi chú (tùy chọn)"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-4 focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 sm:col-span-1"
                          aria-label="Xóa khoản thu"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Tổng phí phát sinh (đ)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.extraFee}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          extraFee: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:max-w-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                )}
              </div>

              {/* Total preview */}
              <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3">
                <span className="text-sm font-medium text-indigo-900">
                  Tổng tiền hóa đơn
                </span>
                <span className="text-xl font-bold text-indigo-700">
                  {formatCurrency(computedTotal)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    formSubmitting ||
                    (!editingInvoice && Boolean(previewData?.alreadyExists))
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {formSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {editingInvoice ? 'Lưu thay đổi' : 'Tạo hóa đơn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Generate Modal */}
      {batchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Lập hóa đơn hàng loạt
                </h2>
                <p className="text-xs text-slate-500">
                  Tự động tạo hóa đơn cho mọi hợp đồng đang hiệu lực chưa có hóa
                  đơn trong kỳ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleBatchSubmit} className="space-y-4 px-6 py-5">
              {batchError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{batchError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tháng
                  </label>
                  <select
                    value={batchForm.month}
                    onChange={(e) => {
                      const nextM = e.target.value;
                      setBatchForm((prev) => ({
                        ...prev,
                        month: nextM,
                        dueDate: getDefaultDueDateInput(nextM, prev.year),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                      (m) => (
                        <option key={m} value={m}>
                          Tháng {m}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Năm
                  </label>
                  <select
                    value={batchForm.year}
                    onChange={(e) => {
                      const nextY = e.target.value;
                      setBatchForm((prev) => ({
                        ...prev,
                        year: nextY,
                        dueDate: getDefaultDueDateInput(prev.month, nextY),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Hạn thanh toán
                  </label>
                  <input
                    type="date"
                    required
                    value={batchForm.dueDate}
                    onChange={(e) =>
                      setBatchForm((prev) => ({
                        ...prev,
                        dueDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Phạm vi khu trọ
                  </label>
                  <select
                    value={batchForm.propertyId}
                    onChange={(e) =>
                      setBatchForm((prev) => ({
                        ...prev,
                        propertyId: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Tất cả khu trọ</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {batchResult && (
                <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                  <p className="font-semibold">
                    Đã tạo mới: {batchResult.createdCount} • Bỏ qua:{' '}
                    {batchResult.skippedCount}
                  </p>
                  {batchResult.skipped?.length > 0 && (
                    <ul className="list-inside list-disc text-xs text-emerald-700">
                      {batchResult.skipped.map((s) => (
                        <li key={s.contractId}>
                          Phòng {s.roomNumber} ({s.tenantName}): {s.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setBatchOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={batchSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {batchSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Bắt đầu lập hóa đơn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Payment Modal */}
      {detailOpen && detailInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {detailInvoice.invoiceCode}
                  </h2>
                  {(() => {
                    const meta =
                      STATUS_META[detailInvoice.status] || STATUS_META.UNPAID;
                    const Icon = meta.icon;
                    return (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                    );
                  })()}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Kỳ {String(detailInvoice.month).padStart(2, '0')}/
                  {detailInvoice.year} • Hạn thu:{' '}
                  {formatDateDisplay(detailInvoice.dueDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {detailLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  Đang đồng bộ chi tiết mới nhất...
                </div>
              )}

              {paymentError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              {/* Info grid */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Phòng / Khu trọ</p>
                  <p className="font-semibold text-slate-900">
                    Phòng {detailInvoice.room?.roomNumber || '--'} •{' '}
                    {detailInvoice.room?.property?.name || '--'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Người thuê</p>
                  <p className="font-semibold text-slate-900">
                    {detailInvoice.contract?.tenant?.fullName || '--'} (
                    {detailInvoice.contract?.tenant?.phone || '--'})
                  </p>
                </div>
              </div>

              {/* Quick actions: PDF & Email Reminder */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pdfLoading}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                >
                  {pdfLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  ) : (
                    <Download className="h-4 w-4 text-indigo-600" />
                  )}
                  Xuất hóa đơn PDF
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReminderError('');
                    setReminderOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                    reminderOpen
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  <Mail className="h-4 w-4" />
                  {detailInvoice.status === 'PAID'
                    ? 'Gửi email xác nhận'
                    : 'Gửi email nhắc hạn'}
                </button>
              </div>

              {/* Email reminder panel (Next.js Server Action) */}
              {reminderOpen && (
                <form
                  onSubmit={handleSendReminder}
                  className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
                      <Mail className="h-4 w-4 text-indigo-600" />
                      {detailInvoice.status === 'PAID'
                        ? 'Gửi email xác nhận đã thanh toán'
                        : 'Gửi email nhắc thanh toán'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setReminderOpen(false)}
                      className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-600"
                      aria-label="Đóng khung gửi email"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {reminderError && (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{reminderError}</span>
                    </div>
                  )}

                  {reminderSuccess && (
                    <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {reminderSuccess.message}
                      </p>
                      <p>
                        Người nhận: <strong>{reminderSuccess.to}</strong>
                      </p>
                      {reminderSuccess.previewUrl && (
                        <a
                          href={reminderSuccess.previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-indigo-700 underline hover:text-indigo-800"
                        >
                          Mở xem thử email (Ethereal)
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Email người nhận *
                    </label>
                    <input
                      type="email"
                      required
                      value={reminderForm.email}
                      onChange={(e) =>
                        setReminderForm((prev) => ({
                          ...prev,
                          email: e.target.value,
                        }))
                      }
                      placeholder="nguoithue@example.com"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Lời nhắn thêm (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={reminderForm.message}
                      onChange={(e) =>
                        setReminderForm((prev) => ({
                          ...prev,
                          message: e.target.value,
                        }))
                      }
                      placeholder="Ví dụ: Vui lòng chuyển khoản kèm nội dung mã hóa đơn..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={reminderSubmitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {reminderSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Gửi email
                    </button>
                  </div>
                </form>
              )}

              {/* Cost breakdown */}
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Chi tiết khoản thu
                </div>
                <div className="divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-slate-700">Tiền thuê phòng</span>
                    <span className="font-medium text-slate-900">
                      {formatCurrency(detailInvoice.roomCharge)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <span>
                        Tiền điện
                        {detailInvoice.utilityReading && (
                          <span className="ml-1.5 text-xs text-slate-500">
                            ({detailInvoice.utilityReading.electricOld} →{' '}
                            {detailInvoice.utilityReading.electricNew},{' '}
                            {Math.max(
                              0,
                              detailInvoice.utilityReading.electricNew -
                                detailInvoice.utilityReading.electricOld
                            )}{' '}
                            kWh)
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-medium text-slate-900">
                      {formatCurrency(detailInvoice.electricCharge)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Droplets className="h-4 w-4 text-sky-500" />
                      <span>
                        Tiền nước
                        {detailInvoice.utilityReading && (
                          <span className="ml-1.5 text-xs text-slate-500">
                            ({detailInvoice.utilityReading.waterOld} →{' '}
                            {detailInvoice.utilityReading.waterNew},{' '}
                            {Math.max(
                              0,
                              detailInvoice.utilityReading.waterNew -
                                detailInvoice.utilityReading.waterOld
                            )}{' '}
                            m³)
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-medium text-slate-900">
                      {formatCurrency(detailInvoice.waterCharge)}
                    </span>
                  </div>

                  {detailInvoice.items?.length > 0 ? (
                    detailInvoice.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between px-4 py-2.5"
                      >
                        <div>
                          <span className="text-slate-700">{item.name}</span>
                          {item.description && (
                            <span className="ml-1.5 text-xs text-slate-400">
                              ({item.description})
                            </span>
                          )}
                        </div>
                        <span className="font-medium text-slate-900">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>
                    ))
                  ) : detailInvoice.extraFee > 0 ? (
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-slate-700">Phí phát sinh</span>
                      <span className="font-medium text-slate-900">
                        {formatCurrency(detailInvoice.extraFee)}
                      </span>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between bg-slate-50 px-4 py-3 font-semibold">
                    <span className="text-slate-900">Tổng cộng</span>
                    <span className="text-base text-slate-900">
                      {formatCurrency(detailInvoice.totalAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="text-emerald-700">Đã thanh toán</span>
                    <span className="font-semibold text-emerald-700">
                      {formatCurrency(detailInvoice.paidAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="text-rose-700">Còn lại</span>
                    <span className="font-bold text-rose-700">
                      {formatCurrency(detailInvoice.remainingAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Add payment form */}
              {detailInvoice.remainingAmount > 0 && (
                <form
                  onSubmit={handleAddPayment}
                  className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
                    <CreditCard className="h-4 w-4 text-indigo-600" />
                    Ghi nhận thanh toán
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Số tiền thu (đ) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={detailInvoice.remainingAmount}
                        step="1"
                        required
                        value={paymentForm.amount}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            amount: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Phương thức
                      </label>
                      <select
                        value={paymentForm.method}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            method: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="BANK_TRANSFER">Chuyển khoản</option>
                        <option value="CASH">Tiền mặt</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Ngày thu
                      </label>
                      <input
                        type="date"
                        required
                        value={paymentForm.paidAt}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            paidAt: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Ghi chú (tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={paymentForm.note}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            note: e.target.value,
                          }))
                        }
                        placeholder="Ví dụ: CK Vietcombank, mã GD..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={paymentSubmitting}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {paymentSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Wallet className="h-4 w-4" />
                      )}
                      Xác nhận thu
                    </button>
                  </div>
                </form>
              )}

              {/* Payment history */}
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  Lịch sử thanh toán ({detailInvoice.payments?.length || 0})
                </p>

                {!detailInvoice.payments ||
                detailInvoice.payments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
                    Chưa có giao dịch thanh toán nào.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detailInvoice.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-emerald-700">
                            +{formatCurrency(p.amount)}{' '}
                            <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600">
                              {PAYMENT_METHOD_META[p.method] || p.method}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            Ngày {formatDateDisplay(p.paidAt)}
                            {p.note ? ` • ${p.note}` : ''}
                          </p>
                        </div>

                        {confirmDeletePaymentId === p.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingPaymentId === p.id}
                              onClick={() => handleDeletePayment(p.id)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {deletingPaymentId === p.id
                                ? 'Đang xóa...'
                                : 'Xác nhận xóa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePaymentId(null)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePaymentId(p.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Xóa giao dịch"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Invoice Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Xóa hóa đơn?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Bạn chắc chắn muốn xóa hóa đơn{' '}
              <strong>{deleteTarget.invoiceCode}</strong> (Phòng{' '}
              {deleteTarget.room?.roomNumber},{' '}
              {formatCurrency(deleteTarget.totalAmount)})?
            </p>
            {deleteTarget.payments?.length > 0 && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Hóa đơn này đã có {deleteTarget.payments.length} giao dịch thanh
                toán. Hãy xóa các giao dịch đó trong mục Chi tiết trước khi xóa
                hóa đơn.
              </p>
            )}
            {deleteError && (
              <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleConfirmDeleteInvoice}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleteSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
