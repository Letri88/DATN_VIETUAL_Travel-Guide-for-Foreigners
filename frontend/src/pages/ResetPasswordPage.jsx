import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Lock, Mail, KeyRound, Eye, EyeOff, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { authAPI } from '../api/auth';
import notify from '../utils/notify';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get('token') || '';
  const urlEmail = searchParams.get('email') || '';

  const [mode, setMode] = useState(urlToken ? 'token' : 'otp');
  const [email, setEmail] = useState(urlEmail);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify.warning(t('auth.reset_pwd_min', 'Mật khẩu mới phải có ít nhất 8 ký tự.'));
      return;
    }
    if (newPassword !== confirmPassword) {
      notify.warning(t('auth.reset_pwd_mismatch', 'Mật khẩu xác nhận không khớp.'));
      return;
    }

    const payload =
      mode === 'token' && urlToken
        ? { token: urlToken, new_password: newPassword, confirm_password: confirmPassword }
        : { email: email.trim(), otp_code: otpCode.trim(), new_password: newPassword, confirm_password: confirmPassword };

    if (mode === 'otp' && (!payload.email || payload.otp_code.length < 6)) {
      notify.warning(t('auth.reset_otp_required', 'Vui lòng nhập đầy đủ Email và mã OTP 6 chữ số.'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await authAPI.resetPassword(payload);
      setDone(true);
      notify.success(
        t('auth.reset_success_title', 'Đặt lại mật khẩu thành công!'),
        res?.message || t('auth.reset_success_desc', 'Bạn có thể đăng nhập bằng mật khẩu mới.')
      );
      setTimeout(() => navigate('/login'), 1600);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        t('auth.reset_error', 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra lại mã OTP hoặc liên kết.');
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
          maxWidth: '470px',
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

        <h1 style={{ margin: '0 0 6px', fontSize: '1.38rem', fontWeight: 800, color: 'var(--heading-color, #0f172a)' }}>
          {t('auth.reset_title', 'Đặt lại mật khẩu mới')}
        </h1>
        <p style={{ margin: '0 0 18px', fontSize: '0.84rem', color: 'var(--text-secondary, #64748b)' }}>
          {mode === 'token' && urlToken
            ? t('auth.reset_token_subtitle', 'Liên kết khôi phục hợp lệ. Hãy nhập mật khẩu mới cho tài khoản của bạn.')
            : t('auth.reset_otp_subtitle', 'Nhập Email, mã OTP 6 chữ số đã gửi về hộp thư và mật khẩu mới.')}
        </p>

        {urlToken && (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <button
              type="button"
              onClick={() => setMode('token')}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '8px',
                border: mode === 'token' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                backgroundColor: mode === 'token' ? '#f0f9ff' : '#ffffff',
                color: mode === 'token' ? '#0369a1' : '#475569',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              {t('auth.reset_via_link', 'Dùng liên kết Email')}
            </button>
            <button
              type="button"
              onClick={() => setMode('otp')}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '8px',
                border: mode === 'otp' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                backgroundColor: mode === 'otp' ? '#f0f9ff' : '#ffffff',
                color: mode === 'otp' ? '#0369a1' : '#475569',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              {t('auth.reset_via_otp', 'Nhập mã OTP 6 số')}
            </button>
          </div>
        )}

        {done ? (
          <div
            style={{
              padding: '18px',
              borderRadius: '14px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              textAlign: 'center',
              color: '#065f46',
            }}
          >
            <CheckCircle2 size={32} color="#059669" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
              {t('auth.reset_success_title', 'Đặt lại mật khẩu thành công!')}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.82rem' }}>
              {t('auth.redirecting_login', 'Đang chuyển về trang đăng nhập...')}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {mode === 'otp' && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)', marginBottom: '5px' }}>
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
                        padding: '10px 12px 10px 38px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-color, #cbd5e1)',
                        fontSize: '0.9rem',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)', marginBottom: '5px' }}>
                    {t('auth.otp_label', 'Mã OTP (6 chữ số)')}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <KeyRound size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '10px 12px 10px 38px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-color, #cbd5e1)',
                        fontSize: '1rem',
                        fontWeight: 800,
                        letterSpacing: '4px',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)', marginBottom: '5px' }}>
                {t('auth.new_password_label', 'Mật khẩu mới (tối thiểu 8 ký tự)')}
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 38px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: '#64748b',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)', marginBottom: '5px' }}>
                {t('auth.confirm_password_label', 'Xác nhận mật khẩu mới')}
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px 10px 38px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    fontSize: '0.9rem',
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
                marginTop: '4px',
                padding: '12px 18px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: submitting ? '#94a3b8' : '#0284c7',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.92rem',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? t('common.processing', 'Đang xử lý...') : t('auth.reset_submit', 'Xác nhận đặt lại mật khẩu')}
            </button>

            <div style={{ textAlign: 'center', fontSize: '0.8rem', color: '#64748b' }}>
              <Link to="/forgot-password" style={{ color: '#0284c7', fontWeight: 700, textDecoration: 'none' }}>
                {t('auth.resend_otp_link', 'Chưa nhận được mã? Gửi lại yêu cầu')}
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
