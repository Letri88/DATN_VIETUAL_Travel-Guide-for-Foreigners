import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus, User, Mail, Lock, Check, X, CheckCircle2, MapPin } from 'lucide-react';
import { authAPI } from '../api/auth';
import notify from '../utils/notify';

import { SUPPORTED_LANGUAGES } from '../i18n';

function getPasswordStrength(password, t) {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);
  const score = [hasMinLength, hasLetter, hasNumber, hasSpecial].filter(Boolean).length;

  const criteria = { minLength: hasMinLength, hasLetter, hasNumber, hasSpecial };
  if (score <= 1) return { label: t('auth.pwd_weak'), color: '#ef4444', percent: '25%', criteria };
  if (score === 2) return { label: t('auth.pwd_fair'), color: '#f97316', percent: '50%', criteria };
  if (score === 3) return { label: t('auth.pwd_good'), color: '#eab308', percent: '75%', criteria };
  return { label: t('auth.pwd_strong'), color: '#22c55e', percent: '100%', criteria };
}

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [registeredSuccess, setRegisteredSuccess] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    preferred_language: 'vi',
  });

  const strengthResult = formData.password ? getPasswordStrength(formData.password, t) : null;
  const passwordStrength = strengthResult || { label: '', color: '', percent: '0%', criteria: {} };
  const passwordCriteria = passwordStrength.criteria || {};

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      notify.warning('Thiếu thông tin bắt buộc', 'Vui lòng nhập đầy đủ địa chỉ email và mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        email: formData.email.trim(),
        password: formData.password,
        preferred_language: formData.preferred_language,
      };
      if (formData.username.trim()) {
        payload.username = formData.username.trim();
      }
      await authAPI.register(payload);
      setRegisteredSuccess({ email: formData.email.trim() });
      notify.success(
        t('auth.register_success', 'Đăng ký tài khoản thành công!'),
        `Email kích hoạt đã được gửi đến ${formData.email.trim()}.`
      );
    } catch (err) {
      const res = err.response?.data;
      let errorMsg = 'Không thể hoàn tất đăng ký. Vui lòng thử lại.';
      if (res && typeof res === 'object') {
        const firstKey = Object.keys(res)[0];
        if (firstKey) {
          const val = res[firstKey];
          errorMsg = Array.isArray(val) ? val[0] : String(val);
        }
      } else if (res?.message) {
        errorMsg = res.message;
      } else if (err.message) {
        errorMsg = err.message;
      }
      notify.error('Đăng ký chưa thành công', errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside
          className="auth-showcase"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=85')",
          }}
        >
          <div className="auth-showcase-content">
            <div className="auth-showcase-pill">
              <MapPin size={14} style={{ color: '#7dd3fc' }} />
              <span>{t('auth.register_showcase_pill')}</span>
            </div>
            <h2 className="auth-showcase-title">{t('auth.register_showcase_title')}</h2>
            <p className="auth-showcase-desc">
              {t('auth.register_showcase_desc')}
            </p>
          </div>
        </aside>

        <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-wrapper">
            <UserPlus size={28} />
          </div>
          <h1>{t('auth.register_title')}</h1>
          <p className="auth-subtitle">{t('auth.register_subtitle')}</p>
        </div>

        {registeredSuccess ? (
          <div className="verification-notice-card">
            <div style={{
              display: 'inline-flex',
              padding: '12px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              marginBottom: '16px'
            }}>
              <CheckCircle2 size={36} />
            </div>
            <h3 style={{ color: 'var(--primary)', margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>
              {t('auth.verify_title')}
            </h3>
            <p style={{ color: 'var(--text-primary)', fontSize: '0.95rem', lineHeight: '1.6', margin: '0 0 16px 0' }}>
              We sent an activation email to:<br />
              <strong>{registeredSuccess.email}</strong>
            </p>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0 0 20px 0' }}>
              Please check your inbox (or Spam/Junk folder) and click the activation link within 24 hours.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link to="/login" className="btn btn-primary btn-block" style={{ textDecoration: 'none' }}>
                {t('nav.login')}
              </Link>
              <Link to="/resend-verification" style={{ fontSize: '0.88rem', color: 'var(--primary)', textDecoration: 'underline' }}>
                Did not receive the email? Resend activation link
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="username">{t('auth.username_label')} - <em>{t('auth.username_optional')}</em></label>
              <div className="input-with-icon">
                <User className="input-icon" size={18} />
                <input
                  type="text"
                  id="username"
                  name="username"
                  placeholder="alex_vietual"
                  value={formData.username}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="email">{t('auth.email_label')} <span className="required">*</span></label>
              <div className="input-with-icon">
                <Mail className="input-icon" size={18} />
                <input
                  type="email"
                  id="email"
                  name="email"
                  placeholder="yourname@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">{t('auth.password_label')} <span className="required">*</span></label>
              <div className="input-with-icon">
                <Lock className="input-icon" size={18} />
                <input
                  type="password"
                  id="password"
                  name="password"
                  placeholder={t('auth.password_placeholder')}
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
              </div>

              {formData.password && (
                <div style={{ marginTop: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t('auth.pwd_strength')}</span>
                    <span style={{ fontWeight: 600, color: passwordStrength.color }}>{passwordStrength.label}</span>
                  </div>
                  <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{
                      width: passwordStrength.percent,
                      height: '100%',
                      backgroundColor: passwordStrength.color,
                      transition: 'width 0.3s ease, background-color 0.3s ease'
                    }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '8px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.minLength ? 'var(--primary)' : 'var(--text-muted)' }}>
                      {passwordCriteria.minLength ? <Check size={14} /> : <X size={14} />} {t('auth.crit_len')}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasLetter ? 'var(--primary)' : 'var(--text-muted)' }}>
                      {passwordCriteria.hasLetter ? <Check size={14} /> : <X size={14} />} {t('auth.crit_let')}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasNumber ? 'var(--primary)' : 'var(--text-muted)' }}>
                      {passwordCriteria.hasNumber ? <Check size={14} /> : <X size={14} />} {t('auth.crit_num')}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasSpecial ? 'var(--primary)' : 'var(--text-muted)' }}>
                      {passwordCriteria.hasSpecial ? <Check size={14} /> : <X size={14} />} {t('auth.crit_spe')}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="preferred_language">{t('auth.lang_label')}</label>
              <select
                id="preferred_language"
                name="preferred_language"
                value={formData.preferred_language}
                onChange={handleChange}
                className="select-input"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.flag} {lang.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: '0.75rem' }}
            >
              {loading ? t('auth.btn_registering') : t('auth.btn_register')}
            </button>
          </form>
        )}

        <div className="auth-footer">
          <p>
            {t('auth.have_account')}{' '}
            <Link to="/login" className="auth-link">
              {t('auth.btn_login')}
            </Link>
          </p>
        </div>
        </div>
      </div>
    </div>
  );
}
