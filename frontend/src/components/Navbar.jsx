import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, Bot, Moon, Sun, User as UserIcon, LogIn, LogOut, Receipt, Bell, CheckCheck } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import WalletWidget from './WalletWidget';
import { getMyNotifications, markNotificationsRead } from '../api/bookings';

export default function Navbar({ onOpenEmergency }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  const fetchNotifications = async () => {
    if (!isAuthenticated) return;
    try {
      const res = await getMyNotifications();
      setNotifications(res.data || []);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // Ignore silent polling errors
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications();
      const timer = setInterval(fetchNotifications, 25000);
      return () => clearInterval(timer);
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [isAuthenticated, location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await markNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const handleClickNotification = async (notif) => {
    if (!notif.is_read) {
      try {
        await markNotificationsRead(notif.id);
        setUnreadCount((c) => Math.max(0, c - 1));
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
        );
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    const contentLower = (notif.content || '').toLowerCase();

    // 1. Thông báo dành cho Khách hàng (nhận phản hồi tư vấn hoặc xác nhận đặt chỗ của chính mình)
    if (
      contentLower.includes('đã phản hồi câu hỏi của bạn') ||
      contentLower.includes('phản hồi câu hỏi của bạn')
    ) {
      navigate('/my-bookings?tab=inquiries');
      return;
    }
    if (contentLower.includes('bạn đã đặt')) {
      navigate('/my-bookings');
      return;
    }

    // 2. Thông báo dành cho Nhà cung cấp / Chủ nhà (nhận câu hỏi mới hoặc đơn đặt chỗ/đặt cọc mới từ khách)
    if (contentLower.includes('vừa gửi câu hỏi')) {
      navigate('/provider/dashboard?tab=contacts');
      return;
    }
    if (
      contentLower.includes('đơn đặt cọc giữ chỗ mới') ||
      contentLower.includes('khách hàng đã thanh toán')
    ) {
      navigate('/provider/dashboard?tab=bookings');
      return;
    }

    // 3. Fallback theo ngữ cảnh và vai trò
    if (
      contentLower.includes('phản hồi') ||
      contentLower.includes('tư vấn') ||
      contentLower.includes('câu hỏi')
    ) {
      navigate(user?.role === 'provider' ? '/provider/dashboard?tab=contacts' : '/my-bookings?tab=inquiries');
    } else if (user?.role === 'provider') {
      navigate('/provider/dashboard?tab=bookings');
    } else {
      navigate('/my-bookings');
    }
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
              <WalletWidget user={user} />

              {/* Chuông thông báo (Notification Bell) */}
              <div ref={notifRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) fetchNotifications();
                  }}
                  className="btn-icon"
                  title="Thông báo hệ thống"
                  style={{ position: 'relative' }}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '-4px',
                        minWidth: '18px',
                        height: '18px',
                        padding: '0 4px',
                        borderRadius: '999px',
                        backgroundColor: '#ef4444',
                        color: '#ffffff',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '2px solid #ffffff'
                      }}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 10px)',
                      right: 0,
                      width: '340px',
                      maxHeight: '420px',
                      backgroundColor: '#ffffff',
                      borderRadius: '14px',
                      boxShadow: '0 16px 40px rgba(15, 23, 42, 0.16)',
                      border: '1px solid #e2e8f0',
                      zIndex: 1200,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column'
                    }}
                  >
                    <div
                      style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: '#f8fafc'
                      }}
                    >
                      <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                        🔔 Thông báo ({unreadCount} mới)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#0284c7',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <CheckCheck size={14} /> Đọc tất cả
                        </button>
                      )}
                    </div>

                    <div style={{ overflowY: 'auto', maxHeight: '350px' }}>
                      {notifications.length === 0 ? (
                        <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                          Chưa có thông báo nào.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => handleClickNotification(n)}
                            style={{
                              padding: '12px 16px',
                              borderBottom: '1px solid #f1f5f9',
                              backgroundColor: n.is_read ? '#ffffff' : '#f0f9ff',
                              cursor: 'pointer',
                              transition: 'background 0.15s'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: '11px', fontWeight: 700, color: n.is_read ? '#64748b' : '#0284c7' }}>
                                {n.is_read ? 'Đã xem' : '● Mới'}
                              </span>
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                                {n.scheduled_at ? new Date(n.scheduled_at).toLocaleString('vi-VN') : ''}
                              </span>
                            </div>
                            <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: n.is_read ? 500 : 700, lineHeight: 1.45 }}>
                              {n.content}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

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
                onClick={logout}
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
