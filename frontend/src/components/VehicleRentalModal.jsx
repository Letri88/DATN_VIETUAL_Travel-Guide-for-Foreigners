import React, { useState, useEffect } from 'react';
import { 
  X, ShieldCheck, CreditCard, Wallet, 
  AlertCircle, RefreshCw, Lock, Car, MapPin, Check, Calendar, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking, createVehicleRentalWithWallet } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

export default function VehicleRentalModal({ 
  isOpen, 
  onClose, 
  service, 
  initialPickupDate = '',
  initialRentalDays = null,
  contactRequestId = null,
  onOpenVietQRModal, 
  onOpenWalletDepositModal, 
  onSuccess 
}) {
  const { isAuthenticated } = useAuth();

  const extra = service?.extra_attributes || {};
  const minRentalDays = parseInt(extra.min_rental_days, 10) || 1;
  const unitPrice = Number(service?.price || 0);

  const [pickupDate, setPickupDate] = useState(initialPickupDate || '');
  const [rentalDays, setRentalDays] = useState(initialRentalDays || minRentalDays);
  const [vehicleQuantity, setVehicleQuantity] = useState(1);
  const [deliveryOption, setDeliveryOption] = useState('store'); // 'store' | 'hotel'
  const [deliveryAddressNote, setDeliveryAddressNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('wallet'); // 'wallet' | 'vietqr'
  const [submitting, setSubmitting] = useState(false);

  // Ví cá nhân
  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialPickupDate) setPickupDate(initialPickupDate);
      if (initialRentalDays) setRentalDays(Math.max(minRentalDays, Number(initialRentalDays)));
      else setRentalDays(minRentalDays);
      setVehicleQuantity(1);
      setDeliveryOption('store');
      setDeliveryAddressNote('');
    }
  }, [isOpen, initialPickupDate, initialRentalDays, minRentalDays]);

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
  const handoverTimeStr = service?.handover_time || extra.handover_time || '08:00';
  const vehicleCutoffHours = service?.booking_cutoff_hours ?? 2;
  const isTodayPastCutoff = (() => {
    const [hh, mm] = String(handoverTimeStr).split(':').map((n) => parseInt(n, 10) || 0);
    const handoverToday = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate(), hh, mm, 0);
    const cutoffToday = new Date(handoverToday.getTime() - vehicleCutoffHours * 3600 * 1000);
    return nowLocal >= cutoffToday;
  })();
  const minPickupDateStr = isTodayPastCutoff ? tomorrowStr : todayStr;
  const safeDays = Math.max(minRentalDays, parseInt(rentalDays, 10) || minRentalDays);
  const safeQty = Math.max(1, parseInt(vehicleQuantity, 10) || 1);
  const totalAmount = unitPrice * safeDays * safeQty;
  const isWalletSufficient = walletBalance >= totalAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để tiến hành thuê xe.');
      return;
    }

    if (!pickupDate) {
      toast.error('Vui lòng chọn ngày nhận xe.');
      return;
    }

    if (safeDays < minRentalDays) {
      toast.error(`Thời gian thuê tối thiểu của xe này là ${minRentalDays} ngày.`);
      return;
    }

    setSubmitting(true);
    try {
      const fullNote = deliveryOption === 'hotel' 
        ? `Giao xe tận nơi: ${deliveryAddressNote.trim() || 'Khách sạn / Sân bay'}`
        : 'Nhận xe trực tiếp tại cửa hàng';

      const payload = {
        service_id: service.id,
        move_in_date: pickupDate,
        lease_duration_months: safeDays,
        quantity: safeQty,
        note: fullNote,
        ...(contactRequestId ? { contact_request_id: contactRequestId } : {})
      };

      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.error('Số dư ví không đủ. Vui lòng nạp thêm tiền hoặc chọn Quét mã VietQR.');
          if (onOpenWalletDepositModal) {
            onClose();
            onOpenWalletDepositModal(totalAmount - walletBalance);
          }
          return;
        }

        const res = await createVehicleRentalWithWallet(payload);
        toast.success('Đặt thuê xe giữ chỗ thành công! Đã mở khóa địa chỉ cửa hàng và số điện thoại chủ xe.');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        // VietQR
        const res = await createBooking({
          booking_type: 'vehicle_rental',
          ...payload
        });

        toast.success('Đã tạo đơn giữ xe! Vui lòng quét mã VietQR để hoàn tất.');
        onClose();
        if (onOpenVietQRModal) {
          onOpenVietQRModal(res.data);
        } else if (onSuccess) {
          onSuccess(res.data);
        }
      }
    } catch (err) {
      console.error('Lỗi đặt thuê xe:', err);
      const errMsg = err.response?.data?.message || 'Có lỗi xảy ra khi tạo đơn thuê xe. Vui lòng thử lại.';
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
        padding: '26px',
        maxWidth: '560px',
        width: '100%',
        maxHeight: '92vh',
        overflowY: 'auto',
        boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
        position: 'relative'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: '700', color: '#ea580c', marginBottom: '4px' }}>
              <Lock size={13} /> SÀN GIỮ TIỀN TRUNG GIAN (ESCROW)
            </div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              Đặt thuê phương tiện an toàn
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

        {/* Thông tin phương tiện */}
        <div style={{
          backgroundColor: '#fff7ed',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid #ffedd5',
          marginBottom: '18px'
        }}>
          <h4 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
            {service.title}
          </h4>
          <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '10px' }}>
            Nhà xe: <strong style={{ color: '#0f172a' }}>{service.provider_business_name}</strong> {service.region_name ? `• Khu vực: ${service.region_name}` : ''}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '12px', color: '#9a3412', fontWeight: '600', marginBottom: '12px' }}>
            {extra.vehicle_model && <span style={{ backgroundColor: '#ffffff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #fed7aa' }}>🏍 {extra.vehicle_model}</span>}
            {extra.vehicle_transmission && <span style={{ backgroundColor: '#ffffff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #fed7aa' }}>⚙️ {extra.vehicle_transmission}</span>}
            {extra.vehicle_fuel && <span style={{ backgroundColor: '#ffffff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #fed7aa' }}>⛽ {extra.vehicle_fuel}</span>}
            {extra.included_helmets && <span style={{ backgroundColor: '#ffffff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #fed7aa' }}>⛑️ Kèm 2 mũ BH</span>}
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '10px',
            borderTop: '1px dashed #fed7aa'
          }}>
            <div>
              <div style={{ fontSize: '11px', color: '#7c2d12', textTransform: 'uppercase', fontWeight: '700' }}>
                Đơn giá thuê
              </div>
              <div style={{ fontSize: '17px', fontWeight: '800', color: '#ea580c' }}>
                {unitPrice.toLocaleString('vi-VN')} đ / ngày
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', color: '#7c2d12', textTransform: 'uppercase', fontWeight: '700' }}>
                Tổng thanh toán ({safeDays} ngày x {safeQty} xe)
              </div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#0284c7' }}>
                {totalAmount.toLocaleString('vi-VN')} đ
              </div>
            </div>
          </div>
        </div>

        {/* Cam kết Escrow */}
        <div style={{
          backgroundColor: '#ecfdf5',
          borderRadius: '10px',
          padding: '12px 14px',
          border: '1px solid #a7f3d0',
          display: 'flex',
          gap: '10px',
          marginBottom: '18px'
        }}>
          <ShieldCheck size={20} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '12px', color: '#065f46', lineHeight: 1.5 }}>
            <strong>Chính sách Bảo vệ Du khách 100%:</strong> Tiền thuê được Sàn Vietual bảo lãnh (Escrow). Bạn được <strong>mở khóa địa chỉ cửa hàng và số điện thoại chủ xe</strong> ngay sau khi đặt. Hoàn 100% tiền về Ví nếu hủy trước ngày nhận xe tối thiểu 2 ngày.
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Hàng 1: Ngày nhận xe & Số ngày thuê */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Ngày nhận xe ({handoverTimeStr}) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                min={minPickupDateStr}
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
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
                Số ngày thuê (Tối thiểu: {minRentalDays} ngày)
              </label>
              <input
                type="number"
                min={minRentalDays}
                max={90}
                value={rentalDays}
                onChange={(e) => setRentalDays(Math.max(minRentalDays, parseInt(e.target.value, 10) || minRentalDays))}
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
          </div>

          {/* Hàng 2: Số lượng xe & Hình thức nhận xe */}
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Số lượng xe
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={vehicleQuantity}
                onChange={(e) => setVehicleQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13.5px',
                  textAlign: 'center',
                  fontWeight: '700',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Hình thức giao nhận xe
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setDeliveryOption('store')}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: deliveryOption === 'store' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    backgroundColor: deliveryOption === 'store' ? '#f0f9ff' : '#ffffff',
                    color: deliveryOption === 'store' ? '#0369a1' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  🏪 Tại cửa hàng
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryOption('hotel')}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: deliveryOption === 'hotel' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    backgroundColor: deliveryOption === 'hotel' ? '#f0f9ff' : '#ffffff',
                    color: deliveryOption === 'hotel' ? '#0369a1' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  🚚 Giao tận KS / Sân bay
                </button>
              </div>
            </div>
          </div>

          {deliveryOption === 'hotel' && (
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                Địa chỉ Khách sạn / Mã chuyến bay nhận xe:
              </label>
              <input
                type="text"
                placeholder="VD: Khách sạn Mường Thanh, 123 Đường Trần Phú, Nha Trang..."
                value={deliveryAddressNote}
                onChange={(e) => setDeliveryAddressNote(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          )}

          {/* Chọn Phương thức thanh toán */}
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '8px' }}>
              Phương thức thanh toán:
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

              {/* Option Thẻ quốc tế Visa / Mastercard */}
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
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Thẻ Visa / Mastercard</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>Xác nhận tức thì qua Stripe</div>
                </div>
              </div>
            </div>

            {paymentMethod === 'wallet' && !isWalletSufficient && (
              <div style={{ marginTop: '8px', fontSize: '12px', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertCircle size={13} /> Số dư ví không đủ. Cần nạp thêm {(totalAmount - walletBalance).toLocaleString('vi-VN')} đ hoặc chọn Thẻ Visa / Mastercard.
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '11px 18px',
                backgroundColor: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: '600',
                cursor: 'pointer',
                color: '#475569'
              }}
            >
              Hủy bỏ
            </button>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '11px 24px',
                backgroundColor: submitting ? '#94a3b8' : '#ea580c',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: '800',
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)'
              }}
            >
              {submitting ? (
                <>
                  <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} /> Đang xử lý...
                </>
              ) : (
                <>
                  <Car size={16} /> Đặt thuê xe ({totalAmount.toLocaleString('vi-VN')} đ)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

