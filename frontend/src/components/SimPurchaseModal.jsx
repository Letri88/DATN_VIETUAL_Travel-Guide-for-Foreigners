import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ShieldCheck, CreditCard, Wallet,
  AlertCircle, RefreshCw, Smartphone, Wifi, Calendar, Lock
} from 'lucide-react';
import { toast } from 'sonner';
import { createSimPurchaseWithWallet, createBookingWithStripe } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

const DURATION_OPTIONS = [
  { days: 3, label: '3 Ngày' },
  { days: 5, label: '5 Ngày', popular: true },
  { days: 7, label: '7 Ngày' },
  { days: 10, label: '10 Ngày' },
  { days: 15, label: '15 Ngày' },
  { days: 30, label: '30 Ngày' }
];

const DATA_PLAN_OPTIONS = [
  { id: '1gb', label: '1 GB / ngày', sub: 'Tốc độ cao 4G', pricePerDay: 25000 },
  { id: '2gb', label: '2 GB / ngày', sub: 'Khuyên dùng (Tối ưu)', pricePerDay: 35000, recommended: true },
  { id: '3gb', label: '3 GB / ngày', sub: 'Lướt web & Xem video', pricePerDay: 48000 },
  { id: '5gb', label: '5 GB / ngày', sub: 'Làm việc & Họp online', pricePerDay: 65000 },
  { id: 'unlimited', label: 'Không giới hạn Data', sub: 'Max Speed 4G/5G', pricePerDay: 85000 }
];

