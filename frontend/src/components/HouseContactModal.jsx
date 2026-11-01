import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Calendar, Phone, Mail, Clock, Send, MessageSquare, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { createContactRequest } from '../api/bookings';
import { useAuth } from '../context/AuthContext';

export default function HouseContactModal({ isOpen, onClose, service, onSuccess }) {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();

  const [requestType, setRequestType] = useState('viewing'); // 'viewing' | 'inquiry'
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [moveInDate, setMoveInDate] = useState('');
  const [leaseMonths, setLeaseMonths] = useState(service?.min_lease_months || 6);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !service) return null;

  const todayStr = new Date().toISOString().split('T')[0];

  const quickMessages = [
    'Tôi muốn hẹn xem nhà trực tiếp vào ngày đã chọn.',
    'Vui lòng gửi thêm video quay thực tế căn hộ và view ban công.',
    'Chủ nhà có hỗ trợ làm thủ tục đăng ký tạm trú cho người nước ngoài không?',
    'Căn hộ có bao gồm chi phí internet và dọn dẹp vệ sinh không?'
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để gửi yêu cầu tới chủ nhà.');
      return;
    }

    if (!phone.trim()) {
      toast.warning('Vui lòng nhập số điện thoại hoặc WhatsApp để chủ nhà liên hệ.');
      return;
    }

    if (requestType === 'viewing' && !moveInDate) {
      toast.warning('Vui lòng chọn ngày dự kiến tới xem nhà.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        service_id: service.id,
        request_type: requestType,
        phone: phone.trim(),
        email: email.trim(),
        move_in_date: moveInDate || null,
        lease_months: parseInt(leaseMonths, 10) || null,
        message: message.trim() || (requestType === 'viewing' ? 'Tôi muốn hẹn xem nhà trực tiếp.' : 'Tôi cần tư vấn thêm thông tin căn hộ.')
      };

      await createContactRequest(payload);
      toast.success('Gửi yêu cầu thành công! Chủ nhà sẽ sớm liên hệ lại với bạn qua WhatsApp/Email.');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Lỗi gửi yêu cầu liên hệ:', err);
      const errMsg = err.response?.data?.message || 'Có lỗi xảy ra khi gửi yêu cầu. Vui lòng thử lại.';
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
            <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              Liên hệ tư vấn / Hẹn xem nhà
            </h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Căn hộ: <strong style={{ color: '#0284c7' }}>{service.title}</strong>
            </p>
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

        {/* Mục đích yêu cầu (Toggle Tabs) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '8px',
          backgroundColor: '#f1f5f9',
          padding: '4px',
          borderRadius: '10px',
          marginBottom: '20px'
        }}>
          <button
            type="button"
            onClick={() => setRequestType('viewing')}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              fontSize: '13.5px',
              fontWeight: '700',
              cursor: 'pointer',
              backgroundColor: requestType === 'viewing' ? '#ffffff' : 'transparent',
              color: requestType === 'viewing' ? '#0284c7' : '#64748b',
              boxShadow: requestType === 'viewing' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            🗓 Hẹn xem nhà trực tiếp
          </button>
          <button
            type="button"
            onClick={() => setRequestType('inquiry')}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              fontSize: '13.5px',
              fontWeight: '700',
              cursor: 'pointer',
              backgroundColor: requestType === 'inquiry' ? '#ffffff' : 'transparent',
              color: requestType === 'inquiry' ? '#0284c7' : '#64748b',
              boxShadow: requestType === 'inquiry' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            💬 Tư vấn thông tin / Video
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Thông tin liên hệ */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Số điện thoại / WhatsApp <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Phone size={15} color="#94a3b8" style={{ position: 'absolute', top: '12px', left: '10px' }} />
                <input
                  type="text"
                  placeholder="+84 987 654 321"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '9px 10px 9px 34px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    boxSizing: 'border-box',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Email liên hệ
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={15} color="#94a3b8" style={{ position: 'absolute', top: '12px', left: '10px' }} />
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 10px 9px 34px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    boxSizing: 'border-box',
                    outline: 'none'
                  }}
                />
              </div>
            </div>
          </div>

          {/* Ngày dự kiến & Thời gian thuê */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                {requestType === 'viewing' ? 'Ngày hẹn xem nhà' : 'Ngày dự kiến dọn vào'}
              </label>
              <input
                type="date"
                min={todayStr}
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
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
                <option value="1">1 tháng</option>
                <option value="3">3 tháng</option>
                <option value="6">6 tháng</option>
                <option value="12">1 năm (12 tháng)</option>
                <option value="24">Dài hạn (2 năm)</option>
              </select>
            </div>
          </div>

          {/* Câu hỏi gợi ý nhanh */}
          <div style={{ marginBottom: '12px' }}>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Gợi ý nhanh nội dung:</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
              {quickMessages.map((msg, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMessage(msg)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    fontSize: '11.5px',
                    color: '#475569',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  + {msg}
                </button>
              ))}
            </div>
          </div>

          {/* Lời nhắn chi tiết */}
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Nội dung lời nhắn gửi chủ nhà
            </label>
            <textarea
              rows="3"
              placeholder="Nhập yêu cầu chi tiết hoặc thời gian bạn có thể nghe điện thoại/WhatsApp..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical'
              }}
            />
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
                padding: '10px 22px',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: '700',
                cursor: submitting ? 'not-allowed' : 'pointer'
              }}
            >
              {submitting ? (
                <>
                  <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} /> Đang gửi...
                </>
              ) : (
                <>
                  <Send size={15} /> Gửi yêu cầu ngay
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

