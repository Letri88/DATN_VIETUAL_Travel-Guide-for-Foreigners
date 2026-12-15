import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Moon,
  Sun,
  User as UserIcon,
  LogIn,
  LogOut,
  Receipt,
  Menu,
  X,
  Clock,
  PhoneCall,
  ChevronDown,
  ArrowRight,
  LayoutDashboard,
  Layers,
  Home,
  Car,
  Smartphone,
  Briefcase,
  BookOpen,
  Flame,
  Film,
  Heart,
} from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import WalletWidget from './WalletWidget';
import NotificationBell from './NotificationBell';
import notify from '../utils/notify';
import { TOUR_EXPERIENCES, QUICK_SERVICE_LINKS } from '../constants/tourExperiences';

const SERVICE_ICON_MAP = {
  layers: Layers,
  home: Home,
  car: Car,
  smartphone: Smartphone,
  briefcase: Briefcase,
};

export default function Navbar() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const { totalCount: wishlistCount } = useWishlist();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileToursOpen, setMobileToursOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null); // 'tours' | 'services' | null
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  const navRef = useRef(null);
  const userMenuRef = useRef(null);
  const closeMenuTimerRef = useRef(null);

  const openDropdown = (menuName) => {
    if (closeMenuTimerRef.current) {
      clearTimeout(closeMenuTimerRef.current);
      closeMenuTimerRef.current = null;
    }
    setActiveMenu(menuName);
  };

  const scheduleCloseDropdown = () => {
    if (closeMenuTimerRef.current) {
      clearTimeout(closeMenuTimerRef.current);
    }
    closeMenuTimerRef.current = setTimeout(() => {
      setActiveMenu(null);
      closeMenuTimerRef.current = null;
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (closeMenuTimerRef.current) clearTimeout(closeMenuTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const timerId = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    setActiveMenu(null);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setActiveMenu(null);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clockLocaleMap = {
    vi: 'vi-VN',
    en: 'en-US',
    ru: 'ru-RU',
    ko: 'ko-KR',
    ja: 'ja-JP',
    zh: 'zh-CN',
  };
  const activeLocale = clockLocaleMap[(i18n.language || 'vi').split('-')[0]] || 'en-US';

  const formattedClock = `${currentTime.toLocaleTimeString(activeLocale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })} — ${currentTime.toLocaleDateString(activeLocale)}`;

  const handleLogout = () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    logout();
    notify.logout();
    navigate('/');
  };

  const isToursActive =
    location.pathname.startsWith('/services') && location.search.includes('type=tour');
  const isServicesActive =
    location.pathname.startsWith('/services') && !location.search.includes('type=tour');

  return (
    <>
      {/* Tier 1: Compact Utility Strip (Real-time Clock & Contact Us) */}
      <div className="wt-topbar">
        <div className="container wt-topbar-inner">
          <div className="wt-topbar-left">
            <div className="wt-info-item wt-hours-item" title={t('nav.system_time_title')}>
              <Clock size={15} className="wt-info-icon" />
              <span className="wt-clock-time">{formattedClock}</span>
            </div>
          </div>

          <div className="wt-topbar-meta">
            <a
              href="tel:0358967246"
              className="wt-info-item wt-contact-item"
              title="Liên hệ trực tiếp: 0358967246"
            >
              <PhoneCall size={15} className="wt-info-icon" />
              <span>Contact us: 0358967246</span>
            </a>

            {isAuthenticated && user?.role === 'provider' && (
              <>
                <div className="wt-divider" />
                <WalletWidget user={user} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Streamlined Sticky Main Navigation Bar */}
      <nav className="wt-navband" ref={navRef}>
        <div className="container nav-container">
          <Link to="/" className="wt-brand" aria-label="Vietual Trang chủ">
            <img
              src="/logo.png"
              alt="Vietual Logo"
              style={{ height: '34px', width: 'auto', objectFit: 'contain', borderRadius: '6px' }}
            />
            <span className="wt-brand-name">Vietual</span>
          </Link>

          <ul className="nav-links">
            <li>
              <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}>
                {t('nav.home')}
              </Link>
            </li>

            {/* Mega-Menu: Khám phá Tour theo danh mục trải nghiệm */}
            <li
              className="nav-dropdown-item"
              onMouseEnter={() => openDropdown('tours')}
              onMouseLeave={scheduleCloseDropdown}
            >
              <button
                type="button"
                className={`nav-link ${isToursActive ? 'active' : ''}`}
                aria-expanded={activeMenu === 'tours'}
                onClick={() => setActiveMenu((prev) => (prev === 'tours' ? null : 'tours'))}
              >
                <span>{t('nav.explore_tours', 'Khám phá Tour')}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: activeMenu === 'tours' ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {activeMenu === 'tours' && (
                <div className="wt-megamenu" role="menu">
                  <div className="wt-megamenu-header">
                    <div>
                      <div className="wt-megamenu-kicker">{t('nav.explore_tours_sub')}</div>
                      <div className="wt-megamenu-title">{t('nav.explore_tours_title')}</div>
                    </div>
                    <Link
                      to="/services?type=tour"
                      className="wt-megamenu-all"
                      onClick={() => setActiveMenu(null)}
                    >
                      <span>{t('nav.view_all_tours')}</span>
                      <ArrowRight size={14} />
                    </Link>
                  </div>

                  <div className="wt-megamenu-grid">
                    {TOUR_EXPERIENCES.map((item) => (
                      <Link
                        key={item.key}
                        to={item.to}
                        className="wt-megamenu-card"
                        onClick={() => setActiveMenu(null)}
                      >
                        <img
                          src={item.image}
                          alt={t(item.shortKey)}
                          className="wt-megamenu-thumb"
                          loading="lazy"
                        />
                        <div className="wt-megamenu-info">
                          <span className="wt-megamenu-badge">{t(item.badgeKey)}</span>
                          <div className="wt-megamenu-label">{t(item.shortKey)}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </li>

            {/* Dropdown: Dịch vụ khác */}
            <li
              className="nav-dropdown-item"
              onMouseEnter={() => openDropdown('services')}
              onMouseLeave={scheduleCloseDropdown}
            >
              <button
                type="button"
                className={`nav-link ${isServicesActive ? 'active' : ''}`}
                aria-expanded={activeMenu === 'services'}
                onClick={() => setActiveMenu((prev) => (prev === 'services' ? null : 'services'))}
              >
                <span>{t('nav.services', 'Dịch vụ')}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: activeMenu === 'services' ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {activeMenu === 'services' && (
                <div className="wt-service-dropdown" role="menu">
                  {QUICK_SERVICE_LINKS.map((svc) => {
                    const ServiceIcon = SERVICE_ICON_MAP[svc.iconKey] || Layers;
                    return (
                      <Link
                        key={svc.to}
                        to={svc.to}
                        className="wt-service-drop-item"
                        onClick={() => setActiveMenu(null)}
                      >
                        <span className="wt-service-drop-icon">
                          <ServiceIcon size={18} />
                        </span>
                        <div className="wt-service-drop-text">
                          <div className="wt-service-drop-title">{t(svc.labelKey)}</div>
                          <div className="wt-service-drop-desc">{t(svc.descKey)}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </li>

            <li
              className="nav-dropdown-item"
              onMouseEnter={() => openDropdown('handbook')}
              onMouseLeave={scheduleCloseDropdown}
            >
              <button
                type="button"
                className={`nav-link ${(location.pathname.startsWith('/categories') || location.pathname.startsWith('/articles') || location.pathname.startsWith('/food-map') || location.pathname.startsWith('/videos')) ? 'active' : ''}`}
                aria-expanded={activeMenu === 'handbook'}
                onClick={() => setActiveMenu((prev) => (prev === 'handbook' ? null : 'handbook'))}
              >
                <span>{t('nav.handbook')}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: activeMenu === 'handbook' ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {activeMenu === 'handbook' && (
                <div className="wt-service-dropdown" role="menu">
                  <Link
                    to="/categories"
                    className="wt-service-drop-item"
                    onClick={() => setActiveMenu(null)}
                  >
                    <span className="wt-service-drop-icon">
                      <BookOpen size={18} />
                    </span>
                    <div className="wt-service-drop-text">
                      <div className="wt-service-drop-title">{t('nav.handbook_articles', 'Bài viết Cẩm nang')}</div>
                      <div className="wt-service-drop-desc">{t('nav.handbook_articles_desc', 'Visa, nhà ở, văn hóa & kinh nghiệm sống')}</div>
                    </div>
                  </Link>

                  <Link
                    to="/food-map?cat=all"
                    className="wt-service-drop-item"
                    onClick={() => setActiveMenu(null)}
                  >
                    <span className="wt-service-drop-icon" style={{ color: '#ea580c', backgroundColor: '#ffedd5' }}>
                      <Flame size={18} />
                    </span>
                    <div className="wt-service-drop-text">
                      <div className="wt-service-drop-title">{t('nav.food_map', 'Bản đồ Nhiệt Ăn uống')}</div>
                      <div className="wt-service-drop-desc">{t('nav.food_map_desc', 'Tọa độ quán ngon bản địa & chỉ đường Google Maps')}</div>
                    </div>
                  </Link>

                  <Link
                    to="/videos?cat=all"
                    className="wt-service-drop-item"
                    onClick={() => setActiveMenu(null)}
                  >
                    <span className="wt-service-drop-icon" style={{ color: '#0284c7', backgroundColor: '#e0f2fe' }}>
                      <Film size={18} />
                    </span>
                    <div className="wt-service-drop-text">
                      <div className="wt-service-drop-title">{t('nav.videos', 'Video Khám phá')}</div>
                      <div className="wt-service-drop-desc">{t('nav.videos_desc', 'Reels trải nghiệm thực tế từ địa phương')}</div>
                    </div>
                  </Link>
                </div>
              )}
            </li>
          </ul>

          <div className="nav-actions">
            <LanguageSwitcher />

            <button
              onClick={toggleTheme}
              className="btn-icon"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {isAuthenticated ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <NotificationBell dark={theme === 'dark'} />

                {/* User Account Dropdown (Gộp Hồ sơ, Đơn của tôi & Đăng xuất) */}
                <div style={{ position: 'relative' }} ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                    className="btn btn-outline wt-user-trigger"
                    aria-expanded={userMenuOpen}
                    title={user?.username || user?.email}
                  >
                    <span className="wt-user-avatar">
                      {(user?.username || user?.email || 'U').charAt(0).toUpperCase()}
                    </span>
                    <span className="nav-user-label">
                      {user?.username || user?.email?.split('@')[0]}
                    </span>
                    <ChevronDown size={13} style={{ opacity: 0.7 }} />
                  </button>

                  {userMenuOpen && (
                    <div className="wt-user-dropdown" role="menu">
                      <div className="wt-user-dropdown-head">
                        <div className="wt-user-dropdown-name">
                          {user?.username || user?.email?.split('@')[0]}
                        </div>
                        <div className="wt-user-dropdown-role">
                          {user?.role === 'provider' ? t('nav.role_provider') : t('nav.role_customer')}
                        </div>
                      </div>

                      <Link
                        to={user?.role === 'provider' ? '/provider/dashboard' : '/profile'}
                        className="wt-user-dropdown-item"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        {user?.role === 'provider' ? (
                          <LayoutDashboard size={15} />
                        ) : (
                          <UserIcon size={15} />
                        )}
                        <span>
                          {user?.role === 'provider'
                            ? t('nav.provider_dashboard')
                            : t('nav.profile')}
                        </span>
                      </Link>

                      <Link
                        to="/my-bookings"
                        className="wt-user-dropdown-item"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Receipt size={15} />
                        <span>{t('nav.my_bookings', 'Đơn của tôi')}</span>
                      </Link>

                      <Link
                        to="/wishlist"
                        className="wt-user-dropdown-item"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Heart size={15} color="#e11d48" />
                        <span style={{ flex: 1 }}>{t('wishlist.nav_label', 'Yêu thích')}</span>
                        {wishlistCount > 0 && (
                          <span style={{
                            padding: '1px 7px',
                            borderRadius: '999px',
                            backgroundColor: '#ffe4e6',
                            color: '#e11d48',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                          }}>
                            {wishlistCount}
                          </span>
                        )}
                      </Link>

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="wt-user-dropdown-item danger"
                      >
                        <LogOut size={15} />
                        <span>{t('nav.logout', 'Đăng xuất')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <Link
                to="/login"
                className="btn btn-primary"
                style={{ padding: '0.38rem 0.95rem', minHeight: '38px', fontSize: '0.86rem' }}
              >
                <LogIn size={15} />
                <span>{t('nav.login')}</span>
              </Link>
            )}

            <button
              type="button"
              className="nav-mobile-toggle"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        <div className={`nav-mobile-menu ${mobileMenuOpen ? 'open' : ''}`}>
          <ul className="nav-mobile-links">
            <li>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
              >
                {t('nav.home')}
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setMobileToursOpen((prev) => !prev)}
                className={`nav-link ${isToursActive ? 'active' : ''}`}
                style={{ width: '100%', justifyContent: 'space-between' }}
              >
                <span>{t('nav.explore_tours', 'Khám phá Tour')}</span>
                <ChevronDown
                  size={15}
                  style={{
                    transform: mobileToursOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>
              {mobileToursOpen && (
                <div className="wt-mobile-sublist">
                  {TOUR_EXPERIENCES.map((item) => (
                    <Link
                      key={item.key}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className="wt-mobile-sublink"
                    >
                      <span>{t(item.shortKey)}</span>
                      <ArrowRight size={13} />
                    </Link>
                  ))}
                </div>
              )}
            </li>
            <li>
              <Link
                to="/services"
                onClick={() => setMobileMenuOpen(false)}
                className={`nav-link ${isServicesActive ? 'active' : ''}`}
              >
                {t('nav.services', 'Dịch vụ')}
              </Link>
            </li>
            <li>
              <Link
                to="/categories"
                onClick={() => setMobileMenuOpen(false)}
                className={`nav-link ${location.pathname.startsWith('/categories') ? 'active' : ''}`}
              >
                {t('nav.handbook')}
              </Link>
            </li>
            <li>
              <Link
                to="/food-map?cat=all"
                onClick={() => setMobileMenuOpen(false)}
                className={`nav-link ${location.pathname.startsWith('/food-map') ? 'active' : ''}`}
              >
                <Flame size={16} />
                <span>{t('nav.food_map', 'Bản đồ Nhiệt Ăn uống')}</span>
              </Link>
            </li>
            <li>
              <Link
                to="/videos?cat=all"
                onClick={() => setMobileMenuOpen(false)}
                className={`nav-link ${location.pathname.startsWith('/videos') ? 'active' : ''}`}
              >
                <Film size={16} />
                <span>{t('nav.videos', 'Video Khám phá')}</span>
              </Link>
            </li>
            {isAuthenticated && (
              <li>
                <Link
                  to="/my-bookings"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`nav-link ${location.pathname === '/my-bookings' ? 'active' : ''}`}
                >
                  <Receipt size={16} />
                  <span>{t('nav.my_bookings', 'Đơn của tôi')}</span>
                </Link>
              </li>
            )}
          </ul>
        </div>
      </nav>
    </>
  );
}
