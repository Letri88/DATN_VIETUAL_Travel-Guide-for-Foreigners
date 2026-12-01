import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, Bot, Moon, Sun, User as UserIcon, LogIn, LogOut, Receipt } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import WalletWidget from './WalletWidget';
import NotificationBell from './NotificationBell';
import notify from '../utils/notify';

export default function Navbar({ onOpenEmergency }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();

  const handleLogout = () => {
    logout();
    notify.logout();
    navigate('/');
  };

  return (
    <nav className="navbar">
      <div className="container nav-container">
        <Link to="/" className="nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <img
            src="/logo.png"
            alt="Vietual Logo"
            style={{ height: '42px', width: 'auto', objectFit: 'contain', borderRadius: '6px' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.5px' }}>
              Vietual
            </span>
            <span style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.5px' }}>
              COME VIET. GET VIET.
            </span>
          </div>
        </Link>

        <ul className="nav-links">
          <li>
            <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}>
              {t('nav.home')}
            </Link>
          </li>
          <li>
            <Link to="/categories" className={`nav-link ${location.pathname.startsWith('/categories') ? 'active' : ''}`}>
              {t('nav.handbook')}
            </Link>
          </li>
          <li>
            <Link to="/services" className={`nav-link ${location.pathname.startsWith('/services') ? 'active' : ''}`}>
              {t('nav.services', 'Dịch vụ')}
            </Link>
          </li>
          <li>
            <Link to="/chat" className={`nav-link ${location.pathname === '/chat' ? 'active' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Bot size={16} />
              <span>{t('nav.chat', 'Trợ lý AI')}</span>
            </Link>
          </li>
          {isAuthenticated && (
            <li>
              <Link to="/my-bookings" className={`nav-link ${location.pathname === '/my-bookings' ? 'active' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Receipt size={16} />
                <span>{t('nav.my_bookings', 'Đơn của tôi')}</span>
              </Link>
            </li>
          )}
          <li>
            <Link to="/emergency" className={`nav-link ${location.pathname === '/emergency' ? 'active' : ''}`}>
              {t('nav.emergency')}
            </Link>
          </li>
        </ul>

        <div className="nav-actions">
          <button
            onClick={onOpenEmergency}
            className="btn btn-emergency pulse-emergency"
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
          >
            <ShieldAlert size={16} />
            <span>SOS 115/113</span>
          </button>

          <LanguageSwitcher />

          <button
            onClick={toggleTheme}
            className="btn-icon"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {isAuthenticated ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              {user?.role === 'provider' && <WalletWidget user={user} />}

              {/* Chuông thông báo & Lịch nhắc nhở tự động (Chức năng #14) */}
              <NotificationBell />

              <Link
                to={user?.role === 'provider' ? '/provider/dashboard' : '/profile'}
                className="btn btn-outline"
                style={{
                  padding: '0.45rem 0.9rem',
                  gap: '0.45rem',
                  borderColor: 'var(--primary)',
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                }}
                title={user?.role === 'provider' ? 'Quản lý doanh nghiệp' : t('nav.profile')}
              >
                <UserIcon size={16} />
                <span>{t('nav.greeting')}, {user?.username || user?.email?.split('@')[0]}!</span>
              </Link>
              <button
                onClick={handleLogout}
                className="btn-icon"
                title={t('nav.logout')}
                style={{ color: 'var(--accent-red)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-primary" style={{ padding: '0.45rem 1rem', fontSize: '0.9rem' }}>
              <LogIn size={16} />
              <span>{t('nav.login')}</span>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
