import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Heart } from 'lucide-react';

export default function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '1rem' }}>
              <img
                src="/logo.png"
                alt="Vietual Logo"
                style={{ height: '40px', width: 'auto', objectFit: 'contain', borderRadius: '6px' }}
              />
              <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--heading-color)', letterSpacing: '-0.02em' }}>
                Vietual
              </span>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', maxWidth: '320px', lineHeight: 1.65 }}>
              {t('footer.about_text')}
            </p>
            <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary)', marginTop: '0.75rem' }}>
              Contact us: <a href="tel:0358967246" style={{ color: 'var(--primary)' }}>0358967246</a>
            </p>
          </div>

          <div>
            <h4 style={{ fontSize: '0.96rem', marginBottom: '1rem', color: 'var(--heading-color)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('footer.quick_links')}
            </h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.9rem' }}>
              <li><Link to="/categories/visa-legal" style={{ color: 'var(--text-secondary)' }}>{t('categories.visa')}</Link></li>
              <li><Link to="/categories/food-culture" style={{ color: 'var(--text-secondary)' }}>{t('categories.food')}</Link></li>
              <li><Link to="/categories/transport" style={{ color: 'var(--text-secondary)' }}>{t('categories.transport')}</Link></li>
              <li><Link to="/categories/housing" style={{ color: 'var(--text-secondary)' }}>{t('categories.housing')}</Link></li>
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '0.96rem', marginBottom: '1rem', color: 'var(--accent-red)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('footer.emergency')}
            </h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.9rem' }}>
              <li><a href="tel:115" style={{ color: 'var(--text-secondary)' }}>&#128657; {t('emergency_hub.ambulance')} 115</a></li>
              <li><a href="tel:113" style={{ color: 'var(--text-secondary)' }}>&#128682; {t('emergency_hub.police')} 113</a></li>
              <li><a href="tel:114" style={{ color: 'var(--text-secondary)' }}>&#128657; {t('emergency_hub.fire')} 114</a></li>
              <li><Link to="/emergency" style={{ color: 'var(--primary)', fontWeight: 700 }}>{t('emergency_hub.btn_view_directory')} &rarr;</Link></li>
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '0.96rem', marginBottom: '1rem', color: 'var(--heading-color)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('footer.community_title', 'Community')}
            </h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '0.85rem', lineHeight: 1.6 }}>
              {t('footer.community_desc', 'Expats living & thriving in Vietnam.')}
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="nav-logo-badge">Hà Nội</span>
              <span className="nav-logo-badge">Đà Nẵng</span>
              <span className="nav-logo-badge">TP.HCM</span>
            </div>
          </div>
        </div>

        <div style={{
          borderTop: '1px solid var(--border-color)',
          paddingTop: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.85rem',
          color: 'var(--text-muted)',
          flexWrap: 'wrap',
          gap: '1rem',
        }}>
          <div>{t('footer.copyright')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span>{t('footer.made_with', 'Made with')}</span>
            <Heart size={14} style={{ color: '#ef4444', fill: '#ef4444' }} />
            <span>{t('footer.for_expats', 'for Travelers & Expats in Vietnam')}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
