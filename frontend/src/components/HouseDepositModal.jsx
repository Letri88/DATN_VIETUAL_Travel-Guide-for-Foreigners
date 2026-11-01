import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  X, ShieldCheck, Calendar, CreditCard, Wallet, 
  AlertCircle, CheckCircle2, RefreshCw, Lock, Sparkles, ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking, createHouseDepositWithWallet } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

export default function HouseDepositModal({ 
  isOpen, 
  onClose, 
  service, 
  onOpenVietQRModal, 
  onOpenWalletDepositModal, 
  onSuccess 
}) {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();

  const minLease = service?.min_lease_months || 1;
  const depositAmount = service?.deposit_amount !== undefined && service?.deposit_amount !== null
    ? Number(service.deposit_amount)
    : Number(service?.price || 0);

  const [moveInDate, setMoveInDate] = useState('');
  const [leaseMonths, setLeaseMonths] = useState(minLease);
  const [paymentMethod, setPaymentMethod] = useState('vietqr'); // 'vietqr' | 'wallet'
  const [submitting, setSubmitting] = useState(false);

  // Ví cá nhân
  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      async function loadBal() {
        setLoadingBalance(true);
        try {
          const res = await getMyWalletBalance();
          if (res?.balance !== undefined) {
            setWalletBalance(Number(res.balance));
          }
        } catch (err) {
          console.error('Lỗi lấy số dư ví:', err);
        } finally {
          setLoadingBalance(false);
        }
      }
      loadBal();
    }
  }, [isOpen, isAuthenticated]);

  if (!isOpen || !service) return null;

  const todayStr = new Date().toISOString().split('T')[0];
  const isWalletSufficient = walletBalance >= depositAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để thực hiện đặt cọc giữ chỗ căn hộ.');
      return;
    }

    if (!moveInDate) {
      toast.warning('Vui lòng chọn ngày dự kiến tới nhận bàn giao nhà.');
      return;
    }

    if (parseInt(leaseMonths, 10) < minLease) {
      toast.warning(`Thời hạn thuê tối thiểu của căn hộ này là ${minLease} tháng.`);
      return;
    }

    setSubmitting(true);
    try {
      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.warning('Số dư ví không đủ. Vui lòng nạp thêm tiền để thanh toán cọc.');
          if (onOpenWalletDepositModal) {
            onClose();
            onOpenWalletDepositModal();
          }
          return;
        }

        const res = await createHouseDepositWithWallet({
          service_id: service.id,
          move_in_date: moveInDate,
          lease_duration_months: parseInt(leaseMonths, 10)
        });

        toast.success('Đặt cọc giữ chỗ căn hộ thành công qua Ví sàn Vietual!');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        // VietQR
        const res = await createBooking({
          booking_type: 'house_deposit',
          service_id: service.id,
          move_in_date: moveInDate,
          lease_duration_months: parseInt(leaseMonths, 10)
        });

        toast.success('Đã tạo đơn giữ chỗ! Vui lòng quét mã VietQR để hoàn tất.');
        onClose();
        if (onOpenVietQRModal) {
          onOpenVietQRModal(res.data);
        }
      }
    } catch (err) {
      console.error('Lỗi đặt cọc giữ chỗ:', err);
      const errMsg = err.response?.data?.message || 'Có lỗi xảy ra khi tạo đơn cọc. Vui lòng thử lại.';
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px',
      backdropFilter: 'blur(4px)'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '28px',
        maxWidth: '560px',
        width: '100%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
        position: 'relative'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: '700', color: '#059669', marginBottom: '4px' }}>
              <Lock size={13} /> SÀN GIỮ TIỀN TRUNG GIAN (ESCROW)
            </div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              Đặt cọc giữ chỗ căn hộ an toàn
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#f1f5f9',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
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

        {/* Thẻ tóm tắt căn hộ & tiền cọc */}
        <div style={{
          backgroundColor: '#f8fafc',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid #e2e8f0',
          marginBottom: '20px'
        }}>
          <h4 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
            {service.title}
          </h4>
          <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '12px' }}>
            Chủ nhà: <strong>{service.provider_business_name}</strong> • Khu vực: <strong>{service.region_name}</strong>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '12px',
            borderTop: '1px dashed #cbd5e1'
          }}>
            <div>
              <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: '700' }}>
                Tiền đặt cọc giữ chỗ
              </div>
              <div style={{ fontSize: '20px', fontWeight: '800', color: '#0284c7', marginTop: '2px' }}>
                {depositAmount.toLocaleString('vi-VN')} đ
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: '700' }}>
                Giá thuê hàng tháng
              </div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: '#334155', marginTop: '2px' }}>
                {Number(service.price).toLocaleString('vi-VN')} đ / tháng
              </div>
            </div>
          </div>
        </div>

        {/* Cam kết bảo vệ Escrow */}
        <div style={{
          backgroundColor: '#ecfdf5',
          borderRadius: '10px',
          padding: '12px 14px',
          border: '1px solid #a7f3d0',
          display: 'flex',
          gap: '10px',
          marginBottom: '20px'
        }}>
          <ShieldCheck size={20} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '12px', color: '#065f46', lineHeight: 1.5 }}>
            <strong>Chính sách Bảo vệ Cọc của Sàn Vietual:</strong> Tiền cọc được giữ an toàn tại tài khoản trung gian của Sàn và chỉ chuyển cho Chủ nhà sau khi bạn tới Việt Nam nhận bàn giao nhà. Được <strong>hoàn tiền cọc 100%</strong> vào Ví nếu bạn hủy trước ngày nhận nhà tối thiểu 2 ngày.
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Thông tin thuê */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '18px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Ngày nhận bàn giao nhà <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                min={todayStr}
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Thời gian thuê dự kiến
              </label>
              <select
                value={leaseMonths}
                onChange={(e) => setLeaseMonths(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13.5px',
                  boxSizing: 'border-box',
                  outline: 'none',
                  backgroundColor: '#ffffff'
                }}
              >
                {[3, 6, 12, 24].filter(m => m >= minLease).map(m => (
                  <option key={m} value={m}>{m} tháng {m === minLease ? '(Tối thiểu)' : ''}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Chọn Phương thức thanh toán */}
          <div style={{ marginBottom: '22px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '8px' }}>
              Phương thức thanh toán cọc:
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {/* Option VietQR */}
              <div
                onClick={() => setPaymentMethod('vietqr')}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: paymentMethod === 'vietqr' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                  backgroundColor: paymentMethod === 'vietqr' ? '#f0f9ff' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <CreditCard size={18} color={paymentMethod === 'vietqr' ? '#0284c7' : '#64748b'} />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Quét mã VietQR</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>Chuyển khoản tức thì</div>
                </div>
              </div>

              {/* Option Ví điện tử */}
              <div
                onClick={() => setPaymentMethod('wallet')}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: paymentMethod === 'wallet' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                  backgroundColor: paymentMethod === 'wallet' ? '#f0f9ff' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Wallet size={18} color={paymentMethod === 'wallet' ? '#0284c7' : '#64748b'} />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Ví cá nhân</div>
                  <div style={{ fontSize: '11px', color: isWalletSufficient ? '#166534' : '#dc2626', fontWeight: '600' }}>
                    {loadingBalance ? 'Đang tải...' : `${walletBalance.toLocaleString('vi-VN')} đ`}
                  </div>
                </div>
              </div>
            </div>

            {paymentMethod === 'wallet' && !isWalletSufficient && (
              <div style={{ marginTop: '8px', fontSize: '12px', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertCircle size={13} /> Số dư ví không đủ. Cần nạp thêm {(depositAmount - walletBalance).toLocaleString('vi-VN')} đ.
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '10px 18px',
                backgroundColor: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 24px',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: '800',
                cursor: submitting ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
              }}
            >
              {submitting ? (
                <>
                  <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} /> Đang xử lý...
                </>
              ) : (
                <>
                  <Lock size={15} /> Xác nhận Đặt cọc ({depositAmount.toLocaleString('vi-VN')} đ)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
