import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, XCircle, Loader2, ArrowRight } from 'lucide-react';
import { authAPI } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import notify from '../utils/notify';

export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();
  const verifyAttempted = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage('No verification token found. Please use the link from your email.');
      notify.error('Thiếu mã xác thực', 'Vui lòng sử dụng đúng đường dẫn xác thực được gửi trong email.');
      return;
    }

    if (verifyAttempted.current) return;
    verifyAttempted.current = true;

    const verifyToken = async () => {
      try {
        const response = await authAPI.verifyEmail({ token });
        setStatus('success');

        const verifiedUser = response.data?.user || response.user;
        if (response.data?.tokens && response.data?.user) {
          login(response.data.user, response.data.tokens);
        } else if (response.user && response.tokens) {
          login(response.user, response.tokens);
        }

        notify.authSuccess(verifiedUser, t('auth.verify_success', 'Kích hoạt tài khoản thành công!'));

        setTimeout(() => {
          navigate('/', { replace: true });
        }, 2500);
      } catch (err) {
        setStatus('error');
        const msg = err.response?.data?.message
          || err.response?.data?.detail
          || 'Verification token is invalid or has expired.';
        setErrorMessage(msg);
        notify.error('Xác thực email thất bại', msg);
      }
    };

    verifyToken();
  }, [token]);

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        {status === 'loading' && (
          <div style={{ padding: '32px 0' }}>
            <Loader2 size={48} className="animate-spin" color="var(--primary)" style={{ margin: '0 auto 16px auto' }} />
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
              {t('auth.verify_loading')}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              Please wait while we activate your account.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div style={{ padding: '24px 0' }}>
            <div style={{
              display: 'inline-flex',
              padding: '16px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              marginBottom: '16px'
            }}>
              <CheckCircle2 size={48} />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)', marginBottom: '8px' }}>
              {t('auth.verify_success')}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '24px' }}>
              Your email has been verified. You will be redirected to the home page shortly...
            </p>

            <Link to="/" className="btn btn-primary" style={{ textDecoration: 'none' }}>
              {t('nav.home')} <ArrowRight size={16} />
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div style={{ padding: '24px 0' }}>
            <div style={{
              display: 'inline-flex',
              padding: '16px',
              borderRadius: '50%',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              color: '#ef4444',
              marginBottom: '16px'
            }}>
              <XCircle size={48} />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#dc2626', marginBottom: '8px' }}>
              {t('auth.verify_error')}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '24px' }}>
              {errorMessage}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link to="/resend-verification" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                {t('auth.btn_resend')}
              </Link>
              <Link to="/login" style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textDecoration: 'none', marginTop: '6px' }}>
                {t('nav.login')}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
