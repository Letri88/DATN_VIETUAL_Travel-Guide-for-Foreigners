import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  X,
  ShieldCheck,
  Zap,
  Lock
} from 'lucide-react';
import { depositToWallet } from '../api/wallet';

export default function WalletDepositModal({ isOpen, onClose, liveRate = 25450, onSuccess }) {
  const [amount, setAmount] = useState(500000);
  const [customAmount, setCustomAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState(null);

  // Stripe Visa / Mastercard form state
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExp, setCardExp] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('123');

  const presetAmounts = [200000, 500000, 1000000, 2000000, 5000000];

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setSuccessData(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentAmount = customAmount ? Number(customAmount) : amount;
  const currentAmountUSD = (currentAmount / (liveRate || 25450)).toFixed(2);

  const handleSelectPreset = (val) => {
    setAmount(val);
    setCustomAmount('');
  };

  const handleCustomChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    setCustomAmount(val);
  };

  const formatCardInput = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentAmount || currentAmount < 10000) {
      setErrorMsg('Số tiền nạp tối thiểu là 10.000 ₫');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const payload = {
        amount: currentAmount,
        channel: 'stripe_card',
        card_number: cardNumber,
        card_exp: cardExp,
        card_cvc: cardCvc
      };
      const res = await depositToWallet(payload);
      setSuccessData({
        type: 'stripe',
        message: res.message || 'Nạp tiền qua Thẻ quốc tế Mastercard / Visa thành công!',
        deposit: res.data
      });
      if (onSuccess) onSuccess();
    } catch (err) {
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi xác thực thẻ quốc tế.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(6px)',
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--bg-surface, #ffffff)',
          color: 'var(--text-primary, #1e293b)',
          borderRadius: '16px',
          maxWidth: '520px',
          width: '100%',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid rgba(226, 232, 240, 0.8)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.2rem 1.5rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.06) 0%, rgba(20, 184, 166, 0.06) 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'var(--primary, #2563eb)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Zap size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800 }}>
                Nạp tiền Ví qua Thẻ Visa / Mastercard
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>
                Cộng số dư tức thì • 1 USD ≈ {Number(liveRate).toLocaleString('vi-VN')} ₫
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-secondary, #64748b)',
              padding: '0.35rem',
              borderRadius: '8px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto' }}>
          {successData ? (
            <div style={{ textAlign: 'center', padding: '1rem 0' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#dcfce7',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                }}
              >
                <CheckCircle2 size={36} />
              </div>
              <h4 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.5rem', color: '#166534' }}>
                Nạp tiền thành công!
              </h4>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary, #64748b)', marginBottom: '1.25rem' }}>
                {successData.message}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.75rem', fontWeight: 700 }}
              >
                Hoàn tất
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {errorMsg && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '10px 12px', borderRadius: '8px',
                  background: '#fef2f2', color: '#dc2626', fontSize: '0.84rem', marginBottom: '1rem'
                }}>
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Chọn mệnh giá nạp nhanh (VND)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '0.9rem' }}>
                {presetAmounts.map((val) => {
                  const selected = !customAmount && amount === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleSelectPreset(val)}
                      style={{
                        padding: '0.6rem',
                        borderRadius: '8px',
                        border: selected ? '2px solid #2563eb' : '1px solid #cbd5e1',
                        background: selected ? '#eff6ff' : '#fff',
                        color: selected ? '#1d4ed8' : '#334155',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      {val.toLocaleString('vi-VN')} ₫
                    </button>
                  );
                })}
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Hoặc nhập số tiền tùy chọn (VND)
                </label>
                <input
                  type="text"
                  value={customAmount ? Number(customAmount).toLocaleString('vi-VN') : ''}
                  onChange={handleCustomChange}
                  placeholder="Ví dụ: 1,500,000"
                  style={{
                    width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px',
                    border: '1px solid #cbd5e1', fontSize: '0.95rem', fontWeight: 700
                  }}
                />
                <div style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 600, marginTop: '4px' }}>
                  Số tiền thanh toán: {currentAmount.toLocaleString('vi-VN')} ₫ (≈ ${currentAmountUSD} USD)
                </div>
              </div>

              <div style={{
                background: '#f8fafc', border: '1px solid #e2e8f0',
                borderRadius: '12px', padding: '1rem', marginBottom: '1rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                  <span style={{ fontSize: '0.83rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CreditCard size={16} color="#2563eb" /> Thẻ quốc tế Mastercard / Visa (Stripe)
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setCardNumber('4242 4242 4242 4242')}
                      style={{
                        fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px',
                        border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700
                      }}
                    >
                      Visa mẫu
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardNumber('5555 5555 5555 4444')}
                      style={{
                        fontSize: '0.7rem', padding: '2px 7px', borderRadius: '5px',
                        border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontWeight: 700
                      }}
                    >
                      Mastercard mẫu
                    </button>
                  </div>
                </div>

                <div style={{ marginBottom: '0.65rem' }}>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                    placeholder="4242 4242 4242 4242"
                    required
                    style={{
                      width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px',
                      border: '1px solid #cbd5e1', fontFamily: 'monospace', fontSize: '0.95rem', fontWeight: 700
                    }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <input
                    type="text"
                    value={cardExp}
                    onChange={(e) => setCardExp(e.target.value)}
                    placeholder="MM/YY"
                    required
                    style={{
                      width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px',
                      border: '1px solid #cbd5e1', fontFamily: 'monospace', fontSize: '0.9rem'
                    }}
                  />
                  <input
                    type="password"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVC"
                    required
                    style={{
                      width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px',
                      border: '1px solid #cbd5e1', fontFamily: 'monospace', fontSize: '0.9rem'
                    }}
                  />
                </div>
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                fontSize: '0.76rem', color: '#475569', marginBottom: '1rem'
              }}>
                <ShieldCheck size={16} color="#059669" />
                <span>Xác thực thẻ tức thì qua Stripe — không còn tình trạng treo lệnh chờ đối soát VietQR.</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '0.8rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <Lock size={16} />
                {loading ? 'Đang kết nối cổng thẻ Stripe...' : `Nạp ngay ${currentAmount.toLocaleString('vi-VN')} ₫ (~$${currentAmountUSD})`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
