import React from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Sparkles,
  LogOut,
  Compass,
  ShieldAlert,
  Home,
  X,
  ArrowRight,
} from 'lucide-react';

const VARIANT_STYLES = {
  success: {
    accent: '#10b981',
    bgIcon: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.28)',
    Icon: CheckCircle2,
  },
  error: {
    accent: '#ef4444',
    bgIcon: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.28)',
    Icon: XCircle,
  },
  warning: {
    accent: '#f59e0b',
    bgIcon: 'rgba(245, 158, 11, 0.15)',
    border: 'rgba(245, 158, 11, 0.30)',
    Icon: AlertTriangle,
  },
  info: {
    accent: '#0284c7',
    bgIcon: 'rgba(2, 132, 199, 0.14)',
    border: 'rgba(2, 132, 199, 0.28)',
    Icon: Info,
  },
  auth: {
    accent: '#2563eb',
    bgIcon: 'linear-gradient(135deg, rgba(2,132,199,0.18), rgba(37,99,235,0.18))',
    border: 'rgba(37, 99, 235, 0.32)',
    Icon: Sparkles,
  },
  logout: {
    accent: '#64748b',
    bgIcon: 'rgba(100, 116, 139, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
    Icon: LogOut,
  },
};

function ToastCard({ id, variant = 'info', title, description, badge, actionLabel, onAction, customIcon }) {
  const cfg = VARIANT_STYLES[variant] || VARIANT_STYLES.info;
  const IconComp = customIcon || cfg.Icon;

  return (
    <div
      style={{
        width: '376px',
        maxWidth: 'calc(100vw - 32px)',
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        border: `1px solid ${cfg.border}`,
        borderLeft: `4px solid ${cfg.accent}`,
        boxShadow: '0 14px 34px -6px rgba(15, 23, 42, 0.16), 0 4px 10px -2px rgba(15, 23, 42, 0.06)',
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          width: '38px',
          height: '38px',
          borderRadius: '10px',
          background: cfg.bgIcon,
          color: cfg.accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <IconComp size={20} strokeWidth={2.3} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              lineHeight: 1.35,
            }}
          >
            {title}
          </span>
          {badge && (
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                padding: '2px 7px',
                borderRadius: '999px',
                backgroundColor: `${cfg.accent}18`,
                color: cfg.accent,
              }}
            >
              {badge}
            </span>
          )}
        </div>

        {description && (
          <p
            style={{
              margin: '4px 0 0',
              fontSize: '12.8px',
              color: '#475569',
              lineHeight: 1.45,
              wordBreak: 'break-word',
            }}
          >
            {description}
          </p>
        )}

        {actionLabel && onAction && (
          <button
            type="button"
            onClick={() => {
              toast.dismiss(id);
              onAction();
            }}
            style={{
              marginTop: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 11px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: cfg.accent,
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span>{actionLabel}</span>
            <ArrowRight size={13} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => toast.dismiss(id)}
        aria-label="Đóng thông báo"
        style={{
          border: 'none',
          background: 'transparent',
          color: '#94a3b8',
          padding: '2px',
          borderRadius: '6px',
          cursor: 'pointer',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
}

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  provider: 'Đối tác dịch vụ',
  foreigner: 'Thành viên',
};

export const notify = {
  success(title, description, options = {}) {
    return toast.custom(
      (id) => <ToastCard id={id} variant="success" title={title} description={description} {...options} />,
      { duration: options.duration || 3600 }
    );
  },

  error(title, description, options = {}) {
    return toast.custom(
      (id) => <ToastCard id={id} variant="error" title={title} description={description} {...options} />,
      { duration: options.duration || 4500 }
    );
  },

  warning(title, description, options = {}) {
    return toast.custom(
      (id) => <ToastCard id={id} variant="warning" title={title} description={description} {...options} />,
      { duration: options.duration || 4200 }
    );
  },

  info(title, description, options = {}) {
    return toast.custom(
      (id) => <ToastCard id={id} variant="info" title={title} description={description} {...options} />,
      { duration: options.duration || 3600 }
    );
  },

  authSuccess(user, customTitle) {
    const displayName = user?.full_name || user?.username || user?.email?.split('@')[0] || 'bạn';
    const roleBadge = ROLE_LABELS[user?.role] || 'Vietual';
    return toast.custom(
      (id) => (
        <ToastCard
          id={id}
          variant="auth"
          title={customTitle || 'Đăng nhập thành công!'}
          badge={roleBadge}
          description={`Chào mừng ${displayName} quay trở lại hệ sinh thái Vietual.`}
        />
      ),
      { duration: 4000 }
    );
  },

  logout(message) {
    return toast.custom(
      (id) => (
        <ToastCard
          id={id}
          variant="logout"
          title="Đã đăng xuất tài khoản"
          description={message || 'Phiên làm việc của bạn đã kết thúc an toàn. Hẹn gặp lại!'}
        />
      ),
      { duration: 3200 }
    );
  },

  reminder(notif, onNavigate) {
    const typeMap = {
      tour_reminder: { variant: 'info', badge: 'Lịch Tour', Icon: Compass },
      visa_reminder: { variant: 'warning', badge: 'Hạn Visa', Icon: ShieldAlert },
      lease_reminder: { variant: 'info', badge: 'Thuê nhà', Icon: Home },
    };
    const meta = typeMap[notif?.type] || { variant: 'info', badge: 'Nhắc nhở', Icon: Info };

    return toast.custom(
      (id) => (
        <ToastCard
          id={id}
          variant={meta.variant}
          customIcon={meta.Icon}
          badge={meta.badge}
          title={notif?.title || notif?.type_display || 'Nhắc nhở quan trọng'}
          description={notif?.content}
          actionLabel={onNavigate ? 'Xem chi tiết' : undefined}
          onAction={onNavigate}
        />
      ),
      { duration: 6500 }
    );
  },
};

export default notify;
