import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  CheckCheck,
  Compass,
  ShieldAlert,
  Home,
  CreditCard,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMyNotifications, markNotificationsRead, checkMyReminders } from '../api/bookings';
import notify from '../utils/notify';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

const TYPE_META = {
  tour_reminder: {
    labelKey: 'notifications.type_tour',
    color: '#0284c7',
    bg: '#e0f2fe',
    Icon: Compass,
  },
  visa_reminder: {
    labelKey: 'notifications.type_visa',
    color: '#ea580c',
    bg: '#ffedd5',
    Icon: ShieldAlert,
  },
  lease_reminder: {
    labelKey: 'notifications.type_lease',
    color: '#7c3aed',
    bg: '#ede9fe',
    Icon: Home,
  },
  booking_update: {
    labelKey: 'notifications.type_booking',
    color: '#059669',
    bg: '#d1fae5',
    Icon: CreditCard,
  },
  system_alert: {
    labelKey: 'notifications.type_system',
    color: '#2563eb',
    bg: '#dbeafe',
    Icon: MessageSquare,
  },
};

function resolveTargetUrl(notif) {
  if (notif?.action_url) return notif.action_url;
  if (notif?.type === 'visa_reminder') return '/profile';
  if (notif?.type === 'tour_reminder' || notif?.type === 'lease_reminder') return '/my-bookings';

  const contentLower = (notif?.content || '').toLowerCase();
  if (contentLower.includes('phản hồi câu hỏi')) return '/my-bookings?tab=inquiries';
  if (contentLower.includes('bạn đã đặt')) return '/my-bookings';
  if (contentLower.includes('vừa gửi') || contentLower.includes('ứng tuyển')) return '/provider/dashboard';
  if (contentLower.includes('đơn đặt') || contentLower.includes('đơn thuê') || contentLower.includes('đơn mua')) {
    return '/provider/dashboard';
  }
  return null;
}

