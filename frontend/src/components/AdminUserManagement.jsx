import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  UserCheck,
  UserX,
  Building2,
  Globe,
  Shield,
  Search,
  RefreshCw,
  Eye,
  Lock,
  Unlock,
  X,
  ChevronLeft,
  ChevronRight,
  Mail,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getAdminUsers,
  getAdminUserDetail,
  updateAdminUser,
  toggleAdminUserActive,
} from '../api/adminUsers';

const ROLE_BADGE_MAP = {
  foreigner: {
    label: 'Khách quốc tế',
    bg: '#eff6ff',
    color: '#1d4ed8',
    border: '#bfdbfe',
  },
  provider: {
    label: 'Nhà cung cấp',
    bg: '#f5f3ff',
    color: '#6d28d9',
    border: '#ddd6fe',
  },
  admin: {
    label: 'Quản trị viên',
    bg: '#ecfdf5',
    color: '#047857',
    border: '#a7f3d0',
  },
};

const AUTH_BADGE_MAP = {
  email: { label: 'Email / Mật khẩu', bg: '#f1f5f9', color: '#334155' },
  google: { label: 'Google OAuth', bg: '#fef2f2', color: '#dc2626' },
  facebook: { label: 'Facebook OAuth', bg: '#eff6ff', color: '#2563eb' },
};

const LANGUAGE_LABELS = {
  vi: 'Tiếng Việt (VI)',
  en: 'English (EN)',
  ko: '한국어 (KO)',
  ja: '日本語 (JA)',
  zh: '中文 (ZH)',
  ru: 'Русский (RU)',
};