export default function SimPurchaseModal({
  isOpen,
  onClose,
  service,
  initialDate = '',
  contactRequestId = null,
  onOpenWalletDepositModal,
  onSuccess
}) {
  const { user, isAuthenticated } = useAuth();

  const extra = service?.extra_attributes || {};
  const isEsim = (extra.sim_type === 'esim') || (service?.title?.toLowerCase()?.includes('esim'));
  const telco = extra.telco || 'Viettel';
  const defaultDays = Number(extra.validity_days) || 5;

  const [selectedDays, setSelectedDays] = useState(defaultDays);
  const [selectedDataPlan, setSelectedDataPlan] = useState('2gb');
  const [quantity, setQuantity] = useState(1);
  const [activationDate, setActivationDate] = useState(initialDate || '');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [deliveryMethod, setDeliveryMethod] = useState(isEsim ? 'email_qr' : 'airport_pickup');
  const [selectedAirportCounter, setSelectedAirportCounter] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('stripe_card'); // 'stripe_card' | 'wallet'
  const [submitting, setSubmitting] = useState(false);

  // Thẻ quốc tế Mastercard / Visa (Stripe)
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('123');

  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialDate) setActivationDate(initialDate);
      else {
        const today = new Date().toISOString().split('T')[0];
        setActivationDate(today);
      }
      setSelectedDays(DURATION_OPTIONS.some((d) => d.days === defaultDays) ? defaultDays : 5);
      setSelectedDataPlan('2gb');
      setQuantity(1);

      const profile = user?.foreigner_profile;
      setCustomerName(profile?.full_name || user?.username || '');
      setCustomerEmail(user?.email || '');
      setCustomerPhone(profile?.phone_number || user?.phone || '');

      setDeliveryMethod(isEsim ? 'email_qr' : 'airport_pickup');
      if (extra.airport_counters && extra.airport_counters.length > 0) {
        setSelectedAirportCounter(extra.airport_counters[0]);
      } else {
        setSelectedAirportCounter('Quầy Sân bay Tân Sơn Nhất / Đà Nẵng (Ga đến Quốc tế)');
      }
      setShippingAddress('');
    }
  }, [isOpen, initialDate, isEsim, user, defaultDays]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      setLoadingBalance(true);
      getMyWalletBalance()
        .then((res) => {
          const bal = res?.data?.wallet_balance ?? res?.wallet_balance ?? res?.balance ?? 0;
          setWalletBalance(Number(bal));
        })
        .catch(() => {})
        .finally(() => setLoadingBalance(false));
    }
  }, [isOpen, isAuthenticated]);

  if (!isOpen || !service) return null;

  const currentPlan = DATA_PLAN_OPTIONS.find((p) => p.id === selectedDataPlan) || DATA_PLAN_OPTIONS[1];
  const safeQty = Math.max(1, parseInt(quantity, 10) || 1);
  const safeDays = Math.max(1, parseInt(selectedDays, 10) || 5);
  const discountFactor = safeDays >= 30 ? 0.75 : safeDays >= 15 ? 0.82 : safeDays >= 10 ? 0.88 : safeDays >= 7 ? 0.92 : 1.0;
  const singleSimPrice = Math.round((currentPlan.pricePerDay * safeDays * discountFactor) / 1000) * 1000;
  const totalAmount = singleSimPrice * safeQty;
  const isWalletSufficient = walletBalance >= totalAmount;
  const todayStr = new Date().toISOString().split('T')[0];

  const formatCardInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để tiến hành mua SIM.');
      return;
    }
    if (!customerName.trim()) {
      toast.error('Vui lòng nhập họ và tên người nhận SIM / eSIM.');
      return;
    }
    if (!customerEmail.trim()) {
      toast.error('Vui lòng nhập Email để nhận thông tin kích hoạt và hóa đơn.');
      return;
    }
    if (!activationDate) {
      toast.error('Vui lòng chọn ngày kích hoạt hoặc ngày nhận SIM.');
      return;
    }
    if (!isEsim && deliveryMethod === 'hotel_delivery' && !shippingAddress.trim()) {
      toast.error('Vui lòng nhập địa chỉ khách sạn hoặc địa chỉ nhận thẻ SIM.');
      return;
    }

    setSubmitting(true);
    try {
      const deliveryDetail = isEsim
        ? `eSIM Kỹ thuật số - Gửi mã QR qua Email: ${customerEmail.trim()}`
        : deliveryMethod === 'airport_pickup'
        ? `SIM Vật lý - Nhận tại Quầy sân bay: ${selectedAirportCounter}`
        : `SIM Vật lý - Giao tận nơi: ${shippingAddress.trim()}`;

      const packageDetail = [
        `[ĐƠN ĐĂNG KÝ GÓI CƯỚC SIM 4G DU LỊCH]`,
        `• Khách hàng: ${customerName.trim()} | SĐT: ${customerPhone.trim() || 'Chưa cung cấp'} | Email: ${customerEmail.trim()}`,
        `• Gói cước: ${safeDays} Ngày - Mức Data: ${currentPlan.label}`,
        `• Số lượng: ${safeQty} SIM (Đơn giá gói: ${singleSimPrice.toLocaleString('vi-VN')} ₫/SIM)`,
        `• Ngày kích hoạt: ${activationDate}`,
        `• Hình thức nhận: ${deliveryDetail}`
      ].join('\n');

      const payload = {
        service_id: service.id,
        booking_type: 'sim_purchase',
        move_in_date: activationDate,
        quantity: safeQty,
        contact_request_id: contactRequestId,
        special_requests: packageDetail
      };

      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.error('Số dư Ví sàn không đủ để thanh toán. Vui lòng nạp thêm hoặc chọn Thẻ Visa / Mastercard.');
          setSubmitting(false);
          return;
        }
        const res = await createSimPurchaseWithWallet(payload);
        toast.success(res?.message || 'Thanh toán mua SIM thành công qua Ví sàn!');
        onClose();
        if (onSuccess) onSuccess(res?.data);
      } else {
        if (cardNumber.replace(/\s+/g, '').length < 12) {
          toast.error('Vui lòng nhập số thẻ Mastercard / Visa hợp lệ (12-16 chữ số).');
          setSubmitting(false);
          return;
        }
        const res = await createBookingWithStripe({
          ...payload,
          card_number: cardNumber,
          card_exp: cardExp,
          card_cvc: cardCvc
        });
        toast.success(res?.message || 'Thanh toán mua SIM/eSIM qua Thẻ quốc tế thành công!');
        onClose();
        if (onSuccess) onSuccess(res?.data);
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tạo đơn mua SIM. Vui lòng thử lại.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      backgroundColor: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(5px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#fff', borderRadius: '20px', width: '100%', maxWidth: '640px',
        maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid #f1f5f9',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '10px',
              background: '#059669', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Smartphone size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                {isEsim ? 'Đăng Ký eSIM Du Lịch 4G' : 'Đăng Ký Thẻ SIM Du Lịch 4G'}
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {service.title} • Nhà mạng {telco}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '50%', width: '34px', height: '34px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 1. Số ngày sử dụng */}
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 800, color: '#1e293b', marginBottom: '8px' }}>
              <Calendar size={15} color="#059669" /> 1. Chọn thời gian sử dụng ({safeDays} Ngày)
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px' }}>
              {DURATION_OPTIONS.map((opt) => {
                const active = selectedDays === opt.days;
                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setSelectedDays(opt.days)}
                    style={{
                      padding: '8px 4px', borderRadius: '10px', cursor: 'pointer',
                      border: active ? '2px solid #059669' : '1px solid #cbd5e1',
                      backgroundColor: active ? '#059669' : '#fff',
                      color: active ? '#fff' : '#334155',
                      fontWeight: 700, fontSize: '0.78rem'
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Mức Data */}
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 800, color: '#1e293b', marginBottom: '8px' }}>
              <Wifi size={15} color="#2563eb" /> 2. Chọn mức dung lượng Data 4G/5G
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {DATA_PLAN_OPTIONS.map((plan) => {
                const active = selectedDataPlan === plan.id;
                const estPrice = Math.round((plan.pricePerDay * safeDays * discountFactor) / 1000) * 1000;
                return (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedDataPlan(plan.id)}
                    style={{
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      border: active ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      backgroundColor: active ? '#eff6ff' : '#fff',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>{plan.label}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{plan.sub}</div>
                    </div>
                    <strong style={{ fontSize: '0.8rem', color: '#2563eb' }}>{estPrice.toLocaleString('vi-VN')}đ</strong>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Ngày kích hoạt & Số lượng & Thông tin nhận */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Ngày kích hoạt / Nhận SIM *
              </label>
              <input
                type="date"
                min={todayStr}
                value={activationDate}
                onChange={(e) => setActivationDate(e.target.value)}
                required
                style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Số lượng SIM *
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={safeQty}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', fontWeight: 700 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Họ và tên người nhận *
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
                style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Email nhận mã QR / Hóa đơn *
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                required
                style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
              />
            </div>
          </div>

          {/* 4. Phương thức thanh toán */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, color: '#1e293b', marginBottom: '8px' }}>
              Phương thức thanh toán bảo lãnh (Escrow)
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
              <button
                type="button"
                onClick={() => setPaymentMethod('stripe_card')}
                style={{
                  padding: '11px', borderRadius: '10px', cursor: 'pointer',
                  border: paymentMethod === 'stripe_card' ? '2px solid #2563eb' : '1px solid #cbd5e1',
                  background: paymentMethod === 'stripe_card' ? '#eff6ff' : '#fff',
                  color: paymentMethod === 'stripe_card' ? '#1d4ed8' : '#475569',
                  fontWeight: 700, fontSize: '0.84rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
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
                  fontWeight: 700, fontSize: '0.84rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <Wallet size={17} /> Ví ({loadingBalance ? '...' : `${walletBalance.toLocaleString('vi-VN')}₫`})
              </button>
            </div>

            {paymentMethod === 'stripe_card' ? (
              <div style={{ padding: '12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Thông tin thẻ Mastercard / Visa (Stripe)</span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" onClick={() => setCardNumber('4242 4242 4242 4242')} style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700 }}>Visa</button>
                    <button type="button" onClick={() => setCardNumber('5555 5555 5555 4444')} style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px', border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontWeight: 700 }}>Mastercard</button>
                  </div>
                </div>
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                  required
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace', fontWeight: 700, marginBottom: '8px' }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input type="text" value={cardExp} onChange={(e) => setCardExp(e.target.value)} placeholder="MM/YY" required style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }} />
                  <input type="password" value={cardCvc} onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="CVC" required style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }} />
                </div>
              </div>
            ) : !isWalletSufficient && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: '8px', background: '#fef2f2', color: '#dc2626', fontSize: '0.8rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <AlertCircle size={15} /> Thiếu {(totalAmount - walletBalance).toLocaleString('vi-VN')} ₫
                </span>
                {onOpenWalletDepositModal && (
                  <button type="button" onClick={onOpenWalletDepositModal} style={{ padding: '4px 10px', borderRadius: '6px', background: '#dc2626', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}>
                    Nạp Ví ngay
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tóm tắt */}
          <div style={{ padding: '12px 14px', borderRadius: '10px', background: '#f8fafc', border: '1px dashed #cbd5e1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Gói {safeDays} ngày • {currentPlan.label} (x{safeQty} SIM)</div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                <ShieldCheck size={14} color="#059669" /> Bảo lãnh hoàn tiền Escrow
              </div>
            </div>
            <strong style={{ fontSize: '1.25rem', color: '#059669', fontWeight: 800 }}>
              {totalAmount.toLocaleString('vi-VN')} ₫
            </strong>
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} disabled={submitting} style={{ padding: '11px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, cursor: 'pointer', color: '#475569' }}>
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || (paymentMethod === 'wallet' && !isWalletSufficient)}
              style={{
                flex: 1, padding: '12px 20px', borderRadius: '10px', border: 'none',
                background: submitting ? '#94a3b8' : 'linear-gradient(135deg, #059669, #047857)',
                color: '#fff', fontWeight: 800, fontSize: '0.95rem', cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}
            >
              {submitting ? <RefreshCw size={17} className="animate-spin" /> : <Lock size={17} />}
              {submitting ? 'Đang xử lý...' : `Thanh toán ngay (${totalAmount.toLocaleString('vi-VN')} ₫)`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
