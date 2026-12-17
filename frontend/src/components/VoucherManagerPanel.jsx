import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Tag,
  Plus,
  Trash2,
  Power,
  RefreshCw,
  X,
  Percent,
  Banknote,
  Calendar,
  Building2,
  Globe,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getProviderVouchers,
  createProviderVoucher,
  updateProviderVoucher,
  deleteProviderVoucher,
  getAdminVouchers,
  createAdminVoucher,
  updateAdminVoucher,
  deleteAdminVoucher,
} from '../api/vouchers';

const formatVND = (val) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(val) || 0);

const toLocalDatetimeInput = (dateObj) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(
    dateObj.getHours()
  )}:${pad(dateObj.getMinutes())}`;
};

/**
 * Component quản lý Mã giảm giá (Voucher / Promo Code) tái sử dụng cho cả Provider & Admin.
 * Props:
 *  - mode: 'provider' | 'admin'
 *  - services: danh sách dịch vụ của Provider (tùy chọn, dùng cho dropdown applicable_service)
 */
const SERVICE_TYPE_TO_BOOKING_SCOPE = {
  tour: { value: 'tour', label: 'Đặt Tour du lịch' },
  house: { value: 'house_deposit', label: 'Đặt cọc Căn hộ' },
  vehicle: { value: 'vehicle_rental', label: 'Thuê Xe tự lái' },
  sim: { value: 'sim_purchase', label: 'Mua SIM / eSIM' },
};

const ALL_BOOKING_SCOPE_OPTIONS = [
  { value: 'tour', label: 'Đặt Tour du lịch' },
  { value: 'house_deposit', label: 'Đặt cọc Căn hộ' },
  { value: 'vehicle_rental', label: 'Thuê Xe tự lái' },
  { value: 'sim_purchase', label: 'Mua SIM / eSIM' },
];

export default function VoucherManagerPanel({ mode = 'provider', services = [] }) {
  const { t } = useTranslation();
  const isAdmin = mode === 'admin';

  // Chỉ lấy các loại dịch vụ thực tế mà Provider đang sở hữu
  const providerOwnedScopes = React.useMemo(() => {
    if (isAdmin) return ALL_BOOKING_SCOPE_OPTIONS;
    const seen = new Set();
    const list = [];
    (services || []).forEach((s) => {
      const mapped = SERVICE_TYPE_TO_BOOKING_SCOPE[s?.service_type];
      if (mapped && !seen.has(mapped.value)) {
        seen.add(mapped.value);
        list.push(mapped);
      }
    });
    return list;
  }, [isAdmin, services]);

  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [issuerFilter, setIssuerFilter] = useState('all'); // admin only: all | platform | provider
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const buildDefaultForm = () => {
    const now = new Date();
    const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const defaultScope =
      !isAdmin && providerOwnedScopes.length === 1 ? providerOwnedScopes[0].value : 'all';
    return {
      code: '',
      title: '',
      description: '',
      discount_type: 'percent',
      discount_value: '10',
      max_discount_amount: '200000',
      min_order_amount: '0',
      applicable_booking_type: defaultScope,
      applicable_service: '',
      usage_limit: '100',
      per_user_limit: '1',
      start_at: toLocalDatetimeInput(now),
      end_at: toLocalDatetimeInput(end),
    };
  };

  const [form, setForm] = useState(buildDefaultForm);

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = isAdmin
        ? await getAdminVouchers(issuerFilter !== 'all' ? { issuer_type: issuerFilter } : {})
        : await getProviderVouchers();
      setVouchers(res?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || t('vouchers.load_error', 'Không thể tải danh sách mã giảm giá.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, issuerFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        description: form.description.trim(),
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        max_discount_amount:
          form.discount_type === 'percent' && form.max_discount_amount !== ''
            ? Number(form.max_discount_amount)
            : null,
        min_order_amount: Number(form.min_order_amount || 0),
        applicable_booking_type: form.applicable_booking_type,
        applicable_service: form.applicable_service ? Number(form.applicable_service) : null,
        usage_limit: form.usage_limit !== '' ? Number(form.usage_limit) : null,
        per_user_limit: Number(form.per_user_limit || 1),
        start_at: new Date(form.start_at).toISOString(),
        end_at: new Date(form.end_at).toISOString(),
        is_active: true,
      };
      if (isAdmin) {
        await createAdminVoucher(payload);
      } else {
        await createProviderVoucher(payload);
      }
      toast.success(t('vouchers.create_success', 'Đã phát hành mã giảm giá thành công!'));
      setShowCreateModal(false);
      setForm(buildDefaultForm());
      fetchList();
    } catch (err) {
      const errs = err?.response?.data?.errors;
      const firstErr = errs ? Object.values(errs).flat()[0] : null;
      toast.error(firstErr || err?.response?.data?.message || t('vouchers.create_error', 'Không thể tạo mã giảm giá.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (v) => {
    try {
      if (isAdmin) {
        await updateAdminVoucher(v.id, { is_active: !v.is_active });
      } else {
        await updateProviderVoucher(v.id, { is_active: !v.is_active });
      }
      toast.success(
        !v.is_active
          ? t('vouchers.activated', 'Đã kích hoạt lại mã giảm giá.')
          : t('vouchers.paused', 'Đã tạm ngưng mã giảm giá.')
      );
      fetchList();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Cập nhật thất bại.');
    }
  };

  const handleDelete = async (v) => {
    try {
      const res = isAdmin ? await deleteAdminVoucher(v.id) : await deleteProviderVoucher(v.id);
      toast.success(res?.message || t('vouchers.deleted', 'Đã xóa mã giảm giá.'));
      fetchList();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể xóa mã giảm giá.');
    }
  };

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '20px 22px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: '1.1rem',
              fontWeight: 800,
              color: '#0f172a',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Tag size={20} color="#e11d48" />
            {isAdmin
              ? t('vouchers.admin_title', 'Quản lý Mã giảm giá Toàn sàn & Đối tác')
              : t('vouchers.provider_title', 'Mã giảm giá / Khuyến mãi của Đối tác')}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            {isAdmin
              ? t('vouchers.admin_subtitle', 'Phát hành Voucher toàn sàn (% hoặc VND cố định) và giám sát mã khuyến mãi của nhà cung cấp.')
              : t('vouchers.provider_subtitle', 'Tạo mã giảm giá riêng cho toàn bộ hoặc từng dịch vụ của bạn để kích cầu đặt chỗ.')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {isAdmin && (
            <select
              value={issuerFilter}
              onChange={(e) => setIssuerFilter(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.83rem',
                backgroundColor: '#fff',
              }}
            >
              <option value="all">{t('vouchers.filter_all', 'Tất cả nguồn phát hành')}</option>
              <option value="platform">{t('vouchers.filter_platform', 'Sàn phát hành (Admin)')}</option>
              <option value="provider">{t('vouchers.filter_provider', 'Nhà cung cấp phát hành')}</option>
            </select>
          )}
          <button
            type="button"
            onClick={fetchList}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#334155',
              fontSize: '0.83rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {t('common.refresh', 'Làm mới')}
          </button>
          <button
            type="button"
            disabled={!isAdmin && services.length === 0}
            onClick={() => {
              setForm(buildDefaultForm());
              setShowCreateModal(true);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 15px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: !isAdmin && services.length === 0 ? '#94a3b8' : '#e11d48',
              color: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: !isAdmin && services.length === 0 ? 'not-allowed' : 'pointer',
              boxShadow: !isAdmin && services.length === 0 ? 'none' : '0 2px 6px rgba(225, 29, 72, 0.28)',
            }}
            title={!isAdmin && services.length === 0 ? 'Bạn cần tạo ít nhất 1 dịch vụ trước khi phát hành mã giảm giá' : ''}
          >
            <Plus size={16} />
            {t('vouchers.create_btn', 'Phát hành Mã mới')}
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
          {t('vouchers.loading', 'Đang tải danh sách mã giảm giá...')}
        </div>
      ) : vouchers.length === 0 ? (
        <div
          style={{
            padding: '44px 20px',
            textAlign: 'center',
            borderRadius: '10px',
            border: '1px dashed #cbd5e1',
            backgroundColor: '#f8fafc',
            color: '#64748b',
          }}
        >
          <Tag size={36} style={{ color: '#cbd5e1', margin: '0 auto 10px', display: 'block' }} />
          <div style={{ fontWeight: 700, color: '#334155' }}>
            {t('vouchers.empty_title', 'Chưa có mã giảm giá nào')}
          </div>
          <div style={{ fontSize: '0.82rem', marginTop: '4px' }}>
            {t('vouchers.empty_desc', 'Bấm "Phát hành Mã mới" để tạo chương trình khuyến mãi đầu tiên.')}
          </div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  color: '#475569',
                  fontSize: '0.76rem',
                  textTransform: 'uppercase',
                }}
              >
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_code', 'Mã & Tên chương trình')}</th>
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_discount', 'Mức giảm')}</th>
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_scope', 'Phạm vi')}</th>
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_usage', 'Lượt dùng')}</th>
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_validity', 'Hiệu lực')}</th>
                <th style={{ padding: '12px 14px' }}>{t('vouchers.col_status', 'Trạng thái')}</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>{t('vouchers.col_actions', 'Thao tác')}</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.map((v) => (
                <tr key={v.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: '#fff1f2',
                          border: '1px dashed #fb7185',
                          color: '#be123c',
                          fontFamily: 'monospace',
                          fontWeight: 800,
                          fontSize: '0.84rem',
                        }}
                      >
                        {v.code}
                      </span>
                      {v.issuer_type === 'platform' ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                          }}
                        >
                          <Globe size={10} /> Sàn
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            backgroundColor: '#f5f3ff',
                            color: '#6d28d9',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                          }}
                        >
                          <Building2 size={10} /> {v.provider_name}
                        </span>
                      )}
                    </div>
                    <div style={{ marginTop: '4px', fontWeight: 600, color: '#0f172a' }}>{v.title}</div>
                  </td>

                  <td style={{ padding: '12px 14px' }}>
                    <strong style={{ color: '#e11d48', fontSize: '0.92rem' }}>
                      {v.discount_type === 'percent'
                        ? `-${Number(v.discount_value)}%`
                        : `-${formatVND(v.discount_value)}`}
                    </strong>
                    {v.discount_type === 'percent' && v.max_discount_amount && (
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        Tối đa {formatVND(v.max_discount_amount)}
                      </div>
                    )}
                    {Number(v.min_order_amount) > 0 && (
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        Đơn từ {formatVND(v.min_order_amount)}
                      </div>
                    )}
                  </td>

                  <td style={{ padding: '12px 14px', fontSize: '0.8rem', color: '#334155' }}>
                    <div>
                      {v.applicable_service_title ||
                        (v.issuer_type === 'provider' ? 'Tất cả dịch vụ của đối tác này' : 'Toàn sàn Vietual')}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                      Loại đơn: {v.applicable_booking_type}
                    </div>
                  </td>

                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0f172a' }}>
                    {v.used_count} / {v.usage_limit ?? '∞'}
                    <div style={{ fontSize: '0.72rem', fontWeight: 500, color: '#64748b' }}>
                      Tối đa {v.per_user_limit}/khách
                    </div>
                  </td>

                  <td style={{ padding: '12px 14px', fontSize: '0.77rem', color: '#475569' }}>
                    <div>{new Date(v.start_at).toLocaleDateString('vi-VN')}</div>
                    <div>→ {new Date(v.end_at).toLocaleDateString('vi-VN')}</div>
                  </td>

                  <td style={{ padding: '12px 14px' }}>
                    {v.is_expired ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          backgroundColor: '#f1f5f9',
                          color: '#64748b',
                          fontSize: '0.73rem',
                          fontWeight: 700,
                        }}
                      >
                        <XCircle size={12} /> Hết hạn
                      </span>
                    ) : v.is_active ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          backgroundColor: '#ecfdf5',
                          color: '#059669',
                          fontSize: '0.73rem',
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle2 size={12} /> Đang chạy
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          fontSize: '0.73rem',
                          fontWeight: 700,
                        }}
                      >
                        <XCircle size={12} /> Tạm ngưng
                      </span>
                    )}
                  </td>

                  <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(v)}
                      style={{
                        padding: '6px 9px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: v.is_active ? '#d97706' : '#059669',
                        cursor: 'pointer',
                        marginRight: '6px',
                      }}
                      title={v.is_active ? 'Tạm ngưng' : 'Kích hoạt'}
                    >
                      <Power size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      style={{
                        padding: '6px 9px',
                        borderRadius: '6px',
                        border: '1px solid #fecaca',
                        backgroundColor: '#fef2f2',
                        color: '#dc2626',
                        cursor: 'pointer',
                      }}
                      title="Xóa mã"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Voucher Modal via createPortal */}
      {showCreateModal &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(3px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowCreateModal(false);
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '560px',
                maxHeight: '90vh',
                overflowY: 'auto',
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)',
                border: '1px solid #e2e8f0',
              }}
            >
              <div
                style={{
                  padding: '16px 22px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <strong style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Tag size={18} color="#fb7185" />
                  {isAdmin
                    ? t('vouchers.modal_admin_title', 'Phát hành Mã giảm giá Toàn sàn')
                    : t('vouchers.modal_provider_title', 'Phát hành Mã giảm giá Đối tác')}
                </strong>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    borderRadius: '8px',
                    width: '30px',
                    height: '30px',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreate} style={{ padding: '20px 22px', display: 'grid', gap: '14px' }}>
                {!isAdmin && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#f5f3ff',
                      border: '1px solid #ddd6fe',
                      color: '#5b21b6',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                    }}
                  >
                    🔒 Phạm vi ràng buộc: Mã giảm giá do Đối tác phát hành <strong>chỉ áp dụng cho các dịch vụ thuộc sở hữu của bạn</strong>.
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      Mã Voucher *
                    </label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s+/g, '') })}
                      placeholder="VD: SUMMER20"
                      style={{
                        width: '100%',
                        padding: '9px 11px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontFamily: 'monospace',
                        fontWeight: 800,
                        fontSize: '0.86rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      Tên chương trình *
                    </label>
                    <input
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="VD: Ưu đãi mùa hè giảm 20%"
                      style={{
                        width: '100%',
                        padding: '9px 11px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.86rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>

                {/* Discount type toggle */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {[
                    { id: 'percent', icon: Percent, label: 'Giảm theo Phần trăm (%)' },
                    { id: 'fixed', icon: Banknote, label: 'Giảm Tiền cố định (VND)' },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = form.discount_type === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm({ ...form, discount_type: opt.id })}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '9px',
                          borderRadius: '8px',
                          border: active ? '1.5px solid #e11d48' : '1px solid #cbd5e1',
                          backgroundColor: active ? '#fff1f2' : '#f8fafc',
                          color: active ? '#be123c' : '#475569',
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size={15} /> {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      {form.discount_type === 'percent' ? 'Mức giảm (%) *' : 'Số tiền giảm (VND) *'}
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max={form.discount_type === 'percent' ? '100' : undefined}
                      value={form.discount_value}
                      onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 11px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.86rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  {form.discount_type === 'percent' ? (
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                        Giảm tối đa (VND, tùy chọn)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.max_discount_amount}
                        onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })}
                        placeholder="VD: 200000"
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.86rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  ) : (
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                        Đơn tối thiểu (VND)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.min_order_amount}
                        onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.86rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                  {form.discount_type === 'percent' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                        Đơn tối thiểu (VND)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.min_order_amount}
                        onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.84rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      Tổng lượt dùng
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={form.usage_limit}
                      onChange={(e) => setForm({ ...form, usage_limit: e.target.value })}
                      placeholder="Để trống = ∞"
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.84rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      Lượt / Khách
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.per_user_limit}
                      onChange={(e) => setForm({ ...form, per_user_limit: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.84rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      Loại dịch vụ áp dụng
                    </label>
                    <select
                      value={form.applicable_booking_type}
                      onChange={(e) => {
                        const nextScope = e.target.value;
                        const currentSvc = services.find((s) => String(s.id) === String(form.applicable_service));
                        const currentSvcScope = currentSvc ? SERVICE_TYPE_TO_BOOKING_SCOPE[currentSvc.service_type]?.value : null;
                        setForm({
                          ...form,
                          applicable_booking_type: nextScope,
                          applicable_service:
                            nextScope !== 'all' && currentSvcScope && currentSvcScope !== nextScope
                              ? ''
                              : form.applicable_service,
                        });
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.84rem',
                        backgroundColor: '#fff',
                      }}
                    >
                      {(isAdmin || providerOwnedScopes.length > 1) && (
                        <option value="all">
                          {isAdmin ? 'Tất cả loại dịch vụ (Toàn sàn)' : 'Tất cả loại dịch vụ của tôi'}
                        </option>
                      )}
                      {providerOwnedScopes.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!isAdmin && services.length > 0 && (() => {
                    const filteredServices =
                      form.applicable_booking_type === 'all'
                        ? services
                        : services.filter(
                            (s) => SERVICE_TYPE_TO_BOOKING_SCOPE[s.service_type]?.value === form.applicable_booking_type
                          );
                    return (
                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                          Áp dụng cho dịch vụ của tôi
                        </label>
                        <select
                          value={form.applicable_service}
                          onChange={(e) => {
                            const svcId = e.target.value;
                            const picked = services.find((s) => String(s.id) === String(svcId));
                            const pickedScope = picked ? SERVICE_TYPE_TO_BOOKING_SCOPE[picked.service_type]?.value : null;
                            setForm({
                              ...form,
                              applicable_service: svcId,
                              applicable_booking_type: pickedScope || form.applicable_booking_type,
                            });
                          }}
                          style={{
                            width: '100%',
                            padding: '9px 10px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.84rem',
                            backgroundColor: '#fff',
                          }}
                        >
                          <option value="">Tất cả dịch vụ của tôi ({filteredServices.length})</option>
                          {filteredServices.map((s) => (
                            <option key={s.id} value={s.id}>
                              #{s.id} - {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <Calendar size={13} /> Bắt đầu *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={form.start_at}
                      onChange={(e) => setForm({ ...form, start_at: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <Calendar size={13} /> Hết hạn *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={form.end_at}
                      onChange={(e) => setForm({ ...form, end_at: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#fff',
                      color: '#334155',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: '9px 18px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: submitting ? '#94a3b8' : '#e11d48',
                      color: '#ffffff',
                      fontWeight: 700,
                      cursor: submitting ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {submitting ? 'Đang tạo...' : 'Phát hành Voucher'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
