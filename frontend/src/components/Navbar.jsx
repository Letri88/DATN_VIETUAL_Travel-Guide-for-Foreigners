import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass, ShieldAlert, Moon, Sun, User as UserIcon, LogIn } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onOpenEmergency }) {
  const { t } = useTranslation();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();

  return (
    <nav className="navbar">
      <div className="container nav-container">
                {/* Logo */}
        <Link to="/" className="nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <img
            src="/logo.png"
            alt="Vietual Logo"
            style={{
              height: '42px',
              width: 'auto',
              objectFit: 'contain',
              borderRadius: '6px',
            }}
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

        {/* Navigation Links */}
        <ul className="nav-links">
          <li>
            <Link
              to="/"
              className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
            >
              {t('nav.home')}
            </Link>
          </li>
          <li>
            <Link
              to="/categories"
              className={`nav-link ${location.pathname.startsWith('/categories') ? 'active' : ''}`}
            >
              {t('nav.handbook')}
            </Link>
          </li>
          <li>
            <Link
              to="/emergency"
              className={`nav-link ${location.pathname === '/emergency' ? 'active' : ''}`}
            >
              {t('nav.emergency')}
            </Link>
          </li>
        </ul>

        {/* Action Controls */}
        <div className="nav-actions">
          {/* Quick Emergency Button */}
          <button
            onClick={onOpenEmergency}
            className="btn btn-emergency pulse-emergency"
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
          >
            <ShieldAlert size={16} />
            <span>SOS 115/113</span>
          </button>

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className="btn-icon"
            title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {/* User Auth */}
          {isAuthenticated ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Link to="/profile" className="btn btn-outline" style={{ padding: '0.45rem 0.85rem', gap: '0.4rem' }}>
                <UserIcon size={16} />
                <span>{user?.username || 'Hồ sơ'}</span>
              </Link>
              <button onClick={logout} className="btn-icon" title="Đăng xuất" style={{ color: 'var(--accent-red)' }}>
                ✕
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
