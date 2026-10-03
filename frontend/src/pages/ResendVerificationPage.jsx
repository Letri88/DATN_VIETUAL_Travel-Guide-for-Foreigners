import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Send, Mail, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { authAPI } from '../api/auth';

export default function ResendVerificationPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await authAPI.resendVerification({ email: email.trim() });
      setSubmitted(true);
      toast.success('Activation link sent! Please check your inbox.');
    } catch (err) {
      const msg = err.response?.data?.message
        || err.response?.data?.detail
        || 'An error occurred. Please try again.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-wrapper">
            <Send size={28} />
          </div>
          <h1>{t('auth.resend_title')}</h1>
          <p className="auth-subtitle">{t('auth.resend_subtitle')}</p>
        </div>

        {submitted ? (
          <div className="verification-notice-card">
            <CheckCircle2 size={40} style={{ margin: '0 auto 12px auto', color: 'var(--primary)' }} />
            <h3 style={{ color: 'var(--primary)', margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>
              Check your inbox
            </h3>
            <p style={{ color: 'var(--text-primary)', fontSize: '0.95rem', lineHeight: '1.6', margin: '0 0 20px 0' }}>
              If <strong>{email}</strong> exists in our system and is not yet activated, a new activation link has been sent.
            </p>
            <Link to="/login" className="btn btn-primary btn-block" style={{ textDecoration: 'none' }}>
              {t('auth.btn_login')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="email">{t('auth.email_label')}</label>
              <div className="input-with-icon">
                <Mail className="input-icon" size={18} />
                <input
                  type="email"
                  id="email"
                  placeholder="yourname@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
              {loading ? t('auth.btn_resending') : t('auth.btn_resend')}
            </button>
          </form>
        )}

        <div className="auth-footer">
          <p>
            <Link to="/login" className="auth-link">
              {t('auth.btn_login')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
