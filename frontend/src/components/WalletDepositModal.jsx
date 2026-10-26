import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CreditCard,
  QrCode,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  Zap
} from 'lucide-react';
import { depositToWallet } from '../api/wallet';

export default function WalletDepositModal({ isOpen, onClose, liveRate = 25450, onSuccess }) {
  const [activeTab, setActiveTab] = useState('stripe'); // 'stripe' or 'vietqr'
  const [amount, setAmount] = useState(500000);
  const [customAmount, setCustomAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState(null);
  const [copiedMemo, setCopiedMemo] = useState(false);

  // Stripe card form state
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentAmount || currentAmount < 10000) {
      setErrorMsg('Số tiền nạp tối thiểu là 10.000 ₫');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      if (activeTab === 'stripe') {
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
          message: res.message || 'Nạp tiền qua Thẻ quốc tế thành công!',
          deposit: res.data
        });
        if (onSuccess) onSuccess();
      } else {
        const payload = {
          amount: currentAmount,
          channel: 'vietqr_bank'
        };
        const res = await depositToWallet(payload);
        setSuccessData({
          type: 'vietqr',
          message: res.message || 'Tạo lệnh nạp VietQR thành công!',
          deposit: res.data
        });
        if (onSuccess) onSuccess();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi tạo lệnh nạp tiền.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2000);
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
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
          maxWidth: '540px',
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
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.05) 0%, rgba(20, 184, 166, 0.05) 100%)',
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
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Nạp tiền vào Ví Vietual</h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>
                Tỷ giá liên ngân hàng: 1 USD ≈ {Number(liveRate).toLocaleString('vi-VN')} ₫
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
                {successData.type === 'stripe' ? 'Nạp tiền thành công!' : 'Tạo lệnh nạp thành công!'}
              </h4>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary, #64748b)', marginBottom: '1.25rem' }}>
                {successData.message}
              </p>

              {successData.type === 'vietqr' && successData.deposit && (
                <div
                  style={{
                    background: '#f8fafc',
                    borderRadius: '12px',
                    padding: '1rem',
                    border: '1px solid #e2e8f0',
                    textAlign: 'left',
                    marginBottom: '1.25rem',
                  }}
                >
                  {successData.deposit.qr_url && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem', width: '100%' }}>
                      <img
                        src={successData.deposit.qr_url}
                        alt="VietQR nạp ví"
                        style={{ maxWidth: '240px', width: '100%', margin: '0 auto', display: 'block', borderRadius: '8px', border: '1px solid #cbd5e1', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}
                      />
                      <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.5rem', textAlign: 'center' }}>
                        Quét mã QR bằng App Ngân hàng MB, Vietcombank, Techcombank...
                      </p>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Ngân hàng thụ hưởng:</span>
                    <strong style={{ color: '#1e293b' }}>{successData.deposit.bank_info?.bank_code} (MB Bank)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Số tài khoản:</span>
                    <strong style={{ color: '#1e293b' }}>{successData.deposit.bank_info?.bank_account_no}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                    <strong style={{ color: '#1e293b' }}>{successData.deposit.bank_info?.bank_account_holder}</strong>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.5rem 0.75rem',
                      background: '#fef3c7',
                      borderRadius: '8px',
                      marginTop: '0.5rem',
                      border: '1px dashed #f59e0b',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#92400e', fontWeight: 600 }}>NỘI DUNG CHUYỂN KHOẢN BẮT BUỘC:</div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#b45309' }}>
                        {successData.deposit.transfer_memo}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(successData.deposit.transfer_memo)}
                      style={{
                        padding: '0.35rem 0.65rem',
                        background: '#fff',
                        border: '1px solid #f59e0b',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: '#b45309',
                      }}
                    >
                      {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedMemo ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.75rem', lineHeight: 1.4 }}>
                    * Ban Quản trị Sàn sẽ kiểm tra và cộng {Number(successData.deposit.amount).toLocaleString('vi-VN')} ₫ vào Ví của bạn ngay sau khi nhận được chuyển khoản.
                  </p>
                </div>
              )}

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
              {/* Channel Selector Tabs */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '0.5rem',
                  padding: '0.35rem',
                  background: '#f1f5f9',
                  borderRadius: '10px',
                  marginBottom: '1.25rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('stripe')}
                  style={{
                    padding: '0.65rem 0.8rem',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    background: activeTab === 'stripe' ? '#ffffff' : 'transparent',
                    color: activeTab === 'stripe' ? 'var(--primary, #2563eb)' : '#64748b',
                    boxShadow: activeTab === 'stripe' ? '0 2px 4px rgba(0,0,0,0.06)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <CreditCard size={17} />
                  <span>Thẻ quốc tế (Visa/Mastercard)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('vietqr')}
                  style={{
                    padding: '0.65rem 0.8rem',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    background: activeTab === 'vietqr' ? '#ffffff' : 'transparent',
                    color: activeTab === 'vietqr' ? 'var(--primary, #2563eb)' : '#64748b',
                    boxShadow: activeTab === 'vietqr' ? '0 2px 4px rgba(0,0,0,0.06)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <QrCode size={17} />
                  <span>Chuyển khoản VietQR</span>
                </button>
              </div>

              {/* Amount Selection */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                  Chọn số tiền nạp:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  {presetAmounts.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleSelectPreset(val)}
                      style={{
                        padding: '0.55rem 0.4rem',
                        borderRadius: '8px',
                        border: !customAmount && amount === val ? '2px solid var(--primary, #2563eb)' : '1px solid #cbd5e1',
                        background: !customAmount && amount === val ? 'rgba(37, 99, 235, 0.08)' : '#fff',
                        color: !customAmount && amount === val ? 'var(--primary, #2563eb)' : '#334155',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      {val.toLocaleString('vi-VN')} ₫
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="Hoặc nhập số tiền khác (VNĐ)..."
                    value={customAmount ? Number(customAmount).toLocaleString('vi-VN') : ''}
                    onChange={handleCustomChange}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '0.5rem',
                    padding: '0.5rem 0.75rem',
                    background: '#f8fafc',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                  }}
                >
                  <span style={{ color: '#64748b' }}>Quy đổi ngoại tệ tương đương:</span>
                  <strong style={{ color: 'var(--primary, #2563eb)', fontSize: '0.95rem' }}>
                    ~ ${currentAmountUSD} USD
                  </strong>
                </div>
              </div>

              {/* Form fields depending on channel */}
              {activeTab === 'stripe' ? (
                <div
                  style={{
                    background: '#f8fafc',
                    borderRadius: '10px',
                    padding: '1rem',
                    border: '1px solid #e2e8f0',
                    marginBottom: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', fontWeight: 700 }}>
                      <ShieldCheck size={16} color="#16a34a" />
                      <span>Cổng thẻ quốc tế Stripe (Test Sandbox)</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', background: '#dbeafe', color: '#1e40af', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 600 }}>
                      Tự động duyệt tức thì
                    </span>
                  </div>

                  <div style={{ marginBottom: '0.65rem' }}>
                    <label style={{ display: 'block', fontSize: '0.78rem', color: '#64748b', marginBottom: '0.25rem' }}>
                      Số thẻ Visa / Mastercard (Thẻ Test 4242...):
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4242 4242 4242 4242"
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: '#64748b', marginBottom: '0.25rem' }}>
                        Hạn thẻ (MM/YY):
                      </label>
                      <input
                        type="text"
                        value={cardExp}
                        onChange={(e) => setCardExp(e.target.value)}
                        placeholder="12/28"
                        style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: '#64748b', marginBottom: '0.25rem' }}>
                        Mã bảo mật CVC:
                      </label>
                      <input
                        type="text"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        placeholder="123"
                        style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: '#eff6ff',
                    borderRadius: '10px',
                    padding: '1rem',
                    border: '1px solid #bfdbfe',
                    marginBottom: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#1e40af', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <QrCode size={16} />
                    <span>Chuyển khoản VietQR qua App Ngân hàng Việt Nam</span>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: '#3b82f6', margin: 0, lineHeight: 1.4 }}>
                    Sau khi bấm tạo lệnh, hệ thống sẽ sinh mã QR kèm nội dung chuyển khoản riêng biệt (VIETUAL NAP ...). Bạn chuyển khoản xong, Admin sẽ kiểm tra và duyệt nạp vào ví.
                  </p>
                </div>
              )}

              {errorMsg && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.65rem 0.85rem',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    color: '#dc2626',
                    fontSize: '0.82rem',
                    marginBottom: '1rem',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '0.8rem',
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                }}
              >
                {loading ? (
                  <>
                    <RefreshCw size={18} className="spin" />
                    <span>Đang xử lý nạp tiền...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {activeTab === 'stripe'
                        ? `Xác nhận thanh toán $${currentAmountUSD} USD (${currentAmount.toLocaleString('vi-VN')} ₫)`
                        : `Tạo lệnh nạp VietQR (${currentAmount.toLocaleString('vi-VN')} ₫)`}
                    </span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
