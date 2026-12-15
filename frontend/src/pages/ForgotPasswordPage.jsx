import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, ArrowLeft, CheckCircle2, KeyRound, Send } from 'lucide-react';
import { authAPI } from '../api/auth';
import notify from '../utils/notify';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      notify.warning(t('auth.forgot_invalid_email', 'Vui lòng nhập địa chỉ email hợp lệ.'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await authAPI.forgotPassword(cleanEmail);
      setSent(true);
      notify.success(
        t('auth.forgot_sent_title', 'Đã gửi yêu cầu khôi phục'),
        res?.message || t('auth.forgot_sent_desc', 'Vui lòng kiểm tra hộp thư để lấy liên kết hoặc mã OTP 6 chữ số.')
      );
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        t('auth.forgot_error', 'Không thể gửi email khôi phục lúc này. Vui lòng thử lại.');
      notify.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        backgroundColor: 'var(--bg-main, #f8fafc)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: 'var(--bg-surface, #ffffff)',
          borderRadius: '20px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
          padding: '32px 28px',
        }}
      >
        <Link
          to="/login"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.84rem',
            fontWeight: 700,
            color: 'var(--text-secondary, #64748b)',
            textDecoration: 'none',
            marginBottom: '18px',
          }}
        >
          <ArrowLeft size={15} /> {t('auth.back_to_login', 'Quay lại đăng nhập')}
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#e0f2fe',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <KeyRound size={22} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--heading-color, #0f172a)' }}>
              {t('auth.forgot_title', 'Quên mật khẩu?')}
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary, #64748b)' }}>
              {t('auth.forgot_subtitle', 'Nhập email đã đăng ký để nhận liên kết và mã OTP 6 chữ số đặt lại mật khẩu.')}
            </p>
          </div>
        </div>

        {sent ? (
          <div
            style={{
              marginTop: '18px',
              padding: '18px',
              borderRadius: '14px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#065f46', fontWeight: 800, fontSize: '0.95rem' }}>
              <CheckCircle2 size={20} color="#059669" />
              {t('auth.forgot_check_inbox', 'Hãy kiểm tra hộp thư của bạn!')}
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#047857', lineHeight: 1.55 }}>
              {t(
                'auth.forgot_sent_hint',
                'Chúng tôi đã gửi liên kết đặt lại mật khẩu kèm mã OTP 6 chữ số (hiệu lực 15 phút) tới email của bạn. Bạn có thể bấm trực tiếp link trong email hoặc nhập mã OTP ngay bên dưới.'
              )}
            </p>
            <button
              type="button"
              onClick={() => navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`)}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              {t('auth.enter_otp_now', 'Nhập mã OTP & đặt lại mật khẩu ngay')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)', marginBottom: '6px' }}>
                {t('auth.email_label', 'Địa chỉ Email')}
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '11px 12px 11px 38px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    backgroundColor: 'var(--bg-surface, #ffffff)',
                    color: 'var(--text-primary, #0f172a)',
                    fontSize: '0.92rem',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                width: '100%',
                padding: '12px 18px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.92rem',
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <Send size={16} />
              {submitting ? t('common.sending', 'Đang gửi...') : t('auth.forgot_submit', 'Gửi link & mã OTP khôi phục')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