export default function NotificationBell({ dark = false }) {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'reminders' | 'unread'
  const [syncing, setSyncing] = useState(false);
  const containerRef = useRef(null);

  const { tr } = useAutoTranslate(
    notifications.flatMap((n) => [n.title, n.content])
  );

  const fetchList = useCallback(async (withSync = false) => {
    if (!isAuthenticated) return;
    try {
      const res = await getMyNotifications(withSync ? { sync: 1 } : {});
      setNotifications(res.data || []);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // Ignore silent polling errors
    }
  }, [isAuthenticated]);

  // Kiểm tra nhắc nhở Chức năng #14 khi người dùng mở ứng dụng / đăng nhập
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let cancelled = false;

    const runInitialReminderSync = async () => {
      try {
        const res = await checkMyReminders();
        if (cancelled) return;
        const unreadReminders = res?.unread_reminders || [];
        const shownRaw = sessionStorage.getItem('vietual_shown_reminder_ids') || '[]';
        let shownIds = [];
        try {
          shownIds = JSON.parse(shownRaw);
        } catch {
          shownIds = [];
        }

        // Hiển thị tối đa 2 Toast nhắc nhở quan trọng chưa hiển thị trong phiên
        let shownNow = 0;
        for (const rem of unreadReminders) {
          if (!shownIds.includes(rem.id) && shownNow < 2) {
            shownIds.push(rem.id);
            shownNow += 1;
            const target = resolveTargetUrl(rem);
            notify.reminder(rem, target ? () => navigate(target) : undefined);
          }
        }
        sessionStorage.setItem('vietual_shown_reminder_ids', JSON.stringify(shownIds));
        fetchList(false);
      } catch {
        fetchList(false);
      }
    };

    runInitialReminderSync();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, navigate, fetchList]);

  // Polling định kỳ 25 giây & cập nhật khi đổi trang
  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    fetchList(false);
    const timer = setInterval(() => fetchList(false), 25000);
    return () => clearInterval(timer);
  }, [isAuthenticated, location.pathname, fetchList]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await fetchList(true);
    } finally {
      setSyncing(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const handleClickItem = async (notif) => {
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
    setOpen(false);
    const targetUrl = resolveTargetUrl(notif);
    if (targetUrl) {
      navigate(targetUrl);
    }
  };

  const filteredItems = notifications.filter((n) => {
    if (activeTab === 'reminders') {
      return n.is_reminder || ['tour_reminder', 'visa_reminder', 'lease_reminder'].includes(n.type);
    }
    if (activeTab === 'unread') {
      return !n.is_read;
    }
    return true;
  });

  if (!isAuthenticated) return null;

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchList(true);
        }}
        title="Thông báo & Nhắc nhở"
        className={dark ? undefined : 'btn-icon'}
        style={
          dark
            ? {
                position: 'relative',
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: '#1e293b',
                border: '1px solid #334155',
                color: '#cbd5e1',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }
            : { position: 'relative' }
        }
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
              border: `2px solid ${dark ? '#0f172a' : '#ffffff'}`,
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: '380px',
            maxWidth: 'calc(100vw - 24px)',
            maxHeight: '480px',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
            border: '1px solid #e2e8f0',
            zIndex: 1300,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            color: '#0f172a',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '13px 16px 10px',
              borderBottom: '1px solid #f1f5f9',
              backgroundColor: '#f8fafc',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                  {t('notifications.title')}
                </span>
                {unreadCount > 0 && (
                  <span
                    style={{
                      padding: '1px 7px',
                      borderRadius: '999px',
                      backgroundColor: '#fee2e2',
                      color: '#dc2626',
                      fontSize: '11px',
                      fontWeight: 800,
                    }}
                  >
                    {t('notifications.new_badge', { count: unreadCount })}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleManualSync}
                  title={t('notifications.sync_title')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#64748b',
                    cursor: 'pointer',
                    padding: '3px',
                    display: 'inline-flex',
                  }}
                >
                  <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                </button>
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
                      gap: '4px',
                    }}
                  >
                    <CheckCheck size={14} /> {t('notifications.mark_all_read')}
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
              {[
                { key: 'all', label: t('notifications.tab_all') },
                { key: 'reminders', label: t('notifications.tab_reminders') },
                { key: 'unread', label: t('notifications.tab_unread') },
              ].map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    style={{
                      border: 'none',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: active ? '#0f172a' : '#e2e8f0',
                      color: active ? '#ffffff' : '#475569',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Danh sách thông báo */}
          <div style={{ overflowY: 'auto', maxHeight: '370px' }}>
            {filteredItems.length === 0 ? (
              <div style={{ padding: '32px 18px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                {t('notifications.empty')}
              </div>
            ) : (
              filteredItems.map((n) => {
                const meta = TYPE_META[n.type] || TYPE_META.system_alert;
                const IconComp = meta.Icon;
                return (
                  <div
                    key={n.id}
                    onClick={() => handleClickItem(n)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: n.is_read ? '#ffffff' : '#f0f9ff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '11px',
                      transition: 'background 0.15s',
                    }}
                  >
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '10px',
                        backgroundColor: meta.bg,
                        color: meta.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '2px',
                      }}
                    >
                      <IconComp size={17} />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '6px',
                          marginBottom: '3px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '1px 7px',
                            borderRadius: '999px',
                            backgroundColor: meta.bg,
                            color: meta.color,
                          }}
                        >
                          {t(meta.labelKey)}
                        </span>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                          {n.scheduled_at ? new Date(n.scheduled_at).toLocaleString('vi-VN') : ''}
                        </span>
                      </div>

                      {n.title && (
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 800,
                            color: '#0f172a',
                            marginBottom: '2px',
                          }}
                        >
                          {tr(n.title)}
                        </div>
                      )}

                      <div
                        style={{
                          fontSize: '12.6px',
                          color: n.is_read ? '#475569' : '#0f172a',
                          fontWeight: n.is_read ? 500 : 600,
                          lineHeight: 1.45,
                        }}
                      >
                        {tr(n.content)}
                      </div>
                    </div>

                    {!n.is_read && (
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: '#0284c7',
                          flexShrink: 0,
                          marginTop: '7px',
                        }}
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