const formatDate = (val) => {
  if (!val) return 'Chưa ghi nhận';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatCurrencyVND = (val) => {
  const num = Number(val || 0);
  return `${num.toLocaleString('vi-VN')} ₫`;
};

export default function AdminUserManagement() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    foreigners: 0,
    providers: 0,
    admins: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    page_size: 10,
    total_count: 0,
    total_pages: 1,
  });

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [ordering, setOrdering] = useState('-created_at');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  // Detail & Edit Modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [editForm, setEditForm] = useState({
    role: 'foreigner',
    preferred_language: 'en',
    country_of_origin: '',
    full_name: '',
    nationality: '',
    business_name: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm Lock/Unlock Modal state
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const data = await getAdminUsers({
          search: appliedSearch || undefined,
          role: roleFilter,
          is_active: statusFilter,
          auth_provider: providerFilter,
          ordering,
          page,
          page_size: 10,
        });
        if (cancelled) return;
        setUsers(data.results || []);
        if (data.summary) setSummary(data.summary);
        if (data.pagination) setPagination(data.pagination);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err?.response?.data?.detail || 'Không thể tải danh sách người dùng.';
        toast.error(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [appliedSearch, roleFilter, statusFilter, providerFilter, ordering, page, refreshTick]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleOpenDetail = async (userId) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedUser(null);
    try {
      const detail = await getAdminUserDetail(userId);
      setSelectedUser(detail);
      const fallbackAdminName = `${detail.first_name || ''} ${detail.last_name || ''}`.trim();
      setEditForm({
        role: detail.role || 'foreigner',
        preferred_language: detail.preferred_language || 'en',
        country_of_origin: detail.country_of_origin || '',
        full_name: detail.foreigner_profile?.full_name || fallbackAdminName || '',
        nationality: detail.foreigner_profile?.nationality || detail.country_of_origin || '',
        business_name: detail.provider_profile?.business_name || '',
      });
    } catch (err) {
      toast.error(
        err?.response?.data?.detail || 'Không thể tải chi tiết người dùng.'
      );
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveUserChanges = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    setSavingEdit(true);
    try {
      const payload = {
        role: editForm.role,
        preferred_language: editForm.preferred_language,
        country_of_origin: editForm.country_of_origin,
      };
      if (editForm.role !== 'provider') {
        payload.full_name = editForm.full_name;
        payload.nationality = editForm.nationality;
      }
      if (editForm.role === 'provider' || selectedUser.provider_profile) {
        payload.business_name = editForm.business_name;
      }

      const res = await updateAdminUser(selectedUser.id, payload);
      toast.success(res.detail || 'Đã lưu cập nhật tài khoản.');
      setSelectedUser(res.user);
      triggerRefresh();
    } catch (err) {
      const errData = err?.response?.data;
      const msg =
        errData?.detail ||
        (typeof errData === 'object' ? JSON.stringify(errData) : 'Cập nhật thất bại.');
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmToggleActive = async () => {
    if (!confirmTarget) return;
    setTogglingId(confirmTarget.id);
    try {
      const res = await toggleAdminUserActive(confirmTarget.id);
      toast.success(res.detail || 'Đã cập nhật trạng thái tài khoản.');
      if (selectedUser && selectedUser.id === confirmTarget.id && res.user) {
        setSelectedUser(res.user);
      }
      setConfirmTarget(null);
      triggerRefresh();
    } catch (err) {
      toast.error(
        err?.response?.data?.detail || 'Không thể thay đổi trạng thái tài khoản.'
      );
    } finally {
      setTogglingId(null);
    }
  };

  const isProtectedAccount = (u) =>
    Boolean(u && (u.id === currentUser?.id || u.is_superuser));

  const kpiCards = [
    {
      title: 'Tổng tài khoản',
      value: summary.total,
      sub: `${summary.active} đang hoạt động`,
      icon: Users,
      iconBg: '#eff6ff',
      iconColor: '#2563eb',
    },
    {
      title: 'Khách quốc tế',
      value: summary.foreigners,
      sub: 'Phân hệ Foreigner',
      icon: Globe,
      iconBg: '#ecfeff',
      iconColor: '#0891b2',
    },
    {
      title: 'Nhà cung cấp',
      value: summary.providers,
      sub: `${summary.admins} Quản trị viên`,
      icon: Building2,
      iconBg: '#f5f3ff',
      iconColor: '#7c3aed',
    },
    {
      title: 'Tài khoản bị khóa',
      value: summary.inactive,
      sub: 'Tạm ngưng truy cập',
      icon: UserX,
      iconBg: '#fef2f2',
      iconColor: '#dc2626',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* HEADER BANNER */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          backgroundColor: '#ffffff',
          padding: '20px 24px',
          borderRadius: '18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.03)',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '1.2rem',
              fontWeight: 800,
              color: '#0f172a',
            }}
          >
            Quản trị Tài khoản Người dùng Toàn hệ thống
          </h2>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: '0.86rem',
              color: '#64748b',
            }}
          >
            Tra cứu hồ sơ Khách quốc tế, Đối tác Nhà cung cấp & Quản trị viên, phân quyền và kiểm soát trạng thái truy cập an toàn.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerRefresh}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '12px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontSize: '0.86rem',
            fontWeight: 700,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={16} />
          <span>{loading ? 'Đang tải...' : 'Làm mới'}</span>
        </button>
      </div>

      {/* KPI CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
        }}
      >
        {kpiCards.map((card) => {
          const IconComp = card.icon;
          return (
            <div
              key={card.title}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '18px 20px',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: '0 2px 10px rgba(15, 23, 42, 0.02)',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                  }}
                >
                  {card.title}
                </div>
                <div
                  style={{
                    fontSize: '1.65rem',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '4px',
                  }}
                >
                  {card.value}
                </div>
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: '#64748b',
                    marginTop: '2px',
                  }}
                >
                  {card.sub}
                </div>
              </div>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  backgroundColor: card.iconBg,
                  color: card.iconColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <IconComp size={22} />
              </div>
            </div>
          );
        })}
      </div>

      {/* FILTER & SEARCH BAR */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <form
          onSubmit={handleSearchSubmit}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flex: '1 1 300px',
          }}
        >
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={16}
              color="#94a3b8"
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
              }}
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm username, email, họ tên, doanh nghiệp, quốc tịch..."
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '0.86rem',
                color: '#0f172a',
                outline: 'none',
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Tìm
          </button>
          {appliedSearch && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
                setPage(1);
              }}
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                color: '#475569',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Xóa lọc
            </button>
          )}
        </form>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            <option value="all">Tất cả vai trò</option>
            <option value="foreigner">Khách quốc tế (Foreigner)</option>
            <option value="provider">Nhà cung cấp (Provider)</option>
            <option value="admin">Quản trị viên (Admin)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            <option value="all">Mọi trạng thái</option>
            <option value="true">Đang hoạt động</option>
            <option value="false">Đang bị khóa</option>
          </select>

          <select
            value={providerFilter}
            onChange={(e) => {
              setProviderFilter(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            <option value="all">Mọi nguồn đăng nhập</option>
            <option value="email">Email / Mật khẩu</option>
            <option value="google">Google OAuth</option>
            <option value="facebook">Facebook OAuth</option>
          </select>

          <select
            value={ordering}
            onChange={(e) => {
              setOrdering(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            <option value="-created_at">Mới tạo gần nhất</option>
            <option value="created_at">Tạo cũ nhất</option>
            <option value="-last_login">Đăng nhập gần nhất</option>
            <option value="username">Tên A → Z</option>
          </select>
        </div>
      </div>

      {/* USERS DATA TABLE */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              minWidth: '920px',
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                }}
              >
                {[
                  'TÀI KHOẢN & EMAIL',
                  'VAI TRÒ',
                  'XÁC THỰC & QUỐC TỊCH',
                  'HOẠT ĐỘNG',
                  'TRẠNG THÁI',
                  'NGÀY THAM GIA',
                  'THAO TÁC',
                ].map((col) => (
                  <th
                    key={col}
                    style={{
                      padding: '13px 16px',
                      textAlign: 'left',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#64748b',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      padding: '42px 16px',
                      textAlign: 'center',
                      color: '#64748b',
                      fontSize: '0.9rem',
                    }}
                  >
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      padding: '42px 16px',
                      textAlign: 'center',
                      color: '#64748b',
                      fontSize: '0.9rem',
                    }}
                  >
                    Không tìm thấy tài khoản nào khớp với điều kiện lọc hiện tại.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const roleMeta =
                    ROLE_BADGE_MAP[u.role] || ROLE_BADGE_MAP.foreigner;
                  const authMeta =
                    AUTH_BADGE_MAP[u.auth_provider] || AUTH_BADGE_MAP.email;
                  const isSelf = u.id === currentUser?.id;
                  const lockedDisabled = isProtectedAccount(u);

                  return (
                    <tr
                      key={u.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: u.is_active ? '#ffffff' : '#fffafa',
                      }}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                          }}
                        >
                          <div
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '50%',
                              backgroundColor: roleMeta.bg,
                              color: roleMeta.color,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '0.9rem',
                              flexShrink: 0,
                            }}
                          >
                            {(u.display_name || u.username || 'U')
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                          <div>
                            <div
                              style={{
                                fontWeight: 700,
                                color: '#0f172a',
                                fontSize: '0.88rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <span>{u.display_name}</span>
                              {isSelf && (
                                <span
                                  style={{
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    backgroundColor: '#dbeafe',
                                    color: '#1e40af',
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                  }}
                                >
                                  Bạn
                                </span>
                              )}
                              {u.is_superuser && (
                                <span
                                  style={{
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    backgroundColor: '#fef3c7',
                                    color: '#b45309',
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                  }}
                                >
                                  Root
                                </span>
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: '0.78rem',
                                color: '#64748b',
                                marginTop: '2px',
                              }}
                            >
                              @{u.username} • {u.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            backgroundColor: roleMeta.bg,
                            color: roleMeta.color,
                            border: `1px solid ${roleMeta.border}`,
                            fontSize: '0.76rem',
                            fontWeight: 700,
                          }}
                        >
                          {roleMeta.label}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            backgroundColor: authMeta.bg,
                            color: authMeta.color,
                            fontSize: '0.74rem',
                            fontWeight: 700,
                          }}
                        >
                          {authMeta.label}
                        </div>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: '#64748b',
                            marginTop: '4px',
                          }}
                        >
                          {u.nationality_or_country || 'Chưa cập nhật quốc gia'}
                        </div>
                      </td>

                      <td
                        style={{
                          padding: '14px 16px',
                          fontSize: '0.8rem',
                          color: '#334155',
                        }}
                      >
                        {u.role === 'provider' ? (
                          <span>
                            <strong>{u.services_count || 0}</strong> dịch vụ đăng
                          </span>
                        ) : u.role === 'foreigner' ? (
                          <span>
                            <strong>{u.bookings_count || 0}</strong> đơn đặt chỗ
                          </span>
                        ) : (
                          <span style={{ color: '#64748b' }}>Điều hành hệ thống</span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        {u.is_active ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 10px',
                              borderRadius: '999px',
                              backgroundColor: '#dcfce7',
                              color: '#15803d',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                            }}
                          >
                            <UserCheck size={13} />
                            <span>Hoạt động</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 10px',
                              borderRadius: '999px',
                              backgroundColor: u.is_locked_by_admin ? '#fee2e2' : '#fef3c7',
                              color: u.is_locked_by_admin ? '#b91c1c' : '#b45309',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                            }}
                          >
                            <Lock size={13} />
                            <span>{u.is_locked_by_admin ? 'Đã khóa' : 'Chưa kích hoạt'}</span>
                          </span>
                        )}
                      </td>

                      <td
                        style={{
                          padding: '14px 16px',
                          fontSize: '0.78rem',
                          color: '#475569',
                        }}
                      >
                        <div>{formatDate(u.created_at || u.date_joined)}</div>
                        <div
                          style={{
                            color: '#94a3b8',
                            fontSize: '0.73rem',
                            marginTop: '2px',
                          }}
                        >
                          Login: {u.last_login ? formatDate(u.last_login) : 'Chưa từng'}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(u.id)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '7px 11px',
                              borderRadius: '9px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#0f172a',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Eye size={14} />
                            <span>Chi tiết</span>
                          </button>

                          <button
                            type="button"
                            disabled={lockedDisabled}
                            title={
                              lockedDisabled
                                ? 'Tài khoản hệ thống được bảo vệ'
                                : u.is_active
                                ? 'Khóa tài khoản'
                                : 'Mở khóa tài khoản'
                            }
                            onClick={() => setConfirmTarget(u)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '7px 11px',
                              borderRadius: '9px',
                              border: 'none',
                              backgroundColor: lockedDisabled
                                ? '#e2e8f0'
                                : u.is_active
                                ? '#fee2e2'
                                : '#dcfce7',
                              color: lockedDisabled
                                ? '#94a3b8'
                                : u.is_active
                                ? '#b91c1c'
                                : '#15803d',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: lockedDisabled ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {u.is_active ? <Lock size={14} /> : <Unlock size={14} />}
                            <span>{u.is_active ? 'Khóa' : 'Mở khóa'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION FOOTER */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            backgroundColor: '#f8fafc',
          }}
        >
          <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
            Hiển thị trang <strong>{pagination.page}</strong> /{' '}
            <strong>{pagination.total_pages}</strong> (Tổng{' '}
            <strong>{pagination.total_count}</strong> tài khoản)
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                backgroundColor:
                  pagination.page <= 1 ? '#f1f5f9' : '#ffffff',
                color: pagination.page <= 1 ? '#94a3b8' : '#0f172a',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: pagination.page <= 1 ? 'not-allowed' : 'pointer',
              }}
            >
              <ChevronLeft size={15} />
              <span>Trước</span>
            </button>

            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages || loading}
              onClick={() =>
                setPage((p) => Math.min(pagination.total_pages, p + 1))
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                backgroundColor:
                  pagination.page >= pagination.total_pages
                    ? '#f1f5f9'
                    : '#ffffff',
                color:
                  pagination.page >= pagination.total_pages
                    ? '#94a3b8'
                    : '#0f172a',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor:
                  pagination.page >= pagination.total_pages
                    ? 'not-allowed'
                    : 'pointer',
              }}
            >
              <span>Sau</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL CHI TIẾT & CHỈNH SỬA NGƯỜI DÙNG (PORTAL zIndex: 9999)       */}
      {/* ================================================================= */}
      {detailOpen &&
        createPortal(
          <div
            onClick={() => setDetailOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(3px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '680px',
                maxHeight: '90vh',
                overflowY: 'auto',
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                border: '1px solid #e2e8f0',
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '18px 24px',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Shield size={20} color="#2563eb" />
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.1rem',
                      fontWeight: 800,
                      color: '#0f172a',
                    }}
                  >
                    Hồ sơ Chi tiết & Phân quyền Tài khoản
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailOpen(false)}
                  style={{
                    border: 'none',
                    backgroundColor: '#f1f5f9',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#475569',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {detailLoading || !selectedUser ? (
                <div
                  style={{
                    padding: '48px 24px',
                    textAlign: 'center',
                    color: '#64748b',
                  }}
                >
                  Đang tải thông tin hồ sơ...
                </div>
              ) : (
                <form
                  onSubmit={handleSaveUserChanges}
                  style={{
                    padding: '22px 24px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '18px',
                  }}
                >
                  {/* Summary Card */}
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '14px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          color: '#0f172a',
                        }}
                      >
                        {selectedUser.display_name}{' '}
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            color: '#64748b',
                          }}
                        >
                          (#{selectedUser.id} • @{selectedUser.username})
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '14px',
                          marginTop: '6px',
                          fontSize: '0.8rem',
                          color: '#475569',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Mail size={14} /> {selectedUser.email}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Calendar size={14} /> Tạo:{' '}
                          {formatDate(selectedUser.created_at)}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Clock size={14} /> Ngôn ngữ:{' '}
                          {LANGUAGE_LABELS[selectedUser.preferred_language] ||
                            selectedUser.preferred_language}
                        </span>
                      </div>
                    </div>

                    <div>
                      {selectedUser.is_active ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '5px 12px',
                            borderRadius: '999px',
                            backgroundColor: '#dcfce7',
                            color: '#15803d',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                          }}
                        >
                          <CheckCircle2 size={14} /> Đang hoạt động
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '5px 12px',
                            borderRadius: '999px',
                            backgroundColor: '#fee2e2',
                            color: '#b91c1c',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                          }}
                        >
                          <Lock size={14} /> Đang bị khóa
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Activity Metrics */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Đơn đặt dịch vụ
                      </div>
                      <div
                        style={{
                          fontSize: '1.2rem',
                          fontWeight: 800,
                          color: '#0f172a',
                          marginTop: '2px',
                        }}
                      >
                        {selectedUser.activity_stats?.bookings_count ?? 0}
                      </div>
                    </div>
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Dịch vụ đăng tải
                      </div>
                      <div
                        style={{
                          fontSize: '1.2rem',
                          fontWeight: 800,
                          color: '#0f172a',
                          marginTop: '2px',
                        }}
                      >
                        {selectedUser.activity_stats?.services_count ?? 0}
                      </div>
                    </div>
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Bài viết Cẩm nang
                      </div>
                      <div
                        style={{
                          fontSize: '1.2rem',
                          fontWeight: 800,
                          color: '#0f172a',
                          marginTop: '2px',
                        }}
                      >
                        {selectedUser.activity_stats?.articles_count ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Provider Bank & Revenue Wallet Read-only Info (ONLY FOR PROVIDER) */}
                  {selectedUser.role === 'provider' &&
                    selectedUser.provider_profile && (
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          backgroundColor: '#f5f3ff',
                          border: '1px solid #ddd6fe',
                          fontSize: '0.83rem',
                          color: '#4c1d95',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ fontWeight: 800 }}>
                          Thông tin Đối soát & Ví Doanh thu Nhà cung cấp (Chỉ đọc)
                        </div>
                        <div>
                          Số dư Ví doanh thu khả dụng:{' '}
                          <strong>
                            {formatCurrencyVND(
                              selectedUser.provider_profile
                                .revenue_wallet_balance
                            )}
                          </strong>
                        </div>
                        <div>
                          Tài khoản nhận giải ngân:{' '}
                          <strong>
                            {selectedUser.provider_profile.bank_code || '—'} •{' '}
                            {selectedUser.provider_profile.bank_account_no ||
                              'Chưa khai báo'}{' '}
                            (
                            {selectedUser.provider_profile
                              .bank_account_holder || '—'}
                            )
                          </strong>
                        </div>
                      </div>
                    )}

                  {/* Editable Fields */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: '14px',
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: '#334155',
                          marginBottom: '6px',
                        }}
                      >
                        Vai trò hệ thống
                      </label>
                      <select
                        value={editForm.role}
                        disabled={isProtectedAccount(selectedUser)}
                        onChange={(e) =>
                          setEditForm((prev) => ({
                            ...prev,
                            role: e.target.value,
                          }))
                        }
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.86rem',
                          backgroundColor: isProtectedAccount(selectedUser)
                            ? '#f1f5f9'
                            : '#ffffff',
                        }}
                      >
                        <option value="foreigner">
                          Khách quốc tế (Foreigner)
                        </option>
                        <option value="provider">
                          Nhà cung cấp (Provider)
                        </option>
                        <option value="admin">Quản trị viên (Admin)</option>
                      </select>
                    </div>

                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: '#334155',
                          marginBottom: '6px',
                        }}
                      >
                        Ngôn ngữ ưu tiên
                      </label>
                      <select
                        value={editForm.preferred_language}
                        onChange={(e) =>
                          setEditForm((prev) => ({
                            ...prev,
                            preferred_language: e.target.value,
                          }))
                        }
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.86rem',
                        }}
                      >
                        {Object.entries(LANGUAGE_LABELS).map(([code, lbl]) => (
                          <option key={code} value={code}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>

                    {editForm.role === 'provider' ? (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label
                          style={{
                            display: 'block',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: '#334155',
                            marginBottom: '6px',
                          }}
                        >
                          Tên Đơn vị / Doanh nghiệp Đối tác
                        </label>
                        <input
                          type="text"
                          value={editForm.business_name}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              business_name: e.target.value,
                            }))
                          }
                          placeholder="Nhập tên doanh nghiệp..."
                          style={{
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.86rem',
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label
                            style={{
                              display: 'block',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#334155',
                              marginBottom: '6px',
                            }}
                          >
                            Họ và tên hiển thị
                          </label>
                          <input
                            type="text"
                            value={editForm.full_name}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                full_name: e.target.value,
                              }))
                            }
                            placeholder="Họ và tên..."
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              borderRadius: '10px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.86rem',
                            }}
                          />
                        </div>

                        <div>
                          <label
                            style={{
                              display: 'block',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#334155',
                              marginBottom: '6px',
                            }}
                          >
                            Quốc tịch / Quốc gia
                          </label>
                          <input
                            type="text"
                            value={
                              editForm.nationality || editForm.country_of_origin
                            }
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                nationality: e.target.value,
                                country_of_origin: e.target.value,
                              }))
                            }
                            placeholder="Ví dụ: American, Japanese..."
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              borderRadius: '10px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.86rem',
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Modal Footer Actions */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: '14px',
                      borderTop: '1px solid #e2e8f0',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {!isProtectedAccount(selectedUser) ? (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(selectedUser)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '9px 14px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: selectedUser.is_active
                            ? '#fee2e2'
                            : '#dcfce7',
                          color: selectedUser.is_active ? '#b91c1c' : '#15803d',
                          fontSize: '0.84rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {selectedUser.is_active ? (
                          <Lock size={15} />
                        ) : (
                          <Unlock size={15} />
                        )}
                        <span>
                          {selectedUser.is_active
                            ? 'Khóa tài khoản này'
                            : 'Mở khóa tài khoản này'}
                        </span>
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        Tài khoản quản trị được bảo vệ khỏi thao tác tự khóa/hạ quyền.
                      </span>
                    )}

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => setDetailOpen(false)}
                        style={{
                          padding: '9px 16px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Đóng
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '9px 18px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: savingEdit ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <Save size={15} />
                        <span>
                          {savingEdit ? 'Đang lưu...' : 'Lưu cập nhật'}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* ================================================================= */}
      {/* MODAL XÁC NHẬN KHÓA / MỞ KHÓA TÀI KHOẢN (PORTAL zIndex: 9999)     */}
      {/* ================================================================= */}
      {confirmTarget &&
        createPortal(
          <div
            onClick={() => !togglingId && setConfirmTarget(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.58)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '440px',
                backgroundColor: '#ffffff',
                borderRadius: '18px',
                padding: '24px',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                border: '1px solid #e2e8f0',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '12px',
                }}
              >
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    backgroundColor: confirmTarget.is_active
                      ? '#fee2e2'
                      : '#dcfce7',
                    color: confirmTarget.is_active ? '#dc2626' : '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h4
                    style={{
                      margin: 0,
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      color: '#0f172a',
                    }}
                  >
                    {confirmTarget.is_active
                      ? 'Xác nhận khóa tài khoản?'
                      : 'Xác nhận mở khóa tài khoản?'}
                  </h4>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {confirmTarget.email}
                  </div>
                </div>
              </div>

              <p
                style={{
                  fontSize: '0.86rem',
                  color: '#475569',
                  lineHeight: 1.55,
                  margin: '0 0 20px',
                }}
              >
                {confirmTarget.is_active
                  ? 'Khi bị khóa, người dùng này sẽ không thể đăng nhập hoặc thực hiện giao dịch mới trên hệ thống cho đến khi được Quản trị viên mở khóa lại.'
                  : 'Sau khi mở khóa, tài khoản sẽ được khôi phục quyền đăng nhập và sử dụng các chức năng theo vai trò hiện tại.'}
              </p>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  disabled={Boolean(togglingId)}
                  onClick={() => setConfirmTarget(null)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={Boolean(togglingId)}
                  onClick={handleConfirmToggleActive}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: confirmTarget.is_active
                      ? '#dc2626'
                      : '#16a34a',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: togglingId ? 'not-allowed' : 'pointer',
                  }}
                >
                  {togglingId
                    ? 'Đang xử lý...'
                    : confirmTarget.is_active
                    ? 'Khóa tài khoản'
                    : 'Mở khóa ngay'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
