import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogIn, User, Lock, Loader2, MapPin } from 'lucide-react';
import { authAPI } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const dialog = useDialog();

  const redirectPath = location.state?.from?.pathname || '/';

  const performRedirect = (user) => {
    if (user?.role === 'admin' || user?.role === 'superadmin') {
      navigate('/admin/dashboard', { replace: true });
    } else if (user?.role === 'provider') {
      navigate('/provider/dashboard', { replace: true });
    } else {
      navigate(redirectPath, { replace: true });
    }
  };

  // Ref cho div Google render nút vào
  const googleBtnRef = useRef(null);

  // Callback xử lý credential từ Google
  const handleGoogleCredential = async (response) => {
    if (!response.credential) {
      notify.error('Xác thực Google chưa hoàn tất', 'Không nhận được thông tin từ Google. Vui lòng thử lại.');
      return;
    }
    setSocialLoading('google');
    try {
      const res = await authAPI.loginGoogle({ token: response.credential });
      if (res.user) {
        login(res.user, res.tokens);
        notify.authSuccess(res.user, 'Đăng nhập Google thành công!');
        performRedirect(res.user);
      }
    } catch (err) {
      console.error('Google login error:', err);
      const msg = (err && err.response && err.response.data && err.response.data.message) || 'Đăng nhập Google thất bại. Vui lòng thử lại.';
      notify.error('Đăng nhập thất bại', msg);
    } finally {
      setSocialLoading(null);
    }
  };

  // Khởi tạo và render Google Button khi component mount
  useEffect(() => {
    const initGoogleBtn = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
        callback: handleGoogleCredential,
        ux_mode: 'popup',
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        type: 'standard',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: '100%',
        text: 'signin_with',
        locale: 'vi',
      });
    };

    // Nếu GSI đã load thì init ngay, nếu chưa thì đợi script load
    if (window.google?.accounts?.id) {
      initGoogleBtn();
    } else {
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(interval);
          initGoogleBtn();
        }
      }, 200);
      return () => clearInterval(interval);
    }
  }, []);


  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) return;
    setLoading(true);
    try {
      const res = await authAPI.login({ identifier: identifier.trim(), password });
      if (res.user) {
        login(res.user, res.tokens);
        notify.authSuccess(res.user, t('auth.login_success', 'Đăng nhập thành công!'));
        performRedirect(res.user);
      }
    } catch (err) {
      const res = err.response?.data;
      if (res?.code === 'EMAIL_NOT_VERIFIED' || res?.detail?.includes('verified')) {
        setUnverifiedEmail(identifier.trim());
        notify.warning('Tài khoản chưa kích hoạt email', t('auth.unverified_notice'));
      } else {
        const msg = res?.detail || res?.message || err.message || 'Thông tin đăng nhập không chính xác.';
        notify.error('Đăng nhập không thành công', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    try {
      await authAPI.resendVerification({ email: unverifiedEmail });
      notify.success('Đã gửi lại email xác thực', 'Vui lòng kiểm tra hộp thư đến (hoặc mục Spam) của bạn.');
    } catch {
      notify.error('Không thể gửi lại email', 'Vui lòng thử lại sau ít phút.');
    } finally {
      setResending(false);
    }
  };

  const handleFacebookLogin = async () => {
    setSocialLoading('facebook');
    try {
      if (window.FB) {
        window.FB.login(async (response) => {
          if (response.authResponse) {
            const res = await authAPI.loginFacebook({ token: response.authResponse.accessToken });
            if (res.user) {
              login(res.user, res.tokens);
              notify.authSuccess(res.user, 'Đăng nhập Facebook thành công!');
              performRedirect(res.user);
            }
          } else {
            notify.warning('Đã hủy đăng nhập Facebook', 'Bạn đã đóng cửa sổ xác thực Facebook.');
          }
        }, { scope: 'email,public_profile' });
      } else {
        const travelerEmail = await dialog.prompt({
          title: 'Đăng nhập nhanh qua Facebook',
          message: 'Nhập địa chỉ email tài khoản Facebook của bạn để tiếp tục:',
          label: 'Email Facebook',
          inputType: 'email',
          defaultValue: 'traveler@gmail.com',
          placeholder: 'example@gmail.com',
          confirmText: 'Tiếp tục đăng nhập',
          variant: 'primary',
        });
        if (!travelerEmail) { setSocialLoading(null); return; }
        const res = await authAPI.loginFacebook({
          email: travelerEmail.trim(),
          full_name: 'Facebook Nomad Traveler',
          provider_id: `fb_${Date.now()}`
        });
        if (res.user) {
          login(res.user, res.tokens);
          notify.authSuccess(res.user, 'Đăng nhập Facebook thành công!');
          performRedirect(res.user);
        }
      }
    } catch (err) {
      console.error('Facebook login error:', err);
      notify.error('Đăng nhập Facebook thất bại', 'Vui lòng kiểm tra lại kết nối và thử lại.');
    } finally {
      setSocialLoading(null);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside
          className="auth-showcase"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?auto=format&fit=crop&w=1200&q=85')",
          }}
        >
          <div className="auth-showcase-content">
            <div className="auth-showcase-pill">
              <MapPin size={14} style={{ color: '#7dd3fc' }} />
              <span>{t('auth.login_showcase_pill')}</span>
            </div>
            <h2 className="auth-showcase-title">{t('auth.login_showcase_title')}</h2>
            <p className="auth-showcase-desc">
              {t('auth.login_showcase_desc')}
            </p>
          </div>
        </aside>

        <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-wrapper">
            <LogIn size={28} />
          </div>
          <h1>{t('auth.login_title')}</h1>
          <p className="auth-subtitle">{t('auth.login_subtitle')}</p>
        </div>

        {unverifiedEmail && (
          <div style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-md)',
            marginBottom: '1.25rem',
            fontSize: '0.88rem',
            color: '#b45309',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px'
          }}>
            <span>{t('auth.unverified_notice')}</span>
            <button
              onClick={handleResend}
              disabled={resending}
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                color: 'var(--primary)',
                fontWeight: 700,
                cursor: 'pointer',
                textDecoration: 'underline',
                padding: 0
              }}
            >
              {resending ? t('auth.btn_resending') : t('auth.resend_btn')}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="identifier">{t('auth.identifier_label')}</label>
            <div className="input-with-icon">
              <User className="input-icon" size={18} />
              <input
                type="text"
                id="identifier"
                placeholder={`${t('auth.email_label')} / username`}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <label htmlFor="password" style={{ marginBottom: 0 }}>{t('auth.password_label')}</label>
              <Link
                to="/forgot-password"
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--primary, #0284c7)',
                  textDecoration: 'none',
                }}
              >
                {t('auth.forgot_link', 'Quên mật khẩu?')}
              </Link>
            </div>
            <div className="input-with-icon">
              <Lock className="input-icon" size={18} />
              <input
                type="password"
                id="password"
                placeholder={t('auth.password_placeholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={loading}
            style={{ marginTop: '0.5rem' }}
          >
            {loading ? t('auth.btn_logging_in') : t('auth.btn_login')}
          </button>
        </form>

        <div className="social-login-divider">
          <span>{t('auth.or_social')}</span>
        </div>

        <div className="social-login-buttons">
          {/* Google Sign-In Button - rendered by Google GSI SDK */}
          <div
            ref={googleBtnRef}
            style={{
              width: '100%',
              minHeight: '44px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Google GSI sẽ inject nút vào đây */}
            {!window.google?.accounts?.id && (
              <span style={{ fontSize: '13px', color: '#64748b' }}>Đang tải Google Sign-In...</span>
            )}
          </div>
          <button
            type="button"
            className="btn-social"
            onClick={handleFacebookLogin}
            disabled={socialLoading !== null}
            style={{ color: '#1877F2' }}
          >
            {socialLoading === 'facebook' ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
            )}
            Facebook
          </button>
        </div>

                <div className="auth-footer">
          <p>
            {t('auth.no_account')}{' '}
            <Link to="/register" className="auth-link">
              {t('auth.btn_register')}
            </Link>
          </p>
          <p style={{ marginTop: '0.5rem' }}>
            {t('auth.provider_prompt')}{' '}
            <Link to="/register-provider" className="auth-link" style={{ color: '#0891b2' }}>
              {t('auth.register_provider')}
            </Link>
          </p>
        </div>
        </div>
      </div>
    </div>
  );
}
