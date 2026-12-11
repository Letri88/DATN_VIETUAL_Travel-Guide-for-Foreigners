import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ShieldCheck, CreditCard, CheckCircle2,
  RefreshCw, Sparkles, Lock, Clock, AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { getBookingDetail, payBookingWithStripe } from '../api/bookings';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

function detectCardBrand(digits) {
  if (!digits) return 'UNKNOWN';
  if (digits.startsWith('4')) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'MASTERCARD';
  if (/^3[47]/.test(digits)) return 'AMEX';
  return 'CARD';
}

function CardBrandLogo({ brand }) {
  if (brand === 'VISA') {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        padding: '2px 7px', borderRadius: '4px',
        backgroundColor: '#1a1f71', color: '#ffffff',
        fontSize: '0.72rem', fontWeight: 900, letterSpacing: '0.8px', fontStyle: 'italic'
      }}>
        VISA
      </span>
    );
  }
  if (brand === 'MASTERCARD') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        <span style={{ position: 'relative', display: 'inline-flex', width: '24px', height: '15px' }}>
          <span style={{ width: '15px', height: '15px', borderRadius: '50%', backgroundColor: '#eb001b', position: 'absolute', left: 0 }} />
          <span style={{ width: '15px', height: '15px', borderRadius: '50%', backgroundColor: '#f79e1b', opacity: 0.9, position: 'absolute', right: 0 }} />
        </span>
        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#334155' }}>Mastercard</span>
      </span>
    );
  }
  if (brand === 'AMEX') {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        padding: '2px 6px', borderRadius: '4px',
        backgroundColor: '#2e77bc', color: '#ffffff',
        fontSize: '0.68rem', fontWeight: 800
      }}>
        AMEX
      </span>
    );
  }
  return <CreditCard size={18} style={{ color: '#94a3b8' }} />;
}

