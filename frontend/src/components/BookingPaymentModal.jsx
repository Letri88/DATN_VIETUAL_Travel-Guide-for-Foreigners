import React, { useState, useEffect } from 'react';
import { 
  X, Check, Copy, ShieldCheck, CreditCard, Calendar, 
  Users, QrCode, Download, AlertCircle, Clock, CheckCircle2,
  RefreshCw, ArrowRight, Sparkles 
} from 'lucide-react';
import { toast } from 'sonner';
import { getBookingPaymentQR, verifyBookingPayment, getBookingDetail } from '../api/bookings';

export default function BookingPaymentModal({ 
  isOpen, 
  onClose, 
  paymentData: initialPaymentData, 
  booking, 
  onPaymentConfirmed 
}) {
  const [paymentData, setPaymentData] = useState(initialPaymentData || null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [isAutoConfirmed, setIsAutoConfirmed] = useState(false);

  // Sync or fetch QR data when modal opens
  useEffect(() => {
    if (!isOpen) {
      setIsAutoConfirmed(false);
      return;
    }

    if (initialPaymentData) {
      setPaymentData(initialPaymentData);
    } else if (booking && booking.id) {
      const fetchQR = async () => {
        try {
          setLoading(true);
          const res = await getBookingPaymentQR(booking.id);
          setPaymentData(res.data || res);
        } catch (err) {
          toast.error('Không thể tạo mã VietQR thanh toán. Vui lòng thử lại sau.');
          onClose();
        } finally {
          setLoading(false);
        }
      };
      fetchQR();
    }
  }, [isOpen, initialPaymentData, booking]);

  // Realtime Auto-polling: Kiểm tra trạng thái đơn hàng mỗi 3 giây khi modal đang mở
  useEffect(() => {
    if (!isOpen || isAutoConfirmed) return;

    const targetId = paymentData?.booking_id || booking?.id;
    if (!targetId) return;

    const intervalId = setInterval(async () => {
      try {
        const detail = await getBookingDetail(targetId);
        const currentBooking = detail.data || detail;
        if (currentBooking && (currentBooking.status === 'confirmed' || currentBooking.status === 'completed')) {
          setIsAutoConfirmed(true);
          toast.success('🎉 Thanh toán thành công! Ngân hàng đã xác nhận biến động số dư.');
          if (onPaymentConfirmed) onPaymentConfirmed();
          clearInterval(intervalId);
        }
      } catch (err) {
        // Bỏ qua lỗi mạng khi polling ngầm
      }
    }, 3000);

    return () => clearInterval(intervalId);
  }, [isOpen, paymentData?.booking_id, booking?.id, isAutoConfirmed]);

  if (!isOpen) return null;

  const handleCopy = (text, fieldName) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      toast.success(`Đã sao chép ${fieldName}!`);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  const handleDownloadQR = () => {
    if (!paymentData?.qr_url) return;
    const link = document.createElement('a');
    link.href = paymentData.qr_url;
    link.download = `VietQR_Booking_${paymentData.booking_id}.png`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Đang tải ảnh mã QR xuống thiết bị...');
  };

  const handleCheckPaymentStatus = async () => {
    const targetId = paymentData?.booking_id || booking?.id;
    if (!targetId) return;

    try {
      setSubmitting(true);
      const res = await verifyBookingPayment(targetId);
      setIsAutoConfirmed(true);
      toast.success(res.message || '🎉 Thanh toán thành công! Sàn đã nhận đủ tiền.');
      if (onPaymentConfirmed) onPaymentConfirmed();
    } catch (err) {
      const msg = err.response?.data?.message || 'Hệ thống chưa ghi nhận tiền vào tài khoản. Vui lòng hoàn tất chuyển khoản trên ứng dụng ngân hàng rồi thử lại.';
      toast.error(msg, { duration: 4500 });
    } finally {
      setSubmitting(false);
    }
  };

  const formattedAmount = Number(paymentData?.total_amount || 0).toLocaleString('vi-VN') + ' đ';

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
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
        maxWidth: '720px',
        maxHeight: '92vh',
        overflowY: 'auto',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative'
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          backgroundColor: '#ffffff',
          zIndex: 10,
          borderTopLeftRadius: '20px',
          borderTopRightRadius: '20px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#e0f2fe',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <QrCode size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                Thanh Toán VietQR An Toàn
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Đơn đặt chỗ #{paymentData?.booking_id || booking?.id} • Trạng thái: <strong style={{ color: '#d97706' }}>Chờ thanh toán</strong>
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

        {/* Content */}
        {loading || !paymentData ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#0284c7' }} />
            Đang tạo mã VietQR bảo mật...
          </div>
        ) : isAutoConfirmed ? (
          /* MÀN HÌNH TỰ ĐỘNG XÁC NHẬN TỨC THÌ QUA WEBHOOK NGÂN HÀNG */
          <div style={{ padding: '40px 32px', textAlign: 'center', animation: 'fadeIn 0.3s ease-out' }}>
            <div style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              backgroundColor: '#ecfdf5',
              border: '3px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
              color: '#059669',
              boxShadow: '0 10px 25px -5px rgba(16, 185, 129, 0.4)'
            }}>
              <CheckCircle2 size={48} />
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#dcfce7', color: '#15803d', padding: '4px 14px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700, marginBottom: '12px' }}>
              <Sparkles size={14} /> TỰ ĐỘNG XÁC THỰC QUA WEBHOOK NGÂN HÀNG
            </div>
            <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#0f172a' }}>
              Thanh toán thành công!
            </h3>
            <p style={{ margin: '10px auto 24px', fontSize: '0.92rem', color: '#475569', lineHeight: 1.6, maxWidth: '520px' }}>
              Hệ thống đã nhận được số tiền <strong style={{ color: '#059669' }}>{formattedAmount}</strong> cho đơn 
              <strong style={{ color: '#1d4ed8' }}> #{paymentData.booking_id}</strong>. 
              Vé điện tử và chỗ ngồi của bạn đã được xác nhận chính thức!
            </p>

            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px 20px',
              maxWidth: '460px',
              margin: '0 auto 28px',
              textAlign: 'left'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Trạng thái đơn:</span>
                <strong style={{ color: '#16a34a' }}>✓ ĐÃ THANH TOÁN (CONFIRMED)</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: '8px' }}>
                <span style={{ color: '#64748b' }}>Nội dung đối soát:</span>
                <strong style={{ color: '#1d4ed8' }}>{paymentData.transfer_content}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <span style={{ color: '#64748b' }}>Tổng tiền đã nhận:</span>
                <strong style={{ color: '#059669', fontSize: '1.05rem' }}>{formattedAmount}</strong>
              </div>
            </div>

            <button
              onClick={onClose}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 32px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#059669',
                color: '#ffffff',
                fontSize: '0.95rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)',
                transition: 'all 0.2s'
              }}
            >
              Hoàn tất & Đóng <ArrowRight size={18} />
            </button>
          </div>
        ) : (
          <div style={{ padding: '24px' }}>
            {/* Trust Banner */}
            <div style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '12px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              marginBottom: '20px'
            }}>
              <ShieldCheck size={24} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '13px', color: '#166534', lineHeight: 1.5 }}>
                <strong>Cơ chế Thanh toán Trung gian (Escrow):</strong> {paymentData.escrow_notice}
              </div>
            </div>

            {/* Split Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(280px, 320px) 1fr',
              gap: '24px',
              alignItems: 'start'
            }}>
              {/* QR Code Column */}
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center'
              }}>
                <div style={{
                  backgroundColor: '#ffffff',
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
                  width: '240px',
                  height: '240px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '16px'
                }}>
                  {paymentData.qr_url ? (
                    <img 
                      src={paymentData.qr_url} 
                      alt="VietQR Payment Code" 
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <QrCode size={180} color="#94a3b8" />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadQR}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                  }}
                >
                  <Download size={15} /> Tải mã QR về máy
                </button>

                <div style={{ marginTop: '12px', fontSize: '12px', color: '#64748b' }}>
                  Quét bằng App Ngân hàng hoặc Ví MoMo, ZaloPay
                </div>
              </div>

              {/* Transfer Details Column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{
                  padding: '14px 16px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px'
                }}>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', color: '#0f172a', fontWeight: '700' }}>
                    {paymentData.tour_title}
                  </h4>
                  <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#64748b' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Calendar size={14} /> {new Date(paymentData.departure_date).toLocaleDateString('vi-VN')}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Users size={14} /> {paymentData.quantity} khách
                    </span>
                  </div>
                </div>

                {/* Account Details Box */}
                <div style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  {/* Bank Name */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>Ngân hàng thụ hưởng:</span>
                    <strong style={{ fontSize: '14px', color: '#0f172a' }}>{paymentData.bank_code} (MB Bank)</strong>
                  </div>

                  {/* Account No */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>Số tài khoản sàn:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <strong style={{ fontSize: '15px', color: '#0f172a', letterSpacing: '0.5px' }}>
                        {paymentData.bank_account_no}
                      </strong>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentData.bank_account_no, 'Số tài khoản')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: copiedField === 'Số tài khoản' ? '#16a34a' : '#0284c7',
                          cursor: 'pointer',
                          padding: '4px'
                        }}
                      >
                        {copiedField === 'Số tài khoản' ? <Check size={16} /> : <Copy size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Account Holder */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>Tên người thụ hưởng:</span>
                    <strong style={{ fontSize: '13px', color: '#0f172a', textAlign: 'right' }}>
                      {paymentData.bank_account_holder}
                    </strong>
                  </div>

                  {/* Amount */}
                  <div style={{
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '8px 12px',
                    backgroundColor: '#fff1f2',
                    borderRadius: '8px',
                    border: '1px solid #fecdd3'
                  }}>
                    <span style={{ fontSize: '13px', color: '#9f1239', fontWeight: '600' }}>Số tiền chính xác:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <strong style={{ fontSize: '18px', color: '#e11d48', fontWeight: '800' }}>
                        {formattedAmount}
                      </strong>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentData.total_amount, 'Số tiền')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: copiedField === 'Số tiền' ? '#16a34a' : '#e11d48',
                          cursor: 'pointer',
                          padding: '4px'
                        }}
                      >
                        {copiedField === 'Số tiền' ? <Check size={16} /> : <Copy size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Transfer Content */}
                  <div style={{
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '10px 12px',
                    backgroundColor: '#eff6ff',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe'
                  }}>
                    <div>
                      <span style={{ fontSize: '12px', color: '#1e40af', fontWeight: '700', display: 'block' }}>
                        NỘI DUNG CHUYỂN KHOẢN (BẮT BUỘC):
                      </span>
                      <strong style={{ fontSize: '15px', color: '#1d4ed8', letterSpacing: '0.5px' }}>
                        {paymentData.transfer_content}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(paymentData.transfer_content, 'Nội dung chuyển khoản')}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #93c5fd',
                        borderRadius: '6px',
                        color: copiedField === 'Nội dung chuyển khoản' ? '#16a34a' : '#1d4ed8',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      {copiedField === 'Nội dung chuyển khoản' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedField === 'Nội dung chuyển khoản' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        {!isAutoConfirmed && (
          <div style={{
            padding: '16px 24px',
            borderTop: '1px solid #f1f5f9',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottomLeftRadius: '20px',
            borderBottomRightRadius: '20px'
          }}>
            <span style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={14} /> Tự động duyệt khi tiền vào tài khoản Sàn
            </span>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Đóng lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCheckPaymentStatus}
                style={{
                  padding: '9px 22px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)'
                }}
              >
                {submitting ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" /> Đang kiểm tra với ngân hàng...
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} /> Kiểm tra kết quả thanh toán
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
