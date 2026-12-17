import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  X, ShieldCheck, CreditCard,
  Calendar, Lock, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking } from '../api/bookings';
import VoucherApplyBox from './VoucherApplyBox';
import { useAuth } from '../context/AuthContext';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function HouseDepositModal({
  isOpen,
  onClose,
  service,
  initialMoveInDate = '',
  contactRequestId = null,
  onOpenPaymentModal,
  onSuccess
}) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { tr } = useAutoTranslate(isOpen && service ? [service.title] : []);

  const allowsShortTerm = Boolean(service?.allows_short_term);
  const dailyPrice = Number(service?.daily_price || 0);
  const monthlyPrice = Number(service?.price || 0);
  const minLeaseMonths = Number(service?.min_lease_months || 1);
  const minLeaseDays = Number(service?.min_lease_days || 1);

  const nowLocal = new Date();
  const toLocalDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDaysStr = (baseStr, daysToAdd) => {
    const [y, m, day] = baseStr.split('-').map(Number);
    const d = new Date(y, m - 1, day);
    d.setDate(d.getDate() + daysToAdd);
    return toLocalDateStr(d);
  };

  const todayStr = toLocalDateStr(nowLocal);
  const tomorrowStr = addDaysStr(todayStr, 1);
  const handoverTimeStr = service?.handover_time || service?.extra_attributes?.handover_time || '14:00';
  const houseCutoffHours = service?.booking_cutoff_hours ?? 4;

  const isTodayPastCutoff = (() => {
    const [hh, mm] = String(handoverTimeStr).split(':').map((n) => parseInt(n, 10) || 0);
    const handoverToday = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate(), hh, mm, 0);
    const cutoffToday = new Date(handoverToday.getTime() - houseCutoffHours * 3600 * 1000);
    return nowLocal >= cutoffToday;
  })();

  const minMoveInDateStr = isTodayPastCutoff ? tomorrowStr : todayStr;

  const [moveInDate, setMoveInDate] = useState(initialMoveInDate || minMoveInDateStr);
  const [checkOutDate, setCheckOutDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [liveRate] = useState(25450);

  useEffect(() => {
    if (isOpen && service) {
      const start = initialMoveInDate && initialMoveInDate >= minMoveInDateStr ? initialMoveInDate : minMoveInDateStr;
      setMoveInDate(start);
      const defaultSpanDays = allowsShortTerm ? Math.max(minLeaseDays, 2) : minLeaseMonths * 30;
      setCheckOutDate(addDaysStr(start, defaultSpanDays));
    }
  }, [isOpen, service?.id]);

  const pricing = useMemo(() => {
    if (!moveInDate || !checkOutDate) {
      return { valid: false, error: 'Vui lòng chọn ngày nhận nhà và ngày trả nhà trên lịch.', total: 0, days: 0 };
    }
    const [y1, m1, d1] = moveInDate.split('-').map(Number);
    const [y2, m2, d2] = checkOutDate.split('-').map(Number);
    const dt1 = new Date(y1, m1 - 1, d1);
    const dt2 = new Date(y2, m2 - 1, d2);
    const days = Math.round((dt2 - dt1) / (1000 * 3600 * 24));

    if (days <= 0) {
      return { valid: false, error: 'Ngày trả nhà phải sau ngày bắt đầu thuê ít nhất 1 ngày.', total: 0, days: 0 };
    }

    if (days < 30) {
      if (!allowsShortTerm || dailyPrice <= 0) {
        return {
          valid: false,
          error: `Căn hộ này không nhận thuê ngắn ngày dưới 30 ngày (tối thiểu ${minLeaseMonths} tháng = ${minLeaseMonths * 30} ngày).`,
          total: 0,
          days
        };
      }
      if (days < minLeaseDays) {
        return {
          valid: false,
          error: `Số ngày thuê ngắn hạn tối thiểu của căn hộ này là ${minLeaseDays} ngày.`,
          total: 0,
          days
        };
      }
      const total = days * dailyPrice;
      return {
        valid: true,
        mode: 'daily',
        days,
        total,
        formula: `${days} ngày × ${dailyPrice.toLocaleString('vi-VN')} ₫/ngày`
      };
    }

    const fullMonths = Math.floor(days / 30);
    const remDays = days % 30;
    if (!allowsShortTerm && fullMonths < minLeaseMonths) {
      return {
        valid: false,
        error: `Thời hạn thuê tối thiểu của căn hộ này là ${minLeaseMonths} tháng (${minLeaseMonths * 30} ngày).`,
        total: 0,
        days
      };
    }
    const effDaily = dailyPrice > 0 ? dailyPrice : Math.round(monthlyPrice / 30);
    const total = fullMonths * monthlyPrice + remDays * effDaily;
    const formula = remDays > 0
      ? `${fullMonths} tháng × ${monthlyPrice.toLocaleString('vi-VN')} ₫ + ${remDays} ngày lẻ × ${effDaily.toLocaleString('vi-VN')} ₫`
      : `${fullMonths} tháng × ${monthlyPrice.toLocaleString('vi-VN')} ₫/tháng`;
    return {
      valid: true,
      mode: 'monthly',
      days,
      fullMonths,
      remDays,
      total,
      formula
    };
  }, [moveInDate, checkOutDate, allowsShortTerm, dailyPrice, monthlyPrice, minLeaseDays, minLeaseMonths]);

  if (!isOpen || !service) return null;

  const totalAmount = pricing.total || 0;
  const totalUSD = (totalAmount / (liveRate || 25450)).toFixed(2);

  const applyQuickDuration = (daysCount) => {
    const base = moveInDate || minMoveInDateStr;
    setCheckOutDate(addDaysStr(base, daysCount));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để đặt thuê nhà.');
      return;
    }
    if (!pricing.valid) {
      toast.error(pricing.error);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        booking_type: 'house_deposit',
        service_id: service.id,
        move_in_date: moveInDate,
        check_out_date: checkOutDate,
        lease_duration_months: Math.max(1, Math.floor(pricing.days / 30) || 1),
        contact_request_id: contactRequestId,
        ...(appliedVoucher?.code ? { voucher_code: appliedVoucher.code } : {})
      };

      const res = await createBooking(payload);
      const createdBooking = res?.data || res;
      toast.success('Đã giữ chỗ căn hộ trong 15 phút! Vui lòng thanh toán qua Thẻ Visa / Mastercard.');
      onClose();
      if (onOpenPaymentModal) {
        onOpenPaymentModal(createdBooking);
      } else if (onSuccess) {
        onSuccess(createdBooking);
      }
    } catch (err) {
      const errMsg = err?.response?.data?.message ||
        (err?.response?.data?.errors && Object.values(err.response.data.errors)[0]) ||
        'Không thể đặt thuê nhà lúc này.';
      toast.error(Array.isArray(errMsg) ? errMsg[0] : errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const quickButtons = allowsShortTerm
    ? [
        { label: '1 ngày', days: 1 },
        { label: '2 ngày', days: 2 },
        { label: '3 ngày', days: 3 },
        { label: '7 ngày', days: 7 },
        { label: '1 tháng', days: 30 },
        { label: '3 tháng', days: 90 },
      ]
    : [
        { label: `${minLeaseMonths} tháng`, days: minLeaseMonths * 30 },
        { label: '3 tháng', days: 90 },
        { label: '6 tháng', days: 180 },
        { label: '12 tháng', days: 360 },
      ];

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
    }}>
      <div style={{
        background: '#fff', borderRadius: '20px', width: '100%', maxWidth: '580px',
        maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px', borderBottom: '1px solid #f1f5f9',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          position: 'sticky', top: 0, background: '#fff', zIndex: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '10px',
              background: '#ecfdf5', color: '#059669',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                {t('booking_modals.house_title', 'Đặt Thuê Nhà / Căn Hộ (Ngắn Ngày & Dài Hạn)')}
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {tr(service.title)} • {t('booking_modals.handover_time', 'Giờ nhận nhà')}: {handoverTimeStr}
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px 24px 24px' }}>
          {/* Bảng niêm yết đơn giá Ngày & Tháng của Chủ nhà */}
          <div style={{
            display: 'grid', gridTemplateColumns: allowsShortTerm ? '1fr 1fr' : '1fr',
            gap: '10px', marginBottom: '16px'
          }}>
            {allowsShortTerm && dailyPrice > 0 && (
              <div style={{
                padding: '12px 14px', borderRadius: '12px',
                background: '#f0fdf4', border: '1px solid #bbf7d0'
              }}>
                <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 700 }}>ĐƠN GIÁ THUÊ NGẮN NGÀY</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#15803d', marginTop: '2px' }}>
                  {dailyPrice.toLocaleString('vi-VN')} ₫ / ngày
                </div>
                <div style={{ fontSize: '0.72rem', color: '#166534' }}>Tối thiểu từ {minLeaseDays} ngày (dưới 30 ngày)</div>
              </div>
            )}
            <div style={{
              padding: '12px 14px', borderRadius: '12px',
              background: '#eff6ff', border: '1px solid #bfdbfe'
            }}>
              <div style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: 700 }}>ĐƠN GIÁ THUÊ THEO THÁNG</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1d4ed8', marginTop: '2px' }}>
                {monthlyPrice.toLocaleString('vi-VN')} ₫ / tháng
              </div>
              <div style={{ fontSize: '0.72rem', color: '#1e40af' }}>
                Áp dụng từ 30 ngày trở lên {!allowsShortTerm && `(Tối thiểu ${minLeaseMonths} tháng)`}
              </div>
            </div>
          </div>

          {/* Chọn ngày bắt đầu & kết thúc trên lịch */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '10px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                <Calendar size={15} color="#2563eb" /> Ngày bắt đầu thuê
              </label>
              <input
                type="date"
                min={minMoveInDateStr}
                value={moveInDate}
                onChange={(e) => {
                  const newStart = e.target.value;
                  setMoveInDate(newStart);
                  if (checkOutDate && checkOutDate <= newStart) {
                    setCheckOutDate(addDaysStr(newStart, allowsShortTerm ? minLeaseDays : minLeaseMonths * 30));
                  }
                }}
                required
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '10px',
                  border: '1px solid #cbd5e1', fontSize: '0.92rem', fontWeight: 600
                }}
              />
            </div>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                <Calendar size={15} color="#059669" /> Ngày kết thúc thuê
              </label>
              <input
                type="date"
                min={moveInDate ? addDaysStr(moveInDate, 1) : tomorrowStr}
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                required
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '10px',
                  border: '1px solid #cbd5e1', fontSize: '0.92rem', fontWeight: 600
                }}
              />
            </div>
          </div>

          {/* Gợi ý chọn nhanh thời lượng */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
            {quickButtons.map((btn) => (
              <button
                key={btn.days}
                type="button"
                onClick={() => applyQuickDuration(btn.days)}
                style={{
                  padding: '5px 11px', borderRadius: '20px', fontSize: '0.76rem', fontWeight: 700,
                  border: pricing.days === btn.days ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                  background: pricing.days === btn.days ? '#eff6ff' : '#f8fafc',
                  color: pricing.days === btn.days ? '#1d4ed8' : '#475569',
                  cursor: 'pointer'
                }}
              >
                + {btn.label}
              </button>
            ))}
          </div>

          {/* Hộp tính tiền tự động */}
          <div style={{
            padding: '14px 16px', borderRadius: '12px', marginBottom: '16px',
            background: pricing.valid ? '#f8fafc' : '#fef2f2',
            border: pricing.valid ? '1px solid #e2e8f0' : '1px solid #fecaca'
          }}>
            {pricing.valid ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
                  <span style={{ color: '#64748b' }}>Tổng thời gian lưu trú:</span>
                  <strong style={{ color: '#0f172a' }}>
                    {pricing.days} ngày ({pricing.mode === 'daily' ? 'Tính theo ngày' : 'Tính theo tháng'})
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '8px' }}>
                  <span style={{ color: '#64748b' }}>Cách tính chi tiết:</span>
                  <span style={{ fontWeight: 600, color: '#334155' }}>{pricing.formula}</span>
                </div>
                <VoucherApplyBox
                  serviceId={service.id}
                  bookingType="house_deposit"
                  originalAmount={totalAmount}
                  appliedVoucher={appliedVoucher}
                  onVoucherChange={setAppliedVoucher}
                />
                <div style={{
                  borderTop: '1px dashed #cbd5e1', paddingTop: '8px',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'
                }}>
                  <span style={{ fontWeight: 800, color: '#0f172a' }}>Tổng thanh toán Escrow:</span>
                  <div style={{ textAlign: 'right' }}>
                    {appliedVoucher && (
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                        {totalAmount.toLocaleString('vi-VN')} ₫
                      </div>
                    )}
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                      {(appliedVoucher ? appliedVoucher.final_amount : totalAmount).toLocaleString('vi-VN')} ₫
                    </span>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>≈ ${((appliedVoucher ? appliedVoucher.final_amount : totalAmount) / 25400).toFixed(2)} USD</div>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#dc2626', fontSize: '0.84rem', fontWeight: 600 }}>
                <Info size={16} /> <span>{pricing.error}</span>
              </div>
            )}
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '10px 12px', borderRadius: '10px',
            background: '#eff6ff', border: '1px solid #bfdbfe',
            fontSize: '0.8rem', color: '#1e40af', marginBottom: '14px'
          }}>
            <CreditCard size={16} style={{ flexShrink: 0 }} />
            <span>Bước tiếp theo sẽ mở cổng thanh toán <strong>Thẻ Visa / Mastercard (Stripe)</strong> — giữ chỗ trong <strong>15 phút</strong>.</span>
          </div>

          <button
            type="submit"
            disabled={submitting || !pricing.valid}
            style={{
              width: '100%', padding: '13px', borderRadius: '12px', border: 'none',
              background: !pricing.valid ? '#94a3b8' : 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              color: '#fff', fontWeight: 800, fontSize: '0.95rem',
              cursor: submitting || !pricing.valid ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
            }}
          >
            <Lock size={17} />
            {submitting
              ? t('booking_modals.creating_hold', 'Đang tạo đơn giữ chỗ...')
              : `${t('booking_modals.continue_payment', 'Tiếp tục thanh toán')} (${totalAmount.toLocaleString('vi-VN')} ₫)`}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
