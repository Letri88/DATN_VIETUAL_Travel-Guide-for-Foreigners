import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Calendar, MessageSquare, Send, ShieldCheck, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { createContactRequest } from '../api/bookings';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function HouseContactModal({ isOpen, onClose, service, user }) {
  const { t } = useTranslation();
  const minLease = service?.min_lease_months || 1;
  const [moveInDate, setMoveInDate] = useState('');
  const [leaseMonths, setLeaseMonths] = useState(minLease);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { tr } = useAutoTranslate(isOpen && service ? [service.title] : []);

  if (!isOpen || !service) return null;

  const quickQuestions = [
    'Căn hộ còn trống vào ngày dự kiến nhận nhà tôi đã chọn không?',
    'Chủ nhà có hỗ trợ làm thủ tục đăng ký tạm trú (Temporary Residence) cho người nước ngoài không?',
    'Giá thuê hàng tháng đã bao gồm phí quản lý, internet tốc độ cao và dọn vệ sinh chưa?',
    'Vui lòng xác nhận tình trạng phòng để tôi tiến hành Đặt cọc giữ chỗ qua Sàn Vietual.'
  ];

  const handleSelectQuickQuestion = (q) => {
    setMessage((prev) => (prev ? `${prev}\n- ${q}` : q));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error('Vui lòng nhập hoặc chọn nội dung câu hỏi gửi chủ nhà.');
      return;
    }

    try {
      setSubmitting(true);
      await createContactRequest({
        service_id: service.id,
        request_type: 'inquiry',
        phone: user?.phone || '',
        email: user?.email || '',
        move_in_date: moveInDate || null,
        lease_months: Number(leaseMonths) || minLease,
        message: message.trim()
      });

      toast.success(
        'Đã gửi câu hỏi tới Chủ nhà! Bạn sẽ nhận được thông báo ngay khi Chủ nhà phản hồi trên hệ thống.'
      );
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi gửi câu hỏi.');
    } finally {
      setSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return createPortal(
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '18px',
        width: '100%',
        maxWidth: '540px',
        boxShadow: '0 24px 48px rgba(15, 23, 42, 0.2)',
        overflow: 'hidden',
        animation: 'fadeIn 0.2s ease'
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#f8fafc'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquare size={20} color="#0284c7" /> {t('booking_modals.contact_title', 'Hỏi Chủ nhà / Kiểm tra phòng trống')}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
              <strong style={{ color: '#0284c7' }}>{tr(service.title)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#e2e8f0',
              borderRadius: '50%',
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#475569'
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '22px 24px' }}>
          {/* Airbnb-style Privacy & Anti-Scam Banner */}
          <div style={{
            padding: '12px 14px',
            borderRadius: '12px',
            backgroundColor: '#f0f9ff',
            border: '1px solid #bae6fd',
            marginBottom: '18px',
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start'
          }}>
            <Lock size={18} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '12.5px', color: '#0c4a6e', lineHeight: 1.5 }}>
              <strong>Hỏi đáp nội bộ bảo mật (Chuẩn Airbnb):</strong> Số điện thoại & Email cá nhân của bạn được ẩn hoàn toàn. Phản hồi từ chủ nhà sẽ hiển thị trực tiếp tại <strong>Chuông thông báo 🔔</strong> và mục <strong>Đơn của tôi &rarr; Hộp thư Hỏi đáp</strong>.
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Ngày dự kiến nhận nhà
              </label>
              <div style={{ position: 'relative' }}>
                <Calendar size={15} color="#64748b" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                <input
                  type="date"
                  min={todayStr}
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '14px',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Thời gian thuê dự kiến
              </label>
              <select
                value={leaseMonths}
                onChange={(e) => setLeaseMonths(Number(e.target.value))}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '14px',
                  backgroundColor: '#fff',
                  boxSizing: 'border-box'
                }}
              >
                {[1, 3, 6, 12, 24]
                  .filter((m) => m >= minLease)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m} tháng {m === minLease ? '(Tối thiểu)' : ''}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Gợi ý câu hỏi nhanh */}
          <div style={{ marginBottom: '14px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginBottom: '8px' }}>
              Câu hỏi thường gặp (Bấm để chọn nhanh):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {quickQuestions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectQuickQuestion(q)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    fontSize: '12px',
                    color: '#334155',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s'
                  }}
                >
                  + {q}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Nội dung câu hỏi gửi Chủ nhà *
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nhập câu hỏi của bạn (Lưu ý: Không gửi SĐT/Zalo/WhatsApp trong tin nhắn để được bảo vệ bởi Sàn)..."
              required
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                resize: 'vertical',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{
            padding: '10px 12px',
            borderRadius: '10px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            fontSize: '12px',
            color: '#065f46',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <ShieldCheck size={16} color="#059669" style={{ flexShrink: 0 }} />
            <span>
              Sau khi chủ nhà xác nhận còn phòng, bạn có thể bấm <strong>Đặt cọc giữ chỗ ngay</strong> trong Hộp thư để mở khóa địa chỉ chi tiết & SĐT nhận bàn giao nhà.
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '11px 18px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                color: '#334155',
                fontWeight: '700',
                fontSize: '14px',
                cursor: 'pointer'
              }}
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                fontWeight: '800',
                fontSize: '14px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
              }}
            >
              <Send size={16} />
              {submitting
                ? t('booking_modals.sending', 'Đang gửi...')
                : t('booking_modals.send_inquiry', 'Gửi câu hỏi trên Sàn')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
