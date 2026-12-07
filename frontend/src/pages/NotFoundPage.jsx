import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Compass, Home, LayoutDashboard, MapPinOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import EmergencyModal from '../components/EmergencyModal';

export default function NotFoundPage({ withShell = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);

  const role = user?.role;
  const portalTarget =
    role === 'provider'
      ? { path: '/provider/dashboard', label: t('not_found.provider_portal', 'Cổng Đối tác') }
      : role === 'admin' || role === 'superadmin'
      ? { path: '/admin/dashboard', label: t('not_found.admin_portal', 'Trang Quản trị') }
      : null;

  const content = (
    <section
      style={{
        minHeight: withShell ? 'calc(100vh - 160px)' : '72vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 20px',
        backgroundColor: 'var(--bg-main)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '580px',
          background: 'var(--gradient-card, var(--bg-card))',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-xl, 18px)',
          boxShadow: 'var(--shadow-lg)',
          padding: '44px 32px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '76px',
            height: '76px',
            margin: '0 auto 20px',
            borderRadius: '22px',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--border-color)',
          }}
        >
          <MapPinOff size={36} />
        </div>

        <div
          style={{
            display: 'inline-block',
            padding: '5px 14px',
            borderRadius: 'var(--radius-full, 9999px)',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            fontSize: '0.8rem',
            fontWeight: 800,
            letterSpacing: '0.08em',
            marginBottom: '12px',
          }}
        >
          {t('not_found.badge', 'LỖI 404')}
        </div>

        <h1
          style={{
            margin: '0 0 12px',
            fontFamily: 'var(--font-heading)',
            fontSize: 'clamp(1.6rem, 3vw, 2.1rem)',
            fontWeight: 800,
            color: 'var(--heading-color)',
            lineHeight: 1.25,
          }}
        >
          {t('not_found.title', 'Không tìm thấy trang')}
        </h1>

        <p
          style={{
            margin: '0 auto 28px',
            maxWidth: '440px',
            fontSize: '0.96rem',
            lineHeight: 1.65,
            color: 'var(--text-secondary)',
          }}
        >
          {t(
            'not_found.description',
            'Trang bạn đang tìm kiếm không tồn tại, đã được di chuyển hoặc bạn không có quyền truy cập vào khu vực này.'
          )}
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={() => navigate('/')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 20px',
              borderRadius: 'var(--radius-md, 10px)',
              border: 'none',
              backgroundColor: 'var(--primary)',
              color: 'var(--text-inverse, #ffffff)',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <Home size={17} />
            <span>{t('not_found.go_home', 'Về Trang chủ')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 18px',
              borderRadius: 'var(--radius-md, 10px)',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={17} />
            <span>{t('not_found.go_back', 'Quay lại')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(portalTarget ? portalTarget.path : '/services')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 18px',
              borderRadius: 'var(--radius-md, 10px)',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--primary)',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {portalTarget ? <LayoutDashboard size={17} /> : <Compass size={17} />}
            <span>
              {portalTarget
                ? portalTarget.label
                : t('not_found.explore_services', 'Khám phá dịch vụ')}
            </span>
          </button>
        </div>
      </div>
    </section>
  );

  if (!withShell) {
    return content;
  }

  return (
    <div className="app-container">
      <Navbar onOpenEmergency={() => setIsEmergencyOpen(true)} />
      <main className="main-content">{content}</main>
      <Footer />
      <EmergencyModal
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
      />
    </div>
  );
}