export default function BookingPaymentModal({
  isOpen,
  onClose,
  paymentData: initialPaymentData,
  booking,
  onPaymentConfirmed
}) {
  const { t } = useTranslation();
  const [bookingInfo, setBookingInfo] = useState(booking || initialPaymentData || null);
  const [loading, setLoading] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [liveRate] = useState(25450);
  const [paying, setPaying] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // Thông tin Thẻ quốc tế Mastercard / Visa (Stripe)
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('123');
  const [cardHolder, setCardHolder] = useState('FOREIGNER GUEST');

  useEffect(() => {
    if (!isOpen) {
      setIsConfirmed(false);
      return;
    }

    const targetId = booking?.id || initialPaymentData?.booking_id || initialPaymentData?.id;
    if (booking) {
      setBookingInfo(booking);
    } else if (initialPaymentData) {
      setBookingInfo(initialPaymentData);
    }

    if (targetId) {
      setLoading(true);
      getBookingDetail(targetId)
        .then((res) => {
          const data = res?.data || res;
          if (data) {
            setBookingInfo(data);
            if (data.status === 'confirmed' || data.status === 'completed') {
              setIsConfirmed(true);
            }
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [isOpen, initialPaymentData, booking]);

  // Đồng hồ đếm ngược 1 giây/lần khi popup đang mở
  useEffect(() => {
    if (!isOpen || isConfirmed) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOpen, isConfirmed]);

  const expiresAtMs = useMemo(() => {
    if (bookingInfo?.payment_expires_at) {
      const parsed = Date.parse(bookingInfo.payment_expires_at);
      if (!Number.isNaN(parsed)) return parsed;
    }
    if (bookingInfo?.booked_at) {
      const bookedParsed = Date.parse(bookingInfo.booked_at);
      if (!Number.isNaN(bookedParsed)) return bookedParsed + 15 * 60 * 1000;
    }
    return null;
  }, [bookingInfo?.payment_expires_at, bookingInfo?.booked_at]);

  const remainingSec = expiresAtMs !== null ? Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000)) : 15 * 60;
  const isHoldExpired = expiresAtMs !== null && remainingSec <= 0;
  const isUrgent = remainingSec > 0 && remainingSec < 180;
  const mmStr = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ssStr = String(remainingSec % 60).padStart(2, '0');

  const serviceTitle = bookingInfo?.tour_title || bookingInfo?.service_title || initialPaymentData?.tour_title || '';
  const { tr } = useAutoTranslate(isOpen && serviceTitle ? [serviceTitle] : []);

  if (!isOpen) return null;

  const targetId = bookingInfo?.id || bookingInfo?.booking_id || booking?.id || initialPaymentData?.booking_id;
  const bookingAmount = Number(bookingInfo?.total_amount ?? booking?.total_amount ?? initialPaymentData?.total_amount ?? 0);
  const formattedAmount = bookingAmount.toLocaleString('vi-VN') + ' ₫';
  const bookingAmountUSD = (bookingAmount / (liveRate || 25450)).toFixed(2);

  const cleanedDigits = cardNumber.replace(/\D/g, '');
  const detectedBrand = detectCardBrand(cleanedDigits);

  const formatCardInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const handlePayWithStripe = async (e) => {
    e.preventDefault();
    if (!targetId) return;
    if (isHoldExpired) {
      toast.error('Đơn giữ chỗ đã hết hạn 15 phút. Vui lòng đặt lại đơn mới.');
      return;
    }
    if (cleanedDigits.length < 12) {
      toast.error('Vui lòng nhập số thẻ Mastercard / Visa hợp lệ (12-16 chữ số).');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(cardExp.trim())) {
      toast.error('Ngày hết hạn thẻ phải theo định dạng MM/YY (ví dụ: 12/28).');
      return;
    }
    if (cardCvc.trim().length < 3) {
      toast.error('Vui lòng nhập mã bảo mật CVC/CVV (3-4 chữ số).');
      return;
    }

    setPaying(true);
    try {
      const res = await payBookingWithStripe(targetId, {
        card_number: cardNumber,
        card_exp: cardExp,
        card_cvc: cardCvc
      });
      toast.success(res?.message || 'Thanh toán qua Thẻ quốc tế thành công!');
      setIsConfirmed(true);
      if (onPaymentConfirmed) onPaymentConfirmed();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thanh toán thẻ thất bại. Vui lòng kiểm tra lại thông tin thẻ.');
    } finally {
      setPaying(false);
    }
  };

  return createPortal(
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '500px',
        maxHeight: '92vh',
        overflowY: 'auto',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)'
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          padding: '18px 22px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #1d4ed8, #0f172a)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <CreditCard size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                {t('payment_modal.title', 'Thanh toán Thẻ Visa / Mastercard')}
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {t('payment_modal.order_prefix', 'Đơn')} #{targetId}{serviceTitle ? ` • ${tr(serviceTitle)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#f8fafc',
              border: 'none',
              borderRadius: '50%',
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748b'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '56px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#2563eb' }} />
            {t('payment_modal.loading', 'Đang tải thông tin thanh toán đơn hàng...')}
          </div>
        ) : isConfirmed ? (
          <div style={{ padding: '36px 28px', textAlign: 'center' }}>
            <div style={{
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              backgroundColor: '#ecfdf5',
              border: '3px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              color: '#059669'
            }}>
              <CheckCircle2 size={44} />
            </div>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              backgroundColor: '#dcfce7', color: '#15803d',
              padding: '4px 14px', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, marginBottom: '10px'
            }}>
              <Sparkles size={14} /> {t('payment_modal.instant_confirmed', 'ĐÃ XÁC NHẬN THANH TOÁN TỨC THÌ')}
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
              {t('payment_modal.success_title', 'Thanh toán thành công!')}
            </h3>
            <p style={{ margin: '10px auto 22px', fontSize: '0.92rem', color: '#475569', lineHeight: 1.6 }}>
              {t('payment_modal.success_desc', 'Khoản tiền {{amount}} (~${{usd}} USD) của đơn #{{id}} đã được ghi nhận vào Quỹ bảo lãnh Escrow Sàn Vietual.', { amount: formattedAmount, usd: bookingAmountUSD, id: targetId })}
            </p>
            <button
              type="button"
              onClick={onClose}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: 'pointer'
              }}
            >
              {t('payment_modal.done_view_trips', 'Hoàn tất & Xem chuyến đi')}
            </button>
          </div>
        ) : (
          <div style={{ padding: '18px 22px 22px' }}>
            {/* Reservation Hold Countdown Banner */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: '10px',
              marginBottom: '14px',
              backgroundColor: isHoldExpired ? '#fef2f2' : isUrgent ? '#fff7ed' : '#f0fdf4',
              border: `1px solid ${isHoldExpired ? '#fecaca' : isUrgent ? '#fed7aa' : '#bbf7d0'}`,
              color: isHoldExpired ? '#dc2626' : isUrgent ? '#c2410c' : '#15803d',
              fontSize: '0.82rem',
              fontWeight: 700
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {isHoldExpired ? <AlertTriangle size={16} /> : <Clock size={16} />}
                {isHoldExpired
                  ? t('payment_modal.hold_expired', 'Đơn giữ chỗ đã hết thời gian (15 phút). Vui lòng đặt lại.')
                  : t('payment_modal.hold_remaining', 'Thời gian giữ chỗ còn lại (chuẩn thanh toán thẻ)')}
              </span>
              {!isHoldExpired && (
                <span style={{
                  fontFamily: 'monospace',
                  fontSize: '0.95rem',
                  fontWeight: 900,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  backgroundColor: isUrgent ? '#ffedd5' : '#dcfce7'
                }}>
                  {mmStr}:{ssStr}
                </span>
              )}
            </div>

            {/* Amount Summary */}
            <div style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#fff',
              borderRadius: '14px',
              padding: '15px 18px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{t('payment_modal.escrow_total', 'Tổng thanh toán bảo lãnh')}</div>
                <div style={{ fontSize: '1.42rem', fontWeight: 800, marginTop: '2px' }}>{formattedAmount}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{t('payment_modal.stripe_usd', 'Quy đổi Stripe USD')}</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#93c5fd' }}>≈ ${bookingAmountUSD} USD</div>
              </div>
            </div>

            <form onSubmit={handlePayWithStripe}>
              {/* Header + Accepted Card Logos + Quick Test Chips */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#1e293b' }}>{t('payment_modal.card_info', 'Thông tin thẻ')}</span>
                  <CardBrandLogo brand="VISA" />
                  <CardBrandLogo brand="MASTERCARD" />
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setCardNumber('4242 4242 4242 4242')}
                    style={{
                      fontSize: '0.71rem', padding: '3px 8px', borderRadius: '6px',
                      border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    {t('payment_modal.sample_visa', 'Mẫu Visa')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardNumber('5555 5555 5555 4444')}
                    style={{
                      fontSize: '0.71rem', padding: '3px 8px', borderRadius: '6px',
                      border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontWeight: 700
                    }}
                  >
                    {t('payment_modal.sample_mastercard', 'Mẫu Mastercard')}
                  </button>
                </div>
              </div>

              {/* Stripe-style Grouped Card Element */}
              <div style={{
                border: '1.5px solid #cbd5e1',
                borderRadius: '12px',
                overflow: 'hidden',
                backgroundColor: '#ffffff',
                marginBottom: '12px',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)'
              }}>
                {/* Row 1: Card Number + Live Brand Badge */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '11px 14px',
                  borderBottom: '1px solid #e2e8f0',
                  gap: '10px'
                }}>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                    placeholder="1234 1234 1234 1234"
                    required
                    disabled={isHoldExpired || paying}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      fontSize: '0.96rem',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      color: '#0f172a',
                      backgroundColor: 'transparent'
                    }}
                  />
                  <CardBrandLogo brand={detectedBrand} />
                </div>

                {/* Row 2: Expiry MM/YY | CVC */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                  <input
                    type="text"
                    value={cardExp}
                    onChange={(e) => setCardExp(formatExpInput(e.target.value))}
                    placeholder="MM / YY"
                    required
                    disabled={isHoldExpired || paying}
                    style={{
                      padding: '11px 14px',
                      border: 'none',
                      borderRight: '1px solid #e2e8f0',
                      outline: 'none',
                      fontSize: '0.92rem',
                      fontFamily: 'monospace',
                      fontWeight: 600,
                      color: '#0f172a',
                      backgroundColor: 'transparent'
                    }}
                  />
                  <input
                    type="password"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVC"
                    required
                    disabled={isHoldExpired || paying}
                    style={{
                      padding: '11px 14px',
                      border: 'none',
                      outline: 'none',
                      fontSize: '0.92rem',
                      fontFamily: 'monospace',
                      fontWeight: 600,
                      color: '#0f172a',
                      backgroundColor: 'transparent'
                    }}
                  />
                </div>
              </div>

              {/* Cardholder Name */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '5px' }}>
                  {t('payment_modal.cardholder_name', 'Tên chủ thẻ (In trên thẻ)')}
                </label>
                <input
                  type="text"
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                  placeholder="NGUYEN VAN A"
                  required
                  disabled={isHoldExpired || paying}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    color: '#0f172a',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Security Notice */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                fontSize: '0.77rem', color: '#475569', marginBottom: '14px',
                background: '#f8fafc', border: '1px solid #e2e8f0', padding: '10px 12px', borderRadius: '10px'
              }}>
                <ShieldCheck size={18} style={{ color: '#2563eb', flexShrink: 0 }} />
                <span>
                  {t('payment_modal.security_note', 'Bảo mật SSL 256-bit • Xác thực tức thì qua cổng quốc tế Stripe. Tiền được giữ an toàn trong Quỹ bảo lãnh Escrow Sàn.')}
                </span>
              </div>

              <button
                type="submit"
                disabled={paying || isHoldExpired}
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: '12px',
                  border: 'none',
                  background: isHoldExpired || paying ? '#94a3b8' : 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  cursor: paying || isHoldExpired ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: isHoldExpired || paying ? 'none' : '0 4px 14px rgba(37, 99, 235, 0.35)'
                }}
              >
                <Lock size={17} />
                {isHoldExpired
                  ? t('payment_modal.btn_expired', 'Đã hết thời gian giữ chỗ')
                  : paying
                  ? t('payment_modal.btn_processing', 'Đang xác thực thẻ Stripe...')
                  : t('payment_modal.btn_pay', 'Thanh toán {{amount}} (~${{usd}})', { amount: formattedAmount, usd: bookingAmountUSD })}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
