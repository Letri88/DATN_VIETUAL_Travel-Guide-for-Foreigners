import React, { useState } from 'react';
import { 
  X, Check, Copy, ShieldCheck, CreditCard, Calendar, 
  Users, QrCode, Download, AlertCircle, Clock, CheckCircle2 
} from 'lucide-react';
import { toast } from 'sonner';

export default function BookingPaymentModal({ isOpen, onClose, paymentData, onPaymentConfirmed }) {
  const [copiedField, setCopiedField] = useState(null);

  if (!isOpen || !paymentData) return null;

  const {
    booking_id,
    tour_title,
    departure_date,
    quantity,
    total_amount,
    bank_code,
    bank_account_no,
    bank_account_holder,
    transfer_content,
    qr_url,
    escrow_notice
  } = paymentData;

  const handleCopy = (text, fieldName) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      toast.success(`Đã sao chép ${fieldName}!`);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  const handleDownloadQR = () => {
    if (!qr_url) return;
    const link = document.createElement('a');
    link.href = qr_url;
    link.download = `VietQR_Booking_${booking_id}.png`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Đang tải ảnh mã QR xuống thiết bị...');
  };

  const formattedAmount = Number(total_amount).toLocaleString('vi-VN') + ' đ';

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
                Đơn đặt chỗ #{booking_id} • Trạng thái: <strong style={{ color: '#d97706' }}>Chờ thanh toán</strong>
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
              color: '#64748b',
              transition: 'all 0.15s ease'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '24px' }}>
          {/* Escrow Banner */}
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
            <ShieldCheck size={22} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#15803d' }}>
                Bảo Vệ Thanh Toán Trung Gian (Vietual Escrow Guarantee)
              </div>
              <div style={{ fontSize: '12px', color: '#166534', marginTop: '2px', lineHeight: '1.4' }}>
                {escrow_notice || 'Khoản tiền được chuyển về tài khoản Sàn Vietual để tạm giữ an toàn. Chỉ giải ngân cho đơn vị tổ chức sau khi bạn hoàn thành chuyến đi thuận lợi.'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
            {/* Cột Trái: Mã QR Code */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              backgroundColor: '#f8fafc',
              padding: '20px',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              textAlign: 'center'
            }}>
              <div style={{
                backgroundColor: '#ffffff',
                padding: '12px',
                borderRadius: '12px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                marginBottom: '14px',
                display: 'inline-block'
              }}>
                <img
                  src={qr_url}
                  alt="Mã VietQR Thanh toán Tour"
                  style={{ width: '220px', height: '220px', objectFit: 'contain', display: 'block' }}
                />
              </div>

              <div style={{ fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                Quét mã bằng App Ngân hàng hoặc Ví điện tử
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b', marginBottom: '14px' }}>
                Hỗ trợ Napas 24/7, VCB, MB, Techcombank, VPBank, MoMo...
              </div>

              <button
                type="button"
                onClick={handleDownloadQR}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  backgroundColor: '#ffffff',
                  color: '#0284c7',
                  border: '1px solid #bae6fd',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <Download size={14} /> Tải mã QR về máy
              </button>
            </div>

            {/* Cột Phải: Thông tin Chuyển khoản chi tiết */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Tóm tắt Tour */}
              <div style={{
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                padding: '14px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', marginBottom: '6px' }}>
                  {tour_title}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: '#64748b' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} color="#0284c7" /> Khởi hành: <strong>{departure_date}</strong>
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Users size={13} color="#0284c7" /> Số lượng: <strong>{quantity} vé</strong>
                  </span>
                </div>
              </div>

              {/* Chi tiết tài khoản nhận tiền */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {/* Ngân hàng */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: '#64748b' }}>Ngân hàng thụ hưởng:</span>
                  <span style={{ fontWeight: '700', color: '#0f172a' }}>{bank_code} (Napas 247)</span>
                </div>

                {/* Số tài khoản */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#f1f5f9',
                  padding: '10px 12px',
                  borderRadius: '8px'
                }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Số tài khoản Sàn:</div>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#0284c7', letterSpacing: '0.5px' }}>
                      {bank_account_no}
                    </div>
                  </div>
                  <button
                    onClick={() => handleCopy(bank_account_no, 'Số tài khoản')}
                    style={{
                      border: 'none',
                      background: '#ffffff',
                      color: copiedField === 'Số tài khoản' ? '#16a34a' : '#475569',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                    }}
                  >
                    {copiedField === 'Số tài khoản' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'Số tài khoản' ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>

                {/* Chủ tài khoản */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                  <span style={{ fontWeight: '700', color: '#0f172a', textAlign: 'right' }}>{bank_account_holder}</span>
                </div>

                {/* Số tiền */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#e0f2fe',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #bae6fd'
                }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#0369a1' }}>Tổng tiền cần chuyển:</div>
                    <div style={{ fontSize: '17px', fontWeight: '900', color: '#0284c7' }}>
                      {formattedAmount}
                    </div>
                  </div>
                  <button
                    onClick={() => handleCopy(String(parseInt(total_amount)), 'Số tiền')}
                    style={{
                      border: 'none',
                      background: '#ffffff',
                      color: copiedField === 'Số tiền' ? '#16a34a' : '#0284c7',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    {copiedField === 'Số tiền' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'Số tiền' ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>

                {/* Nội dung chuyển khoản (Bắt buộc) */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#fef3c7',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #fde68a'
                }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#92400e', fontWeight: '700' }}>
                      Nội dung chuyển khoản (BẮT BUỘC):
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#b45309', letterSpacing: '0.5px' }}>
                      {transfer_content}
                    </div>
                  </div>
                  <button
                    onClick={() => handleCopy(transfer_content, 'Nội dung chuyển khoản')}
                    style={{
                      border: 'none',
                      background: '#ffffff',
                      color: copiedField === 'Nội dung chuyển khoản' ? '#16a34a' : '#b45309',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#b45309' }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>Vui lòng giữ nguyên nội dung chuyển khoản để hệ thống tự động ghi nhận thanh toán nhanh nhất.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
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
            <Clock size={14} /> Đơn đặt chỗ sẽ được giữ trong 24 giờ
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
              onClick={() => {
                toast.success('Hệ thống đã ghi nhận thông tin chuyển khoản của bạn. Đơn đang chờ kiểm tra đối soát!');
                if (onPaymentConfirmed) onPaymentConfirmed();
                onClose();
              }}
              style={{
                padding: '9px 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)'
              }}
            >
              <CheckCircle2 size={16} /> Tôi đã chuyển khoản thành công
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
