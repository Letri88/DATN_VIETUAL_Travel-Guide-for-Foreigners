import React, { useState, useEffect } from 'react';
import { 
  X, ShieldCheck, CreditCard, Wallet, 
  AlertCircle, RefreshCw, Lock
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking, createHouseDepositWithWallet } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

export default function HouseDepositModal({ 
  isOpen, 
  onClose, 
  service, 
  initialMoveInDate = '',
  initialLeaseMonths = null,
  contactRequestId = null,
  onOpenVietQRModal, 
  onOpenWalletDepositModal, 
  onSuccess 
}) {
  const { isAuthenticated } = useAuth();

  const minLease = service?.min_lease_months || 1;
  const depositAmount = service?.deposit_amount !== undefined && service?.deposit_amount !== null
    ? Number(service.deposit_amount)
    : Number(service?.price || 0);

  const [moveInDate, setMoveInDate] = useState(initialMoveInDate || '');
  const [leaseMonths, setLeaseMonths] = useState(initialLeaseMonths || minLease);
  const [paymentMethod, setPaymentMethod] = useState('wallet'); // 'wallet' | 'vietqr'
  const [submitting, setSubmitting] = useState(false);

  // Ví cá nhân
  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialMoveInDate) setMoveInDate(initialMoveInDate);
      if (initialLeaseMonths) setLeaseMonths(Math.max(minLease, Number(initialLeaseMonths)));
      else setLeaseMonths(minLease);
    }
  }, [isOpen, initialMoveInDate, initialLeaseMonths, minLease]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      async function loadBal() {
        setLoadingBalance(true);
        try {
          const res = await getMyWalletBalance();
          const bal = res?.data?.wallet_balance ?? res?.wallet_balance ?? res?.balance ?? 0;
          setWalletBalance(Number(bal));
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

  const nowLocal = new Date();
  const toLocalDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayStr = toLocalDateStr(nowLocal);
  const tomorrowDate = new Date(nowLocal);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = toLocalDateStr(tomorrowDate);
  const handoverTimeStr = service?.handover_time || service?.extra_attributes?.handover_time || '14:00';
  const houseCutoffHours = service?.booking_cutoff_hours ?? 4;
  const isTodayPastCutoff = (() => {
    const [hh, mm] = String(handoverTimeStr).split(':').map((n) => parseInt(n, 10) || 0);
    const handoverToday = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate(), hh, mm, 0);
    const cutoffToday = new Date(handoverToday.getTime() - houseCutoffHours * 3600 * 1000);
    return nowLocal >= cutoffToday;
  })();
  const minMoveInDateStr = isTodayPastCutoff ? tomorrowStr : todayStr;
  const isWalletSufficient = walletBalance >= depositAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để thực hiện đặt cọc giữ chỗ căn hộ.');
      return;
    }

    if (!moveInDate) {
      toast.error('Vui lòng chọn ngày dự kiến tới nhận bàn giao nhà.');
      return;
    }

    if (parseInt(leaseMonths, 10) < minLease) {
      toast.error(`Thời hạn thuê tối thiểu của căn hộ này là ${minLease} tháng.`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        service_id: service.id,
        move_in_date: moveInDate,
        lease_duration_months: parseInt(leaseMonths, 10),
        ...(contactRequestId ? { contact_request_id: contactRequestId } : {})
      };

      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.error('Số dư ví không đủ. Vui lòng nạp thêm tiền hoặc chọn Quét mã VietQR.');
          if (onOpenWalletDepositModal) {
            onClose();
            onOpenWalletDepositModal(depositAmount - walletBalance);
          }
          return;
        }

        const res = await createHouseDepositWithWallet(payload);

        toast.success('Đặt cọc giữ chỗ căn hộ thành công! Đã mở khóa thông tin liên hệ chủ nhà.');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        // VietQR
        const res = await createBooking({
          booking_type: 'house_deposit',
          ...payload
        });

        toast.success('Đã tạo đơn giữ chỗ! Vui lòng quét mã VietQR để hoàn tất.');
        onClose();
        if (onOpenVietQRModal) {
          onOpenVietQRModal(res.data);
        } else if (onSuccess) {
          onSuccess(res.data);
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
      zIndex: 1100,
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
            Chủ nhà: <strong>{service.provider_business_name}</strong> {service.region_name ? `• Khu vực: ${service.region_name}` : ''}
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
                {Number(service.price || depositAmount).toLocaleString('vi-VN')} đ / tháng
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
            <strong>Quyền lợi Đặt cọc qua Sàn Vietual:</strong> Ngay sau khi thanh toán cọc, bạn được <strong>mở khóa địa chỉ số nhà chính xác & thông tin liên hệ Chủ nhà</strong> để nhận bàn giao nhà. Tiền cọc được Sàn giữ bảo lãnh và <strong>hoàn 100% về Ví</strong> nếu hủy trước ngày nhận nhà tối thiểu 2 ngày hoặc nhà không đúng mô tả.
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Thông tin thuê */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '18px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Ngày nhận bàn giao nhà ({handoverTimeStr}) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                min={minMoveInDateStr}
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
                {[1, 2, 3, 6, 12, 24].filter(m => m >= minLease).map(m => (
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
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Ví Vietual (1-Click)</div>
                  <div style={{ fontSize: '11px', color: isWalletSufficient ? '#166534' : '#dc2626', fontWeight: '600' }}>
                    {loadingBalance ? 'Đang tải...' : `Số dư: ${walletBalance.toLocaleString('vi-VN')} đ`}
                  </div>
                </div>
              </div>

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
                  <div style={{ fontSize: '11px', color: '#64748b' }}>Chuyển khoản ngân hàng</div>
                </div>
              </div>
            </div>

            {paymentMethod === 'wallet' && !isWalletSufficient && (
              <div style={{ marginTop: '8px', fontSize: '12px', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertCircle size={13} /> Số dư ví không đủ. Cần nạp thêm {(depositAmount - walletBalance).toLocaleString('vi-VN')} đ hoặc chọn Quét mã VietQR.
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
