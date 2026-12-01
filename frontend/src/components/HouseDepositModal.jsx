import React, { useState, useEffect, useMemo } from 'react';
import {
  X, ShieldCheck, CreditCard, Wallet,
  Calendar, Lock, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { createHouseDepositWithWallet, createBookingWithStripe } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

export default function HouseDepositModal({
  isOpen,
  onClose,
  service,
  initialMoveInDate = '',
  contactRequestId = null,
  onOpenWalletDepositModal,
  onSuccess
}) {
  const { isAuthenticated } = useAuth();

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
  const [paymentMethod, setPaymentMethod] = useState('stripe_card'); // 'stripe_card' | 'wallet'
  const [submitting, setSubmitting] = useState(false);

  // Thẻ quốc tế Mastercard / Visa (Stripe)
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('123');

  // Ví cá nhân
  const [walletBalance, setWalletBalance] = useState(0);
  const [liveRate, setLiveRate] = useState(25450);

  useEffect(() => {
    if (isOpen && service) {
      const start = initialMoveInDate && initialMoveInDate >= minMoveInDateStr ? initialMoveInDate : minMoveInDateStr;
      setMoveInDate(start);
      const defaultSpanDays = allowsShortTerm ? Math.max(minLeaseDays, 2) : minLeaseMonths * 30;
      setCheckOutDate(addDaysStr(start, defaultSpanDays));
    }
  }, [isOpen, service?.id]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      getMyWalletBalance()
        .then((res) => {
          const bal = res?.data?.wallet_balance ?? res?.wallet_balance ?? 0;
          setWalletBalance(Number(bal));
          if (res?.data?.live_usd_vnd_rate) {
            setLiveRate(Number(res.data.live_usd_vnd_rate));
          }
        })
        .catch(() => {});
    }
  }, [isOpen, isAuthenticated]);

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
  const isWalletSufficient = walletBalance >= totalAmount;

  const formatCardInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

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
        contact_request_id: contactRequestId
      };

      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.error('Số dư Ví không đủ. Vui lòng nạp thêm hoặc chọn Thẻ Visa / Mastercard.');
          setSubmitting(false);
          return;
        }
        const res = await createHouseDepositWithWallet(payload);
        toast.success(res.message || 'Đặt thuê nhà thành công qua Ví Vietual!');
        onClose();
        if (onSuccess) onSuccess(res.data || res);
      } else {
        if (cardNumber.replace(/\s+/g, '').length < 12) {
          toast.error('Vui lòng nhập số thẻ Mastercard / Visa hợp lệ.');
          setSubmitting(false);
          return;
        }
        const res = await createBookingWithStripe({
          ...payload,
          card_number: cardNumber,
          card_exp: cardExp,
          card_cvc: cardCvc
        });
        toast.success(res.message || 'Thanh toán thuê nhà qua Thẻ quốc tế thành công!');
        onClose();
        if (onSuccess) onSuccess(res.data || res);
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

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1050,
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
                Đặt Thuê Nhà / Căn Hộ (Ngắn Ngày & Dài Hạn)
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {service.title} • Giờ nhận nhà tiêu chuẩn: {handoverTimeStr}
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
                <div style={{
                  borderTop: '1px dashed #cbd5e1', paddingTop: '8px',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'
                }}>
                  <span style={{ fontWeight: 800, color: '#0f172a' }}>Tổng thanh toán Escrow:</span>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                      {totalAmount.toLocaleString('vi-VN')} ₫
                    </span>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>≈ ${totalUSD} USD</div>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#dc2626', fontSize: '0.84rem', fontWeight: 600 }}>
                <Info size={16} /> <span>{pricing.error}</span>
              </div>
            )}
          </div>

          {/* Chọn phương thức thanh toán: Thẻ quốc tế Visa/Mastercard vs Ví Vietual */}
          <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>
            Phương thức thanh toán bảo lãnh (Không dùng VietQR để xác nhận tức thì)
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
            <button
              type="button"
              onClick={() => setPaymentMethod('stripe_card')}
              style={{
                padding: '11px', borderRadius: '10px', cursor: 'pointer',
                border: paymentMethod === 'stripe_card' ? '2px solid #2563eb' : '1px solid #cbd5e1',
                background: paymentMethod === 'stripe_card' ? '#eff6ff' : '#fff',
                color: paymentMethod === 'stripe_card' ? '#1d4ed8' : '#475569',
                fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
              }}
            >
              <CreditCard size={17} /> Thẻ Visa / Mastercard
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('wallet')}
              style={{
                padding: '11px', borderRadius: '10px', cursor: 'pointer',
                border: paymentMethod === 'wallet' ? '2px solid #059669' : '1px solid #cbd5e1',
                background: paymentMethod === 'wallet' ? '#ecfdf5' : '#fff',
                color: paymentMethod === 'wallet' ? '#047857' : '#475569',
                fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
              }}
            >
              <Wallet size={17} /> Ví Vietual ({walletBalance.toLocaleString('vi-VN')} ₫)
            </button>
          </div>

          {paymentMethod === 'stripe_card' ? (
            <div style={{
              padding: '12px 14px', borderRadius: '12px',
              background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>Nhập thẻ Mastercard / Visa</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={() => setCardNumber('4242 4242 4242 4242')} style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700 }}>Visa</button>
                  <button type="button" onClick={() => setCardNumber('5555 5555 5555 4444')} style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px', border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontWeight: 700 }}>Mastercard</button>
                </div>
              </div>
              <input
                type="text"
                value={cardNumber}
                onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                placeholder="4242 4242 4242 4242"
                required
                style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace', fontWeight: 700, marginBottom: '8px' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input
                  type="text"
                  value={cardExp}
                  onChange={(e) => setCardExp(e.target.value)}
                  placeholder="MM/YY"
                  required
                  style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}
                />
                <input
                  type="password"
                  value={cardCvc}
                  onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="CVC"
                  required
                  style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}
                />
              </div>
            </div>
          ) : !isWalletSufficient && pricing.valid ? (
            <div style={{ marginBottom: '14px', fontSize: '0.82rem', color: '#dc2626' }}>
              Số dư Ví không đủ.{' '}
              {onOpenWalletDepositModal && (
                <button
                  type="button"
                  onClick={onOpenWalletDepositModal}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Nạp thêm bằng Thẻ quốc tế
                </button>
              )}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting || !pricing.valid}
            style={{
              width: '100%', padding: '13px', borderRadius: '12px', border: 'none',
              background: !pricing.valid ? '#94a3b8' : 'linear-gradient(135deg, #059669, #047857)',
              color: '#fff', fontWeight: 800, fontSize: '0.95rem',
              cursor: submitting || !pricing.valid ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
            }}
          >
            <Lock size={17} />
            {submitting ? 'Đang xử lý thanh toán...' : `Xác nhận đặt nhà (${totalAmount.toLocaleString('vi-VN')} ₫)`}
          </button>
        </form>
      </div>
    </div>
  );
}
