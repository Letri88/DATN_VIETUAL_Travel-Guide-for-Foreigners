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
          {/* Brand Info */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <img
                src="/logo.png"
                alt="Vietual Logo"
                style={{
                  height: '46px',
                  width: 'auto',
                  objectFit: 'contain',
                  borderRadius: '6px',
                }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.5px' }}>
                  Vietual
                </span>
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.5px' }}>
                  COME VIET. GET VIET.
                </span>
              </div>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', maxWidth: '320px', lineHeight: 1.6 }}>
              {t('footer.about_text')}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>{t('footer.quick_links')}</h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
              <li><Link to="/categories/visa-legal" style={{ color: 'var(--text-secondary)' }}>{t('categories.visa')}</Link></li>
              <li><Link to="/categories/food-culture" style={{ color: 'var(--text-secondary)' }}>{t('categories.food')}</Link></li>
              <li><Link to="/categories/transport" style={{ color: 'var(--text-secondary)' }}>{t('categories.transport')}</Link></li>
              <li><Link to="/categories/housing" style={{ color: 'var(--text-secondary)' }}>{t('categories.housing')}</Link></li>
            </ul>
          </div>

          {/* Emergency Section */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--accent-red)' }}>{t('footer.emergency')}</h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
              <li><a href="tel:115" style={{ color: 'var(--text-secondary)' }}>🚑 Cấp cứu 115</a></li>
              <li><a href="tel:113" style={{ color: 'var(--text-secondary)' }}>👮 Cảnh sát 113</a></li>
              <li><a href="tel:114" style={{ color: 'var(--text-secondary)' }}>🚒 Cứu hỏa 114</a></li>
              <li><Link to="/emergency" style={{ color: 'var(--primary)', fontWeight: 600 }}>Tất cả số liên hệ →</Link></li>
            </ul>
          </div>

          {/* Support & Community */}
          <div>
            <h4 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>Cộng đồng</h4>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              Cộng đồng người nước ngoài sống và trải nghiệm tại Việt Nam.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <span className="nav-logo-badge" style={{ background: 'var(--primary)' }}>Hà Nội</span>
              <span className="nav-logo-badge" style={{ background: 'var(--accent-gold)' }}>Đà Nẵng</span>
              <span className="nav-logo-badge" style={{ background: 'var(--accent-red)' }}>TP.HCM</span>
            </div>
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid var(--border-color)',
            paddingTop: '1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>{t('footer.copyright')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span>Made with</span>
            <Heart size={14} style={{ color: '#ef4444', fill: '#ef4444' }} />
            <span>for Travelers & Expats in Vietnam</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
