import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { 
  AlertTriangle, X, UploadCloud, Clock, DollarSign, Info
} from 'lucide-react';
import { createBookingDispute } from '../api/bookings';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import { notify } from '../utils/notify';

export default function CustomerDisputeModal({ isOpen, booking, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [reasonCategory, setReasonCategory] = useState('not_as_described');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requestedRefund, setRequestedRefund] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [loading, setLoading] = useState(false);

  const dynamicTexts = useMemo(() => {
    if (!booking) return [];
    const latest = booking.latest_dispute;
    return [
      booking.tour_title,
      latest?.reason_category_display,
      latest?.title,
      latest?.description,
    ].filter(Boolean);
  }, [booking]);

  const { tr } = useAutoTranslate(dynamicTexts);

  useEffect(() => {
    if (booking) {
      setTitle('');
      setDescription('');
      setReasonCategory('not_as_described');
      setRequestedRefund(booking.total_amount ? String(Math.round(booking.total_amount)) : '');
      setSelectedFiles([]);
      setPreviewUrls([]);
    }
  }, [booking]);

  if (!isOpen || !booking) return null;

  const reasonOptions = [
    { value: 'not_as_described', label: t('booking_modals.dispute_reason_1', 'Dịch vụ không đúng như mô tả / cam kết ban đầu') },
    { value: 'provider_no_show', label: t('booking_modals.dispute_reason_2', 'Nhà cung cấp / Hướng dẫn viên không đón, không xuất hiện') },
    { value: 'unauthorized_fees', label: t('booking_modals.dispute_reason_3', 'Bị ép đóng thêm phụ phí trái phép ngoài thỏa thuận') },
    { value: 'poor_quality', label: t('booking_modals.dispute_reason_4', 'Cơ sở vật chất quá kém / không đảm bảo an toàn, vệ sinh') },
    { value: 'bad_attitude', label: t('booking_modals.dispute_reason_5', 'Thái độ phục vụ thô bạo / xúc phạm khách hàng') },
    { value: 'other', label: t('booking_modals.dispute_reason_other', 'Lý do khác') },
  ];

  const totalAmount = Number(booking.total_amount || 0);
  const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';
  const isAlreadyDisputed = booking.is_disputed || booking.dispute_status === 'pending';
  const latestDispute = booking.latest_dispute;

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    // Giới hạn tối đa 5 file ảnh
    const updatedFiles = [...selectedFiles, ...files].slice(0, 5);
    setSelectedFiles(updatedFiles);

    const urls = updatedFiles.map(f => URL.createObjectURL(f));
    setPreviewUrls(urls);
  };

  const handleRemoveFile = (index) => {
    const updatedFiles = selectedFiles.filter((_, idx) => idx !== index);
    setSelectedFiles(updatedFiles);
    const urls = updatedFiles.map(f => URL.createObjectURL(f));
    setPreviewUrls(urls);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim() || description.trim().length < 10) {
      notify.error('Vui lòng nhập mô tả', 'Nội dung phản ánh cần có ít nhất 10 ký tự để Admin có đủ thông tin xem xét.');
      return;
    }

    try {
      setLoading(true);
      const formData = new FormData();
      formData.append('reason_category', reasonCategory);
      formData.append('title', title.trim() || `${reasonOptions.find(o => o.value === reasonCategory)?.label} - #${booking.id}`);
      formData.append('description', description.trim());
      formData.append('requested_refund_amount', requestedRefund || String(totalAmount));

      selectedFiles.forEach((file) => {
        formData.append('evidence_files', file);
      });

      const res = await createBookingDispute(booking.id, formData);
      notify.success('Gửi khiếu nại thành công!', res.message || 'Quản trị viên đang xem xét đối soát và sẽ giải quyết hoàn tiền cho bạn.');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      notify.error('Gửi khiếu nại thất bại', err.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      backdropFilter: 'blur(5px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '580px',
        maxHeight: '90vh',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #fee2e2',
          backgroundColor: isAlreadyDisputed ? '#fff7ed' : '#fef2f2',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: isAlreadyDisputed ? '#ffedd5' : '#fee2e2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isAlreadyDisputed ? '#ea580c' : '#dc2626'
            }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                {isAlreadyDisputed
                  ? t('booking_modals.dispute_progress_title', 'Tiến độ Xử lý Khiếu nại')
                  : t('booking_modals.dispute_new_title', 'Báo cáo sự cố / Khiếu nại dịch vụ')}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                #{booking.id} — {tr(booking.tour_title) || t('common.service', 'Dịch vụ')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: '4px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {isAlreadyDisputed ? (
            /* TRẠNG THÁI KHIẾU NẠI ĐANG XỬ LÝ */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{
                padding: '14px 16px',
                borderRadius: '10px',
                backgroundColor: '#fff7ed',
                border: '1px solid #fed7aa',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px'
              }}>
                <Clock size={18} color="#ea580c" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#9a3412' }}>
                    {t('booking_modals.dispute_pending_title', 'Hồ sơ đang chờ Quản trị viên Sàn thẩm định')}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#c2410c', marginTop: '4px', lineHeight: 1.5 }}>
                    {t('booking_modals.dispute_pending_desc', 'Sàn đang đối chiếu dẫn chứng với Nhà cung cấp và sẽ hoàn tiền trực tiếp về thẻ thanh toán Visa/Mastercard của bạn nếu khiếu nại hợp lệ. Dòng tiền giải ngân đang được tạm đóng băng để bảo vệ bạn.')}
                  </div>
                </div>
              </div>

              {latestDispute && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.88rem' }}>
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase' }}>{t('booking_modals.dispute_reason_label', 'Lý do phản ánh')}</span>
                    <div style={{ fontWeight: 700, color: '#dc2626', marginTop: '2px' }}>
                      {tr(latestDispute.reason_category_display || latestDispute.title)}
                    </div>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase' }}>{t('booking_modals.dispute_detail_label', 'Nội dung chi tiết')}</span>
                    <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', marginTop: '4px', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                      {tr(latestDispute.description)}
                    </div>
                  </div>

                  {latestDispute.evidence_images?.length > 0 && (
                    <div>
                      <span style={{ color: '#64748b', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px', display: 'block' }}>
                        {t('booking_modals.dispute_evidence_sent', 'Dẫn chứng đã gửi')} ({latestDispute.evidence_images.length})
                      </span>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: '8px' }}>
                        {latestDispute.evidence_images.map((img, idx) => (
                          <a key={idx} href={img} target="_blank" rel="noopener noreferrer" style={{ display: 'block', borderRadius: '6px', overflow: 'hidden', border: '1px solid #cbd5e1', height: '70px' }}>
                            <img src={img} alt="Evidence" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {latestDispute.requested_refund_amount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <span style={{ color: '#64748b' }}>{t('booking_modals.dispute_requested_refund', 'Số tiền bạn yêu cầu bồi hoàn:')}</span>
                      <strong style={{ color: '#dc2626' }}>{formatVND(latestDispute.requested_refund_amount)}</strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* FORM GỬI BÁO CÁO KHIẾU NẠI MỚI */
            <form id="dispute-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{
                padding: '12px 14px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                fontSize: '0.8rem',
                color: '#1e40af',
                lineHeight: 1.5,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}>
                <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Quyền gửi khiếu nại báo cáo hoàn tiền có hiệu lực <strong>từ sau giờ khởi hành</strong> và trong vòng <strong>02 ngày (48 giờ)</strong> kể từ khi Nhà cung cấp xác nhận hoàn thành dịch vụ
                  {booking.dispute_deadline_at ? (
                    <> (Hạn chót: <strong>{new Date(booking.dispute_deadline_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}</strong>)</>
                  ) : null}. Vui lòng đính kèm hình ảnh bằng chứng rõ ràng để Admin hỗ trợ hoàn tiền nhanh nhất.
                </span>
              </div>

              {/* Phân loại lý do */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  {t('booking_modals.dispute_issue_label', 'Vấn đề bạn gặp phải')} <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <select
                  value={reasonCategory}
                  onChange={(e) => setReasonCategory(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    backgroundColor: '#fff',
                    color: '#0f172a'
                  }}
                >
                  {reasonOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Mô tả chi tiết */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  {t('booking_modals.dispute_desc_label', 'Mô tả chi tiết sự việc')} <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('booking_modals.dispute_desc_placeholder', 'Vui lòng mô tả cụ thể điểm sai khác so với cam kết ban đầu, thời điểm xảy ra sự cố, và các trao đổi với đối tác (nếu có)...')}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    lineHeight: 1.5,
                    resize: 'vertical'
                  }}
                />
              </div>

              {/* Tải ảnh dẫn chứng */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  {t('booking_modals.dispute_evidence_label', 'Dẫn chứng hình ảnh / hóa đơn (Tối đa 5 ảnh)')}
                </label>
                <div style={{
                  border: '2px dashed #cbd5e1',
                  borderRadius: '10px',
                  padding: '16px',
                  textAlign: 'center',
                  backgroundColor: '#f8fafc',
                  cursor: 'pointer',
                  position: 'relative'
                }}>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleFileChange}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      opacity: 0,
                      cursor: 'pointer'
                    }}
                  />
                  <UploadCloud size={24} style={{ color: '#64748b', margin: '0 auto 6px' }} />
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0f172a' }}>
                    {t('booking_modals.dispute_upload_cta', 'Bấm để chọn ảnh từ thiết bị')}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                    PNG, JPG, JPEG
                  </div>
                </div>

                {previewUrls.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                    {previewUrls.map((url, idx) => (
                      <div key={idx} style={{ position: 'relative', width: '70px', height: '70px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                        <img src={url} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            background: 'rgba(0,0,0,0.6)',
                            border: 'none',
                            borderRadius: '50%',
                            width: '20px',
                            height: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                            cursor: 'pointer'
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Yêu cầu bồi hoàn */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  {t('booking_modals.dispute_refund_input', 'Số tiền bạn đề xuất hoàn lại (VND)')}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    min="0"
                    max={totalAmount}
                    value={requestedRefund}
                    onChange={(e) => setRequestedRefund(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px 9px 36px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: '#0f172a'
                    }}
                  />
                  <DollarSign size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', marginTop: '4px' }}>
                  <span>{t('booking_modals.dispute_max_refund', 'Tối đa')}: {formatVND(totalAmount)} (100%)</span>
                  <button
                    type="button"
                    onClick={() => setRequestedRefund(String(Math.round(totalAmount)))}
                    style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                  >
                    {t('booking_modals.dispute_full_refund', 'Hoàn toàn bộ 100%')}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid #e2e8f0',
          backgroundColor: '#f8fafc',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px'
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              color: '#334155',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            {isAlreadyDisputed ? t('common.close', 'Đóng') : t('common.cancel', 'Hủy bỏ')}
          </button>

          {!isAlreadyDisputed && (
            <button
              type="submit"
              form="dispute-form"
              disabled={loading}
              style={{
                padding: '9px 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#dc2626',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 6px rgba(220, 38, 38, 0.3)'
              }}
            >
              <AlertTriangle size={14} />
              {loading ? t('common.sending', 'Đang gửi...') : t('booking_modals.dispute_submit', 'Gửi Báo cáo Khiếu nại')}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
