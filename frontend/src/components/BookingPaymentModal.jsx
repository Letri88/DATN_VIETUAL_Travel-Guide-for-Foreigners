import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ShieldCheck, CreditCard, CheckCircle2,
  RefreshCw, Sparkles, Wallet, Plus, Lock
} from 'lucide-react';
import { toast } from 'sonner';
import { getBookingDetail, payBookingWithStripe } from '../api/bookings';
import { getMyWalletBalance, payBookingWithWallet } from '../api/wallet';
import WalletDepositModal from './WalletDepositModal';

export default function BookingPaymentModal({
  isOpen,
  onClose,
  paymentData: initialPaymentData,
  booking,
  onPaymentConfirmed
}) {
  const [bookingInfo, setBookingInfo] = useState(booking || initialPaymentData || null);
  const [loading, setLoading] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Phương thức thanh toán: 'stripe_card' | 'wallet'
  const [selectedMethod, setSelectedMethod] = useState('stripe_card');
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletBalanceUSD, setWalletBalanceUSD] = useState(0);
  const [liveRate, setLiveRate] = useState(25450);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [paying, setPaying] = useState(false);

  // Thông tin Thẻ quốc tế Mastercard / Visa (Stripe)
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('123');
  const [cardHolder, setCardHolder] = useState('FOREIGNER GUEST');

  const fetchWallet = async () => {
    try {
      const res = await getMyWalletBalance();
      if (res?.data) {
        const bal = Number(res.data.wallet_balance || 0);
        setWalletBalance(bal);
        setWalletBalanceUSD(Number(res.data.wallet_balance_usd || 0));
        setLiveRate(Number(res.data.live_usd_vnd_rate) || 25450);
      }
    } catch (err) {
      console.warn('Không thể tải số dư ví:', err);
    }
  };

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

    fetchWallet();
  }, [isOpen, initialPaymentData, booking]);

  if (!isOpen) return null;

  const targetId = bookingInfo?.id || bookingInfo?.booking_id || booking?.id || initialPaymentData?.booking_id;
  const bookingAmount = Number(bookingInfo?.total_amount ?? booking?.total_amount ?? initialPaymentData?.total_amount ?? 0);
  const formattedAmount = bookingAmount.toLocaleString('vi-VN') + ' ₫';
  const bookingAmountUSD = (bookingAmount / (liveRate || 25450)).toFixed(2);
  const hasEnoughBalance = walletBalance >= bookingAmount;
  const missingAmount = Math.max(0, bookingAmount - walletBalance);

  const handlePayWithStripe = async (e) => {
    e.preventDefault();
    if (!targetId) return;
    const cleaned = cardNumber.replace(/\s+/g, '');
    if (cleaned.length < 12) {
      toast.error('Vui lòng nhập số thẻ Mastercard / Visa hợp lệ (12-16 chữ số).');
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

  const handlePayWithWallet = async () => {
    if (!targetId) return;
    setPaying(true);
    try {
      await payBookingWithWallet(targetId);
      toast.success('Thanh toán bằng Ví Vietual thành công!');
      setIsConfirmed(true);
      if (onPaymentConfirmed) onPaymentConfirmed();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thanh toán bằng Ví thất bại.');
    } finally {
      setPaying(false);
    }
  };

  const formatCardInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  return createPortal(
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.72)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '600px',
        maxHeight: '92vh',
        overflowY: 'auto',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          backgroundColor: '#ffffff',
          zIndex: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#eff6ff',
              color: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <CreditCard size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                Thanh Toán Bảo Lãnh Quốc Tế (Escrow)
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Đơn đặt chỗ #{targetId} • Xác nhận tức thì qua Thẻ Visa / Mastercard hoặc Ví Vietual
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#f8fafc',
              border: 'none',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748b'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '56px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#2563eb' }} />
            Đang tải thông tin thanh toán đơn hàng...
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
              <Sparkles size={14} /> ĐÃ XÁC NHẬN THANH TOÁN TỨC THÌ
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
              Thanh toán thành công!
            </h3>
            <p style={{ margin: '10px auto 22px', fontSize: '0.92rem', color: '#475569', lineHeight: 1.6 }}>
              Khoản tiền <strong style={{ color: '#059669' }}>{formattedAmount}</strong> (~${bookingAmountUSD} USD) của đơn{' '}
              <strong>#{targetId}</strong> đã được ghi nhận vào Quỹ bảo lãnh Escrow Sàn Vietual.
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
              Hoàn tất & Xem chuyến đi
            </button>
          </div>
        ) : (
          <div style={{ padding: '20px 24px 24px' }}>
            {/* Amount Summary */}
            <div style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#fff',
              borderRadius: '14px',
              padding: '16px 20px',
              marginBottom: '18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Tổng số tiền thanh toán bảo lãnh</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '2px' }}>{formattedAmount}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Quy đổi quốc tế</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#93c5fd' }}>≈ ${bookingAmountUSD} USD</div>
              </div>
            </div>

            {/* Method Selector */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginBottom: '18px'
            }}>
              <button
                type="button"
                onClick={() => setSelectedMethod('stripe_card')}
                style={{
                  padding: '12px',
                  borderRadius: '12px',
                  border: selectedMethod === 'stripe_card' ? '2px solid #2563eb' : '1px solid #cbd5e1',
                  background: selectedMethod === 'stripe_card' ? '#eff6ff' : '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  color: selectedMethod === 'stripe_card' ? '#1d4ed8' : '#475569'
                }}
              >
                <CreditCard size={18} />
                <span>Thẻ Visa / Mastercard</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMethod('wallet')}
                style={{
                  padding: '12px',
                  borderRadius: '12px',
                  border: selectedMethod === 'wallet' ? '2px solid #059669' : '1px solid #cbd5e1',
                  background: selectedMethod === 'wallet' ? '#ecfdf5' : '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  color: selectedMethod === 'wallet' ? '#047857' : '#475569'
                }}
              >
                <Wallet size={18} />
                <span>Ví Vietual ({walletBalance.toLocaleString('vi-VN')} ₫)</span>
              </button>
            </div>

            {selectedMethod === 'stripe_card' ? (
              <form onSubmit={handlePayWithStripe}>
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '16px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1e293b' }}>
                      Thông tin Thẻ quốc tế (Visa / Mastercard)
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setCardNumber('4242 4242 4242 4242')}
                        style={{
                          fontSize: '0.72rem', padding: '3px 8px', borderRadius: '6px',
                          border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700
                        }}
                      >
                        Thẻ mẫu Visa
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardNumber('5555 5555 5555 4444')}
                        style={{
                          fontSize: '0.72rem', padding: '3px 8px', borderRadius: '6px',
                          border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontWeight: 700
                        }}
                      >
                        Thẻ mẫu Mastercard
                      </button>
                    </div>
                  </div>

                  <div style={{ marginBottom: '12px' }}>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      Số thẻ (Card Number)
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      required
                      style={{
                        width: '100%', padding: '10px 12px', borderRadius: '8px',
                        border: '1px solid #cbd5e1', fontSize: '0.95rem', fontFamily: 'monospace', fontWeight: 700
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.85fr 0.85fr', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Tên chủ thẻ
                      </label>
                      <input
                        type="text"
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                        placeholder="JOHN DOE"
                        style={{
                          width: '100%', padding: '10px 12px', borderRadius: '8px',
                          border: '1px solid #cbd5e1', fontSize: '0.88rem', fontWeight: 600
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Hết hạn (MM/YY)
                      </label>
                      <input
                        type="text"
                        value={cardExp}
                        onChange={(e) => setCardExp(e.target.value)}
                        placeholder="12/28"
                        required
                        style={{
                          width: '100%', padding: '10px 12px', borderRadius: '8px',
                          border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace'
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        CVC / CVV
                      </label>
                      <input
                        type="password"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="123"
                        required
                        style={{
                          width: '100%', padding: '10px 12px', borderRadius: '8px',
                          border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace'
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  fontSize: '0.78rem', color: '#475569', marginBottom: '16px',
                  background: '#eff6ff', padding: '10px 12px', borderRadius: '10px'
                }}>
                  <ShieldCheck size={18} style={{ color: '#2563eb', flexShrink: 0 }} />
                  <span>
                    Thanh toán qua cổng thẻ quốc tế Stripe tự động xác nhận hoàn tất ngay lập tức. Tiền được giữ an toàn trong Quỹ bảo lãnh Escrow Sàn.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={paying}
                  style={{
                    width: '100%',
                    padding: '13px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '0.95rem',
                    cursor: paying ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <Lock size={17} />
                  {paying ? 'Đang xác thực thẻ Stripe...' : `Thanh toán ${formattedAmount} (~$${bookingAmountUSD})`}
                </button>
              </form>
            ) : (
              <div>
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '16px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.9rem' }}>
                    <span style={{ color: '#64748b' }}>Số dư Ví hiện tại:</span>
                    <strong style={{ color: '#0f172a' }}>{walletBalance.toLocaleString('vi-VN')} ₫ (~${walletBalanceUSD.toFixed(2)})</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#64748b' }}>Số tiền cần thanh toán:</span>
                    <strong style={{ color: '#059669' }}>{formattedAmount}</strong>
                  </div>
                </div>

                {hasEnoughBalance ? (
                  <button
                    type="button"
                    disabled={paying}
                    onClick={handlePayWithWallet}
                    style={{
                      width: '100%',
                      padding: '13px',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #059669, #047857)',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      cursor: paying ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {paying ? 'Đang xử lý...' : `Xác nhận trừ Ví ${formattedAmount}`}
                  </button>
                ) : (
                  <div>
                    <p style={{ fontSize: '0.84rem', color: '#dc2626', marginBottom: '12px' }}>
                      Số dư Ví còn thiếu <strong>{missingAmount.toLocaleString('vi-VN')} ₫</strong>. Bạn có thể nạp thêm qua Thẻ Visa/Mastercard hoặc chuyển sang tab Thẻ để thanh toán trực tiếp.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsDepositModalOpen(true)}
                      style={{
                        width: '100%',
                        padding: '12px',
                        borderRadius: '12px',
                        border: 'none',
                        background: '#2563eb',
                        color: '#fff',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <Plus size={18} /> Nạp tiền vào Ví bằng Thẻ Visa / Mastercard
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <WalletDepositModal
        isOpen={isDepositModalOpen}
        onClose={() => setIsDepositModalOpen(false)}
        liveRate={liveRate}
        onSuccess={() => {
          setIsDepositModalOpen(false);
          fetchWallet();
        }}
      />
    </div>,
    document.body
  );
}
