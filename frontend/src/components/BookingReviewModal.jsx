import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Star, X, Sparkles, Send } from 'lucide-react';
import { submitBookingReview } from '../api/bookings';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import notify from '../utils/notify';

export default function BookingReviewModal({ isOpen, booking, onClose, onSubmitted }) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dynamicTexts = useMemo(() => (booking?.tour_title ? [booking.tour_title] : []), [booking]);
  const { tr } = useAutoTranslate(dynamicTexts);

  if (!isOpen || !booking) return null;

  const quickTags = [
    t('booking_modals.review_tag_1', 'Hướng dẫn viên nhiệt tình, thân thiện'),
    t('booking_modals.review_tag_2', 'Đón khách đúng giờ, chu đáo'),
    t('booking_modals.review_tag_3', 'Lịch trình hợp lý, đúng mô tả'),
    t('booking_modals.review_tag_4', 'Dịch vụ chất lượng, rất đáng tiền'),
    t('booking_modals.review_tag_5', 'Hỗ trợ ngôn ngữ tốt cho khách quốc tế'),
  ];

  const ratingLabels = {
    1: t('booking_modals.rating_1', 'Rất không hài lòng'),
    2: t('booking_modals.rating_2', 'Cần cải thiện nhiều'),
    3: t('booking_modals.rating_3', 'Bình thường, tạm ổn'),
    4: t('booking_modals.rating_4', 'Hài lòng, trải nghiệm tốt'),
    5: t('booking_modals.rating_5', 'Tuyệt vời! Rất đáng giới thiệu'),
  };

  const activeScore = hoverRating || rating;

  const handleToggleTag = (tag) => {
    setComment((prev) => {
      if (prev.includes(tag)) return prev;
      return prev.trim() ? `${prev.trim()}. ${tag}` : tag;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      notify.warning('Chưa chọn số sao', 'Vui lòng chọn mức đánh giá từ 1 đến 5 sao.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitBookingReview(booking.id, {
        rating,
        comment: comment.trim(),
      });
      notify.success('Gửi đánh giá thành công!', res.message || 'Cảm ơn bạn đã chia sẻ trải nghiệm trên Vietual.');
      setComment('');
      setRating(5);
      if (onSubmitted) onSubmitted(res.data);
      onClose();
    } catch (err) {
      notify.error('Không thể gửi đánh giá', err.response?.data?.message || 'Vui lòng thử lại sau.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '500px',
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.28)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '18px 22px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={20} color="#fbbf24" />
            <div>
              <h3 style={{ margin: 0, fontSize: '16.5px', fontWeight: 800 }}>{t('booking_modals.review_title', 'Đánh giá trải nghiệm dịch vụ')}</h3>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>#{booking.id} • {tr(booking.tour_title)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', display: 'flex' }}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '22px' }}>
          {/* Chấm 1-5 sao */}
          <div style={{ textAlign: 'center', marginBottom: '18px' }}>
            <div style={{ display: 'inline-flex', gap: '8px', marginBottom: '8px' }}>
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeScore;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: '4px',
                      transform: filled ? 'scale(1.08)' : 'scale(1)',
                      transition: 'transform 0.12s ease',
                    }}
                  >
                    <Star
                      size={34}
                      color={filled ? '#f59e0b' : '#cbd5e1'}
                      fill={filled ? '#fbbf24' : 'none'}
                    />
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#b45309' }}>
              {ratingLabels[activeScore]} ({activeScore}/5 ★)
            </div>
          </div>

          {/* Gợi ý nhanh */}
          <div style={{ marginBottom: '14px' }}>
            <span style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              {t('booking_modals.quick_tags_label', 'Gợi ý nhận xét nhanh:')}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {quickTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleToggleTag(tag)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  + {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Nhận xét chi tiết */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
              {t('booking_modals.review_comment_label', 'Chia sẻ cảm nhận thực tế của bạn:')}
            </label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t('booking_modals.review_placeholder', 'Hãy chia sẻ trải nghiệm về lịch trình, hướng dẫn viên, xe đưa đón để giúp các du khách khác nhé...')}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontFamily: 'inherit',
                resize: 'vertical',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              {t('booking_modals.later', 'Để sau')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 20px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '13.5px',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              <Send size={15} /> {submitting ? t('common.sending', 'Đang gửi...') : t('booking_modals.submit_review', 'Gửi đánh giá')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
