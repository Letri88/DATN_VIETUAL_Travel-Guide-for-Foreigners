import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../api/client';
import { 
  getModerationServices, 
  getModerationServiceDetail, 
  approveService, 
  rejectService 
} from '../../api/adminServices';
import AdminServiceReviewModal from '../../components/AdminServiceReviewModal';
import AdminFAQManagement from '../../components/AdminFAQManagement';
import AdminCategoryRegionManagement from '../../components/AdminCategoryRegionManagement';
import AdminChatbotReviewManagement from '../../components/AdminChatbotReviewManagement';
import AdminBookingEscrowManagement from '../../components/AdminBookingEscrowManagement';
import AdminAnalyticsDashboard from '../../components/AdminAnalyticsDashboard';
import HandbookArticleManager from '../../components/HandbookArticleManager';
import VideoPromoManager from '../../components/VideoPromoManager';
import AdminUserManagement from '../../components/AdminUserManagement';
import VoucherManagerPanel from '../../components/VoucherManagerPanel';
import AdminAutomationMonitor from '../../components/AdminAutomationMonitor';
import { getChatbotReviewStats } from '../../api/adminChatbotReview';
import { 
  ShieldCheck, CheckCircle2, XCircle, Clock, Filter, Database, FolderTree, 
  LogOut, ExternalLink, RefreshCw, Building2, 
  CreditCard, FileText, Search, Eye, Compass, Car, Home, Smartphone, Briefcase,
  Layers, ListFilter, X, ChevronLeft, ChevronRight, UserCheck, BotOff, BarChart3, Inbox, BookOpen, Film, Users, Tag, Cpu
} from 'lucide-react';
import { toast } from 'sonner';
import NotificationBell from '../../components/NotificationBell';
import notify from '../../utils/notify';

const CATEGORY_LABELS = {
  tour: { name: 'Tour du lịch', color: '#0284c7', bg: '#e0f2fe', icon: Compass },
  house: { name: 'Bất động sản & Nhà ở', color: '#7c3aed', bg: '#f3e8ff', icon: Home },
  vehicle: { name: 'Phương tiện di chuyển', color: '#ea580c', bg: '#ffedd5', icon: Car },
  sim: { name: 'SIM & Viễn thông', color: '#059669', bg: '#d1fae5', icon: Smartphone },
  job: { name: 'Việc làm & Tuyển dụng', color: '#d97706', bg: '#fef3c7', icon: Briefcase }
};

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Navigation Tab: mặc định mở Trung tâm Thống kê & Doanh thu BI ('analytics')
  const [activeTab, setActiveTab] = useState('analytics');
  const [sidebarSearch, setSidebarSearch] = useState('');

  // ==========================================
  // TAB 1: XÁC MINH & QUẢN LÝ HỒ SƠ PROVIDER (STATE)
  // ==========================================
  const [verifications, setVerifications] = useState([]);
  const [loadingVerifications, setLoadingVerifications] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [providerStatusFilter, setProviderStatusFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [providerSearch, setProviderSearch] = useState('');
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [selectedProviderId, setSelectedProviderId] = useState(null);
  const [rejectingCategory, setRejectingCategory] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [licensePreviewDoc, setLicensePreviewDoc] = useState(null); // Modal xem Giấy phép kinh doanh phóng to

  // ==========================================
  // TAB 2: KIỂM DUYỆT DỊCH VỤ (CHỨC NĂNG #23) (STATE)
  // ==========================================
  const [services, setServices] = useState([]);
  const [serviceCounts, setServiceCounts] = useState({ all: 0, pending_review: 0, published: 0, rejected: 0 });
  const [loadingServices, setLoadingServices] = useState(true);
  const [serviceStatusFilter, setServiceStatusFilter] = useState('pending_review');
  const [serviceTypeFilter, setServiceTypeFilter] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [paginationMeta, setPaginationMeta] = useState({
    page: 1,
    page_size: 15,
    total_items: 0,
    total_pages: 1,
    has_next: false,
    has_prev: false
  });
  
  // Review Modal State
  const [reviewingService, setReviewingService] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Chatbot Review State (Chức năng #28)
  const [botReviewUnresolvedCount, setBotReviewUnresolvedCount] = useState(0);

  const fetchReviewStats = async () => {
    try {
      const res = await getChatbotReviewStats();
      setBotReviewUnresolvedCount(res.total_unresolved || 0);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchReviewStats();
  }, [activeTab]);

  // Tải số lượng chờ duyệt ban đầu để hiển thị badge trên Sidebar & thẻ tác vụ Dashboard
  useEffect(() => {
    if (user && (user.role === 'admin' || user.role === 'superadmin')) {
      fetchServices(1);
      fetchVerifications();
    }
  }, [user]);

  // Auth Guard
  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'admin' && user.role !== 'superadmin') {
      toast.error('Truy cập bị từ chối: Chỉ Quản trị viên (Admin) mới có quyền truy cập trang này.');
      navigate('/');
      return;
    }
  }, [user, navigate]);

  // Tab 1 Fetching
  useEffect(() => {
    if (activeTab === 'verifications') {
      fetchVerifications();
    }
  }, [activeTab, selectedCategory, providerStatusFilter]);

  // Debounce search cho Tab 1 Provider
  useEffect(() => {
    if (activeTab !== 'verifications') return;
    const timer = setTimeout(() => {
      fetchVerifications();
    }, 350);
    return () => clearTimeout(timer);
  }, [providerSearch]);

  // Tab 2 Fetching on filter changes
  useEffect(() => {
    if (activeTab === 'moderation') {
      fetchServices(1);
    }
  }, [activeTab, serviceStatusFilter, serviceTypeFilter]);

  // Điểm tinh chỉnh 4: Tìm kiếm tức thì với Debounce 350ms
  useEffect(() => {
    if (activeTab !== 'moderation') return;
    const timer = setTimeout(() => {
      fetchServices(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [serviceSearch]);

  // ==========================================
  // HANDLERS: TAB 1 (HỒ SƠ PROVIDER)
  // ==========================================
  const fetchVerifications = async () => {
    try {
      setLoadingVerifications(true);
      const params = new URLSearchParams();
      if (selectedCategory) params.append('category', selectedCategory);
      if (providerStatusFilter) params.append('status', providerStatusFilter);
      if (providerSearch.trim()) params.append('search', providerSearch.trim());

      const url = `/api/admin/provider-verifications/?${params.toString()}`;
      const res = await apiClient.get(url);
      setVerifications(res.data);
    } catch (err) {
      console.error('Fetch error:', err);
      toast.error('Không thể tải danh sách hồ sơ Nhà cung cấp.');
    } finally {
      setLoadingVerifications(false);
    }
  };

  const handleSelectProvider = async (providerId) => {
    try {
      setSelectedProviderId(providerId);
      const res = await apiClient.get(`/api/admin/provider-verifications/${providerId}/`);
      setSelectedProvider(res.data);
      setRejectingCategory(null);
      setRejectionReason('');
    } catch {
      toast.error('Không thể tải thông tin chi tiết nhà cung cấp.');
    }
  };

  const handleApproveProvider = async (providerId, category) => {
    if (actionLoading) return;
    try {
      setActionLoading(true);
      await apiClient.patch(`/api/admin/provider-verifications/${providerId}/${category}/`, {
        status: 'approved'
      });
      toast.success(`Đã duyệt thành công danh mục ${CATEGORY_LABELS[category]?.name || category.toUpperCase()}!`);
      await fetchVerifications();
      if (selectedProviderId) {
        await handleSelectProvider(selectedProviderId);
      }
    } catch (err) {
      if (err.response?.status === 409) {
        const msg = err.response.data?.message || 'Yêu cầu này đã được xử lý bởi Admin khác.';
        toast.error(`Xung đột (409): ${msg}`);
        fetchVerifications();
        if (selectedProviderId) handleSelectProvider(selectedProviderId);
      } else {
        toast.error(err.response?.data?.message || 'Duyệt thất bại. Vui lòng thử lại.');
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmRejectProvider = async () => {
    if (!rejectionReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối để Provider biết bổ sung hồ sơ.');
      return;
    }
    if (actionLoading) return;
    try {
      setActionLoading(true);
      await apiClient.patch(`/api/admin/provider-verifications/${selectedProviderId}/${rejectingCategory.category}/`, {
        status: 'rejected',
        rejection_reason: rejectionReason.trim()
      });
      toast.success(`Đã từ chối danh mục ${CATEGORY_LABELS[rejectingCategory.category]?.name || rejectingCategory.category.toUpperCase()}.`);
      setRejectingCategory(null);
      setRejectionReason('');
      await fetchVerifications();
      if (selectedProviderId) {
        await handleSelectProvider(selectedProviderId);
      }
    } catch (err) {
      if (err.response?.status === 409) {
        const msg = err.response.data?.message || 'Yêu cầu này đã được xử lý bởi Admin khác.';
        toast.error(`Xung đột (409): ${msg}`);
        fetchVerifications();
        if (selectedProviderId) handleSelectProvider(selectedProviderId);
      } else {
        toast.error(err.response?.data?.message || 'Từ chối thất bại.');
      }
    } finally {
      setActionLoading(false);
    }
  };

  // ==========================================
  // HANDLERS: TAB 2 (KIỂM DUYỆT DỊCH VỤ - CHỨC NĂNG #23)
  // ==========================================
  const fetchServices = async (page = currentPage, customPageSize = pageSize) => {
    try {
      setLoadingServices(true);
      const params = {
        page: page,
        page_size: customPageSize
      };
      if (serviceStatusFilter) params.status = serviceStatusFilter;
      if (serviceTypeFilter) params.service_type = serviceTypeFilter;
      if (serviceSearch.trim()) params.search = serviceSearch.trim();

      const res = await getModerationServices(params);
      setServices(res.results || []);
      if (res.counts) {
        setServiceCounts(res.counts);
      }
      if (res.pagination) {
        setPaginationMeta(res.pagination);
        setCurrentPage(res.pagination.page);
      }
    } catch (err) {
      console.error('Fetch moderation services error:', err);
      toast.error('Không thể tải danh sách dịch vụ kiểm duyệt.');
    } finally {
      setLoadingServices(false);
    }
  };

  const handleOpenReview = async (serviceItem) => {
    try {
      setLoadingDetail(true);
      const detail = await getModerationServiceDetail(serviceItem.id);
      setReviewingService(detail);
      setIsReviewModalOpen(true);
    } catch {
      toast.error('Không thể tải chi tiết dịch vụ.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApproveServiceAction = async (serviceId) => {
    try {
      setActionLoading(true);
      const res = await approveService(serviceId);
      toast.success(res.message || 'Đã phê duyệt dịch vụ thành công!');
      setIsReviewModalOpen(false);
      await fetchServices(currentPage);
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Phê duyệt thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectServiceAction = async (serviceId, reason) => {
    try {
      setActionLoading(true);
      const res = await rejectService(serviceId, reason);
      toast.success(res.message || 'Đã từ chối dịch vụ thành công.');
      setIsReviewModalOpen(false);
      await fetchServices(currentPage);
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.rejection_reason?.[0] || 'Từ chối thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    notify.logout('Đã đăng xuất khỏi Cổng quản trị Admin.');
    navigate('/login');
  };

  const formatPrice = (val, type) => {
    if (!val) return '0 ₫';
    let unit = '';
    if (type === 'vehicle') unit = ' / ngày';
    else if (type === 'house') unit = ' / tháng';
    else if (type === 'job') unit = ' lương / tháng';
    return Number(val).toLocaleString('vi-VN') + ' ₫' + unit;
  };

  const navItems = [
    {
      id: 'analytics',
      label: 'Dashboard',
      subLabel: 'Thống kê & Doanh thu',
      icon: BarChart3,
      badge: 0,
    },
    {
      id: 'moderation',
      label: 'Kiểm duyệt Dịch vụ',
      subLabel: 'Tours & Tin đăng',
      icon: FileText,
      badge: serviceCounts.pending_review || 0,
      badgeColor: '#ef4444',
    },
    {
      id: 'verifications',
      label: 'Xác minh Đối tác',
      subLabel: 'Hồ sơ Nhà cung cấp',
      icon: ShieldCheck,
      badge: verifications.length || 0,
      badgeColor: '#f59e0b',
    },
    {
      id: 'users',
      label: 'Quản lý Người dùng',
      subLabel: 'Tài khoản & Phân quyền',
      icon: Users,
      badge: 0,
    },
    {
      id: 'bookings_escrow',
      label: 'Đặt tour & Escrow',
      subLabel: 'Đối soát & Giải ngân',
      icon: CreditCard,
      badge: 0,
    },
    {
      id: 'vouchers',
      label: 'Mã giảm giá (Voucher)',
      subLabel: 'Khuyến mãi Sàn & Đối tác',
      icon: Tag,
      badge: 0,
    },
    {
      id: 'automation',
      label: 'Tự động hóa (Celery)',
      subLabel: 'Lịch chạy tác vụ nền',
      icon: Cpu,
      badge: 0,
    },
    {
      id: 'faqs',
      label: 'Quản lý FAQ RAG',
      subLabel: 'Kho tri thức AI',
      icon: Database,
      badge: 0,
    },
    {
      id: 'categories_regions',
      label: 'Danh mục & Khu vực',
      subLabel: 'Cấu hình danh mục',
      icon: FolderTree,
      badge: 0,
    },
    {
      id: 'chatbot_reviews',
      label: 'Rà soát Chatbot',
      subLabel: 'Phản hồi Fallback AI',
      icon: BotOff,
      badge: botReviewUnresolvedCount || 0,
      badgeColor: '#ef4444',
    },
    {
      id: 'handbook',
      label: 'Quản lý Cẩm nang',
      subLabel: 'Bài viết & Bản đồ ăn',
      icon: BookOpen,
      badge: 0,
    },
    {
      id: 'videos',
      label: 'Video Quảng bá',
      subLabel: 'Reels & Kiểm duyệt',
      icon: Film,
      badge: 0,
    },
  ];

  const filteredNavItems = navItems.filter((item) => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.subLabel.toLowerCase().includes(q)
    );
  });

  const activeNavMeta = navItems.find((n) => n.id === activeTab) || navItems[0];
  const adminDisplayName =
    user?.full_name || user?.username || (user?.email ? user.email.split('@')[0] : 'Admin Vietual');

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        backgroundColor: '#f5f7fb',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* ========================================================================= */}
      {/* LEFT WHITE SIDEBAR (CLEAN MODERN SAAS SHELL)                              */}
      {/* ========================================================================= */}
      <aside
        style={{
          width: '264px',
          flexShrink: 0,
          backgroundColor: '#ffffff',
          borderRight: '1px solid #eef2f6',
          borderTopRightRadius: '26px',
          borderBottomRightRadius: '26px',
          boxShadow: '6px 0 28px rgba(15, 23, 42, 0.035)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '24px 18px',
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflowY: 'auto',
          zIndex: 40,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* ADMIN PROFILE HEADER */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '4px 6px 16px',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #2563eb, #38bdf8)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.05rem',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                border: '2px solid #e0f2fe',
                flexShrink: 0,
              }}
            >
              {adminDisplayName.charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: '0.94rem',
                  color: '#0f172a',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={user?.email || adminDisplayName}
              >
                {adminDisplayName}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
                  {user?.role === 'superadmin' ? 'Super Admin' : 'Admin Portal'}
                </span>
                <span
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: '#22c55e',
                  }}
                />
              </div>
            </div>
          </div>

          {/* SEARCH PILL INPUT */}
          <div style={{ position: 'relative', padding: '0 4px' }}>
            <Search
              size={15}
              color="#94a3b8"
              style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Tìm nhanh mục quản trị..."
              style={{
                width: '100%',
                padding: '9px 14px 9px 36px',
                borderRadius: '999px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '0.8rem',
                color: '#334155',
                outline: 'none',
              }}
            />
          </div>

          {/* VERTICAL NAVIGATION ITEMS */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {filteredNavItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '11px 14px',
                    borderRadius: '14px',
                    border: 'none',
                    backgroundColor: isActive ? '#f0f5ff' : 'transparent',
                    color: isActive ? '#0f172a' : '#475569',
                    fontSize: '0.88rem',
                    fontWeight: isActive ? 800 : 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                    boxShadow: isActive ? '0 8px 20px -6px rgba(37, 99, 235, 0.16)' : 'none',
                    transition: 'all 0.18s ease',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <IconComp
                      size={18}
                      color={isActive ? '#2563eb' : '#64748b'}
                      strokeWidth={isActive ? 2.3 : 1.9}
                    />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.label}
                    </span>
                  </span>

                  {item.badge > 0 && (
                    <span
                      style={{
                        backgroundColor: item.badgeColor || '#ef4444',
                        color: '#ffffff',
                        borderRadius: '999px',
                        padding: '2px 7px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* SIDEBAR BOTTOM BRAND & LOGOUT */}
        <div
          style={{
            paddingTop: '16px',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '12px',
              backgroundColor: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.75rem',
              color: '#64748b',
            }}
          >
            <span>
              <strong style={{ color: '#0f172a' }}>VIET</strong>
              <strong style={{ color: '#2563eb' }}>UAL</strong> Admin
            </span>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: '#2563eb',
                textDecoration: 'none',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              Trang chủ <ExternalLink size={12} />
            </a>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              backgroundColor: 'transparent',
              color: '#475569',
              border: '1px solid transparent',
              borderRadius: '12px',
              cursor: 'pointer',
              fontSize: '0.88rem',
              fontWeight: 700,
              textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <LogOut size={18} color="#ef4444" />
            <span>Đăng xuất ({user?.role?.toUpperCase()})</span>
          </button>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* MAIN CONTENT SHELL                                                        */}
      {/* ========================================================================= */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* CLEAN LIGHT TOP HEADER BAR */}
        <header
          style={{
            padding: '22px 32px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: '1.6rem',
                fontWeight: 800,
                color: '#0f172a',
                letterSpacing: '-0.025em',
              }}
            >
              {activeTab === 'analytics' ? 'Dashboard' : activeNavMeta.label}
            </h1>
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
              {user?.email || 'admin@vietual.vn'} • Hệ thống Quản trị &amp; Điều hành Vietual
            </span>
          </div>

          {/* TOP-RIGHT ICON BAR (INBOX / ESCROW NOTES / NOTIFICATION BELL) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('moderation')}
              title="Hàng đợi kiểm duyệt dịch vụ"
              style={{
                position: 'relative',
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                color: '#334155',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
              }}
            >
              <Inbox size={18} />
              {serviceCounts.pending_review > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-5px',
                    backgroundColor: '#ef4444',
                    color: '#fff',
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '1px 5px',
                    borderRadius: '999px',
                  }}
                >
                  {serviceCounts.pending_review}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bookings_escrow')}
              title="Đối soát đặt chỗ & giải ngân Escrow"
              style={{
                position: 'relative',
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                color: '#2563eb',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
              }}
            >
              <FileText size={18} />
              <span
                style={{
                  position: 'absolute',
                  top: '-8px',
                  backgroundColor: '#1e293b',
                  color: '#ffffff',
                  fontSize: '9px',
                  fontWeight: 700,
                  padding: '1px 5px',
                  borderRadius: '4px',
                  letterSpacing: '0.2px',
                }}
              >
                escrow
              </span>
            </button>

            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
              }}
            >
              <NotificationBell />
            </div>
          </div>
        </header>

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 0: TRUNG TÂM THỐNG KÊ & DOANH THU BI                         */}
      {/* ========================================================================= */}
      {activeTab === 'analytics' && (
        <div style={{ flex: 1, padding: '10px 32px 32px' }}>
          <AdminAnalyticsDashboard
            onNavigateTab={setActiveTab}
            operationalHighlights={{
              pendingServices: serviceCounts.pending_review || 0,
              totalProvidersQueue: verifications.length || 0,
              unresolvedBotCount: botReviewUnresolvedCount || 0,
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 2: KIỂM DUYỆT NỘI DUNG DỊCH VỤ (CHỨC NĂNG #23) */}
      {/* ========================================================================= */}
      {activeTab === 'moderation' && (
        <div style={{ flex: 1, padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* HEADER & METRIC CARDS */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>
                Kiểm duyệt nội dung dịch vụ (Tours & Listings)
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                Thẩm định tính hợp lệ của bài đăng Tour, Xe, Nhà ở, SIM, Việc làm trước khi xuất bản công khai cho du khách nước ngoài.
              </p>
            </div>

            <button
              onClick={() => fetchServices(currentPage)}
              title="Làm mới danh sách"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontSize: '0.85rem',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}
            >
              <RefreshCw size={16} className={loadingServices ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </div>

          {/* STATUS PILLS & METRICS: ĐIỂM TINH CHỈNH 2 - COUNTS LINH HOẠT THEO LOẠI HÌNH */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
            {[
              { id: 'pending_review', label: 'Chờ duyệt', count: serviceCounts.pending_review, color: '#f59e0b', bg: '#fef3c7', border: '#fde68a' },
              { id: 'published', label: 'Đã xuất bản', count: serviceCounts.published, color: '#16a34a', bg: '#dcfce7', border: '#bbf7d0' },
              { id: 'rejected', label: 'Đã từ chối', count: serviceCounts.rejected, color: '#dc2626', bg: '#fee2e2', border: '#fecaca' },
              { id: 'all', label: 'Tất cả dịch vụ', count: serviceCounts.all, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd' }
            ].map(pill => (
              <div
                key={pill.id}
                onClick={() => setServiceStatusFilter(pill.id)}
                style={{
                  backgroundColor: '#ffffff',
                  border: serviceStatusFilter === pill.id ? `2px solid ${pill.color}` : '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  cursor: 'pointer',
                  boxShadow: serviceStatusFilter === pill.id ? '0 4px 12px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.02)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  transition: 'all 0.15s'
                }}
              >
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
                    {pill.label}
                  </div>
                  <div style={{ fontSize: '1.6rem', fontWeight: '800', color: pill.color, marginTop: '4px' }}>
                    {pill.count}
                  </div>
                </div>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: pill.bg,
                  border: `1px solid ${pill.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: pill.color
                }}>
                  {pill.id === 'pending_review' ? <Clock size={20} /> : (pill.id === 'published' ? <CheckCircle2 size={20} /> : (pill.id === 'rejected' ? <XCircle size={20} /> : <Layers size={20} />))}
                </div>
              </div>
            ))}
          </div>

          {/* SEARCH & FILTERS TOOLBAR: ĐIỂM TINH CHỈNH 4 - TÌM KIẾM TỨC THÌ VỚI ICON XOÁ */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '16px 20px',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            {/* Search Box */}
            <div style={{ flex: 1, position: 'relative' }}>
              <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Tìm kiếm tức thì theo tiêu đề dịch vụ hoặc tên Nhà cung cấp..."
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 38px 9px 38px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              {serviceSearch && (
                <button
                  type="button"
                  onClick={() => setServiceSearch('')}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: '2px'
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Service Type Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '220px' }}>
              <ListFilter size={16} color="#64748b" />
              <select
                value={serviceTypeFilter}
                onChange={(e) => setServiceTypeFilter(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  backgroundColor: '#fff',
                  outline: 'none'
                }}
              >
                <option value="">Tất cả loại hình (5 dịch vụ)</option>
                <option value="tour">Tour du lịch</option>
                <option value="vehicle">Thuê xe di chuyển</option>
                <option value="house">Bất động sản & Nhà ở</option>
                <option value="sim">SIM & Viễn thông</option>
                <option value="job">Việc làm & Tuyển dụng</option>
              </select>
            </div>
          </div>

          {/* SERVICE ITEMS TABLE / LIST */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
          }}>
            {loadingServices ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b', fontSize: '0.95rem' }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#2563eb' }} />
                Đang tải danh sách bài đăng dịch vụ...
              </div>
            ) : services.length === 0 ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                <FileText size={48} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#334155' }}>Không tìm thấy dịch vụ nào</h3>
                <p style={{ margin: '6px 0 0', fontSize: '0.85rem' }}>Không có bài đăng nào khớp với bộ lọc hiện tại.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '700', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '14px 20px' }}>Dịch vụ & Ảnh</th>
                      <th style={{ padding: '14px 16px' }}>Loại hình</th>
                      <th style={{ padding: '14px 16px' }}>Nhà cung cấp</th>
                      <th style={{ padding: '14px 16px' }}>Giá niêm yết</th>
                      <th style={{ padding: '14px 16px' }}>Trạng thái</th>
                      <th style={{ padding: '14px 16px' }}>Nhật ký kiểm duyệt</th>
                      <th style={{ padding: '14px 20px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map(svc => {
                      const typeConf = CATEGORY_LABELS[svc.service_type] || {
                        name: svc.service_type,
                        color: '#475569',
                        bg: '#f1f5f9'
                      };
                      const statusColor = svc.status === 'published' ? '#166534' : (svc.status === 'rejected' ? '#991b1b' : '#92400e');
                      const statusBg = svc.status === 'published' ? '#dcfce7' : (svc.status === 'rejected' ? '#fee2e2' : '#fef3c7');
                      const statusText = svc.status === 'published' ? 'Đã xuất bản' : (svc.status === 'rejected' ? 'Bị từ chối' : 'Chờ duyệt');

                      return (
                        <tr key={svc.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                          {/* Title & Thumbnail */}
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <img
                                src={svc.primary_image || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=150&q=80'}
                                alt={svc.title}
                                style={{ width: '52px', height: '52px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #e2e8f0' }}
                              />
                              <div>
                                <strong style={{ color: '#0f172a', fontSize: '0.92rem', display: 'block', maxWidth: '320px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {svc.title}
                                </strong>
                                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                  ID: #{svc.id} • 📍 {svc.region_name || 'Toàn quốc'} • {new Date(svc.created_at).toLocaleDateString('vi-VN')}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Service Type */}
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              borderRadius: '20px',
                              backgroundColor: typeConf.bg,
                              color: typeConf.color,
                              fontSize: '0.78rem',
                              fontWeight: '700'
                            }}>
                              {typeConf.name}
                            </span>
                          </td>

                          {/* Provider */}
                          <td style={{ padding: '14px 16px' }}>
                            <strong style={{ color: '#0f172a', display: 'block' }}>{svc.provider_business_name}</strong>
                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{svc.provider_email}</span>
                          </td>

                          {/* Price */}
                          <td style={{ padding: '14px 16px', fontWeight: '700', color: '#0284c7' }}>
                            {formatPrice(svc.price, svc.service_type)}
                          </td>

                          {/* Status */}
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '4px 10px',
                              borderRadius: '20px',
                              backgroundColor: statusBg,
                              color: statusColor,
                              fontSize: '0.78rem',
                              fontWeight: '700',
                              whiteSpace: 'nowrap'
                            }}>
                              ● {statusText}
                            </span>
                          </td>

                          {/* Moderation Audit Log */}
                          <td style={{ padding: '14px 16px' }}>
                            {svc.status === 'pending' ? (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '0.78rem',
                                color: '#d97706',
                                backgroundColor: '#fef3c7',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontWeight: '600',
                                whiteSpace: 'nowrap'
                              }}>
                                <Clock size={12} /> Chờ kiểm duyệt
                              </span>
                            ) : (
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', color: '#0f172a', fontWeight: '600' }}>
                                  <UserCheck size={13} color="#0284c7" />
                                  <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={svc.reviewed_by_name || svc.reviewed_by_email || 'Quản trị viên'}>
                                    {svc.reviewed_by_name || svc.reviewed_by_email || 'Quản trị viên'}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                  <Clock size={11} />
                                  {svc.reviewed_at ? new Date(svc.reviewed_at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : 'Dữ liệu trước'}
                                </div>
                                {svc.status === 'rejected' && svc.rejection_reason && (
                                  <div style={{
                                    marginTop: '4px',
                                    fontSize: '0.73rem',
                                    color: '#991b1b',
                                    backgroundColor: '#fee2e2',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    maxWidth: '160px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                  }} title={`Lý do: ${svc.rejection_reason}`}>
                                    ⚠️ {svc.rejection_reason}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                            <button
                              onClick={() => handleOpenReview(svc)}
                              disabled={loadingDetail}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '8px 14px',
                                borderRadius: '8px',
                                border: '1px solid #bfdbfe',
                                backgroundColor: '#eff6ff',
                                color: '#1d4ed8',
                                fontSize: '0.82rem',
                                fontWeight: '700',
                                cursor: 'pointer',
                                transition: 'all 0.15s'
                              }}
                            >
                              <Eye size={15} /> Thẩm định nội dung
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* ĐIỂM TINH CHỈNH 3: THANH ĐIỀU HƯỚNG PHÂN TRANG (PAGINATION TOOLBAR) */}
            {!loadingServices && paginationMeta.total_items > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                backgroundColor: '#ffffff',
                borderTop: '1px solid #e2e8f0',
                fontSize: '0.85rem',
                color: '#64748b',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  Hiển thị <strong>{((currentPage - 1) * pageSize) + 1}</strong> - <strong>{Math.min(currentPage * pageSize, paginationMeta.total_items)}</strong> trên tổng số <strong>{paginationMeta.total_items}</strong> dịch vụ
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  {/* Page Size Selector */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Số lượng:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        const newSize = Number(e.target.value);
                        setPageSize(newSize);
                        fetchServices(1, newSize);
                      }}
                      style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', backgroundColor: '#fff' }}
                    >
                      <option value={10}>10 / trang</option>
                      <option value={15}>15 / trang</option>
                      <option value={30}>30 / trang</option>
                      <option value={50}>50 / trang</option>
                    </select>
                  </div>

                  {/* Previous / Next Buttons */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      disabled={!paginationMeta.has_prev}
                      onClick={() => fetchServices(currentPage - 1)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: paginationMeta.has_prev ? '#fff' : '#f1f5f9',
                        color: paginationMeta.has_prev ? '#1e293b' : '#94a3b8',
                        cursor: paginationMeta.has_prev ? 'pointer' : 'not-allowed',
                        fontWeight: '600'
                      }}
                    >
                      <ChevronLeft size={16} /> Trước
                    </button>

                    <span style={{ padding: '0 8px', fontWeight: '700', color: '#0f172a' }}>
                      Trang {currentPage} / {paginationMeta.total_pages}
                    </span>

                    <button
                      type="button"
                      disabled={!paginationMeta.has_next}
                      onClick={() => fetchServices(currentPage + 1)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: paginationMeta.has_next ? '#fff' : '#f1f5f9',
                        color: paginationMeta.has_next ? '#1e293b' : '#94a3b8',
                        cursor: paginationMeta.has_next ? 'pointer' : 'not-allowed',
                        fontWeight: '600'
                      }}
                    >
                      Sau <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 1: XÁC MINH HỒ SƠ PROVIDER (GIỮ NGUYÊN HOÀN TOÀN) */}
      {/* ========================================================================= */}
      {activeTab === 'verifications' && (
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Left Sidebar: Verification Requests List */}
          <aside style={{ 
            width: '420px', backgroundColor: '#fff', borderRight: '1px solid #e2e8f0', 
            display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)'
          }}>
            {/* List Header & Filters */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#fafafa', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>Nhà cung cấp dịch vụ</h2>
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                    {verifications.length} hồ sơ đối tác trên Sàn
                  </p>
                </div>
                <button 
                  onClick={fetchVerifications}
                  title="Làm mới danh sách"
                  style={{ 
                    background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '8px', 
                    padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#475569' 
                  }}
                >
                  <RefreshCw size={16} className={loadingVerifications ? 'animate-spin' : ''} />
                </button>
              </div>

              {/* Ô tìm kiếm Provider tức thì */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Tìm theo tên đối tác, email, sđt..."
                  value={providerSearch}
                  onChange={(e) => setProviderSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 28px 7px 30px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
                {providerSearch && (
                  <button
                    type="button"
                    onClick={() => setProviderSearch('')}
                    style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Status Filter Tabs: Tất cả | Chờ duyệt | Đã duyệt | Bị từ chối */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', backgroundColor: '#f1f5f9', padding: '3px', borderRadius: '8px' }}>
                {[
                  { id: 'all', label: 'Tất cả' },
                  { id: 'pending', label: 'Chờ duyệt' },
                  { id: 'approved', label: 'Đã duyệt' },
                  { id: 'rejected', label: 'Từ chối' }
                ].map(st => {
                  const isActive = providerStatusFilter === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setProviderStatusFilter(st.id)}
                      style={{
                        padding: '5px 2px',
                        border: 'none',
                        borderRadius: '6px',
                        backgroundColor: isActive ? '#ffffff' : 'transparent',
                        color: isActive ? '#0284c7' : '#64748b',
                        fontSize: '0.73rem',
                        fontWeight: isActive ? '800' : '600',
                        cursor: 'pointer',
                        boxShadow: isActive ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        textAlign: 'center'
                      }}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {/* Category Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: '#64748b' }} />
                <select 
                  value={selectedCategory} 
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  style={{ 
                    flex: 1, padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', 
                    fontSize: '0.8rem', color: '#334155', backgroundColor: '#fff', outline: 'none' 
                  }}
                >
                  <option value="">Tất cả danh mục dịch vụ</option>
                  <option value="tour">Tour du lịch (Tour)</option>
                  <option value="house">Bất động sản & Nhà ở (House)</option>
                  <option value="vehicle">Phương tiện di chuyển (Vehicle)</option>
                  <option value="sim">SIM & Viễn thông (SIM)</option>
                  <option value="job">Việc làm & Tuyển dụng (Job)</option>
                </select>
              </div>
            </div>

            {/* List Items */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loadingVerifications ? (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
                  Đang tải danh sách chờ duyệt...
                </div>
              ) : verifications.length === 0 ? (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                  <CheckCircle2 size={40} style={{ color: '#10b981', margin: '0 auto 12px', display: 'block' }} />
                  <p style={{ margin: 0, fontWeight: 500 }}>Không có yêu cầu xác minh nào đang chờ.</p>
                </div>
              ) : (
                verifications.map((item) => {
                  const cat = CATEGORY_LABELS[item.category] || { name: item.category, color: '#64748b', bg: '#f1f5f9' };
                  const isSelected = selectedProviderId === item.provider?.id;

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectProvider(item.provider.id)}
                      style={{
                        padding: '16px 20px',
                        borderBottom: '1px solid #f1f5f9',
                        cursor: 'pointer',
                        backgroundColor: isSelected ? '#f8fafc' : '#fff',
                        borderLeft: isSelected ? '4px solid #2563eb' : '4px solid transparent',
                        transition: 'all 0.15s'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                        <span style={{
                          padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600,
                          backgroundColor: cat.bg, color: cat.color
                        }}>
                          {cat.name}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={12} />
                          {new Date(item.requested_at).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.95rem' }}>
                        {item.provider?.business_name}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>
                        Tài khoản: {item.provider?.bank_account_no ? `${item.provider.bank_code} - ${item.provider.bank_account_no}` : 'Chưa cập nhật ngân hàng'}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Main Panel: Provider Detail */}
          <main style={{ flex: 1, backgroundColor: '#f8fafc', overflowY: 'auto', padding: '32px' }}>
            {!selectedProvider ? (
              <div style={{ 
                height: '100%', display: 'flex', flexDirection: 'column', 
                alignItems: 'center', justifyContent: 'center', color: '#94a3b8' 
              }}>
                <Building2 size={48} style={{ marginBottom: '16px', opacity: 0.5 }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#475569' }}>Chưa chọn nhà cung cấp</h3>
                <p style={{ margin: '8px 0 0', fontSize: '0.85rem' }}>Vui lòng chọn một yêu cầu xác minh ở cột bên trái để xem chi tiết.</p>
              </div>
            ) : (
              <div style={{ maxWidth: '900px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {/* Header Information */}
                <div style={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ padding: '10px', backgroundColor: '#eff6ff', borderRadius: '10px', color: '#2563eb' }}>
                      <Building2 size={24} />
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>
                        {selectedProvider.provider_info.business_name}
                      </h2>
                      <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                        Provider ID: #{selectedProvider.provider_info.id}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Thông tin liên hệ & Tài khoản</label>
                      <div style={{ marginTop: '4px', fontSize: '0.88rem', color: '#1e293b', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div>✉️ Email: <strong>{selectedProvider.provider_info.email || 'Chưa cập nhật'}</strong></div>
                        <div>📞 SĐT: <strong>{selectedProvider.provider_info.phone || 'Chưa cập nhật'}</strong></div>
                        <div style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #e2e8f0' }}>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Ngân hàng thụ hưởng:</span>
                          {selectedProvider.provider_info.bank_code ? (
                            <div style={{ fontSize: '0.85rem' }}>
                              <strong>{selectedProvider.provider_info.bank_code}</strong>: {selectedProvider.provider_info.bank_account_no}
                              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Chủ TK: {selectedProvider.provider_info.bank_account_holder}</div>
                            </div>
                          ) : (
                            <div style={{ fontSize: '0.8rem', color: '#dc2626' }}>Chưa liên kết ngân hàng</div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Giấy phép kinh doanh / Tài liệu xác minh</label>
                      <div style={{ marginTop: '6px' }}>
                        {selectedProvider.provider_info.verification_document ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div 
                              onClick={() => setLicensePreviewDoc(selectedProvider.provider_info.verification_document)}
                              style={{
                                border: '1.5px solid #bfdbfe',
                                borderRadius: '10px',
                                padding: '10px',
                                backgroundColor: '#eff6ff',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                transition: 'all 0.15s ease'
                              }}
                              title="Bấm để phóng to xem chi tiết Giấy phép kinh doanh"
                            >
                              <div style={{
                                width: '42px',
                                height: '42px',
                                borderRadius: '8px',
                                backgroundColor: '#2563eb',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}>
                                <FileText size={22} />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1d4ed8' }}>
                                  Giấy phép kinh doanh.pdf/img
                                </div>
                                <span style={{ fontSize: '0.74rem', color: '#2563eb' }}>
                                  🔍 Nhấp để xem phóng to
                                </span>
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => setLicensePreviewDoc(selectedProvider.provider_info.verification_document)}
                                style={{
                                  flex: 1,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '5px',
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  backgroundColor: '#2563eb',
                                  color: '#ffffff',
                                  border: 'none',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer'
                                }}
                              >
                                <Eye size={13} /> Xem phóng to
                              </button>
                              <a 
                                href={selectedProvider.provider_info.verification_document} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                style={{ 
                                  display: 'inline-flex', 
                                  alignItems: 'center', 
                                  gap: '4px', 
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  color: '#334155', 
                                  fontSize: '0.78rem', 
                                  fontWeight: 600, 
                                  textDecoration: 'none' 
                                }}
                              >
                                <ExternalLink size={13} /> Mở tab mới
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '0.82rem' }}>
                            ⚠️ Đối tác chưa đính kèm tệp Giấy phép kinh doanh hoặc Giấy tờ pháp lý.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Categories Moderation */}
                <div style={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px' }}>
                  <h3 style={{ margin: '0 0 16px', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                    Danh sách danh mục yêu cầu xác minh
                  </h3>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {selectedProvider.categories.map((cat) => {
                      const catInfo = CATEGORY_LABELS[cat.category] || { name: cat.category, color: '#64748b', bg: '#f1f5f9' };
                      const isPending = cat.status === 'pending';

                      return (
                        <div 
                          key={cat.id}
                          style={{ 
                            padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0',
                            backgroundColor: isPending ? '#fff' : '#f8fafc',
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ 
                                padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600,
                                backgroundColor: catInfo.bg, color: catInfo.color 
                              }}>
                                {catInfo.name}
                              </span>
                              <span style={{ 
                                fontSize: '0.75rem', fontWeight: 600,
                                color: cat.status === 'approved' ? '#16a34a' : (cat.status === 'rejected' ? '#dc2626' : '#d97706')
                              }}>
                                ● {cat.status === 'approved' ? 'Đã duyệt' : (cat.status === 'rejected' ? 'Bị từ chối' : 'Chờ duyệt')}
                              </span>
                            </div>
                            {cat.rejection_reason && (
                              <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#dc2626' }}>
                                Lý do: {cat.rejection_reason}
                              </p>
                            )}
                          </div>

                          {isPending && (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                onClick={() => { setRejectingCategory(cat); setRejectionReason(''); }}
                                style={{
                                  display: 'flex', alignItems: 'center', gap: '4px',
                                  padding: '6px 12px', borderRadius: '6px',
                                  border: '1px solid #fecaca', backgroundColor: '#fee2e2',
                                  color: '#dc2626', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer'
                                }}
                              >
                                <XCircle size={14} /> Từ chối
                              </button>
                              <button
                                onClick={() => handleApproveProvider(selectedProviderId, cat.category)}
                                style={{
                                  display: 'flex', alignItems: 'center', gap: '4px',
                                  padding: '6px 14px', borderRadius: '6px',
                                  border: 'none', backgroundColor: '#16a34a',
                                  color: '#fff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer'
                                }}
                              >
                                <CheckCircle2 size={14} /> Phê duyệt
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Rejection Input Form */}
                  {rejectingCategory && (
                    <div style={{ marginTop: '16px', padding: '16px', backgroundColor: '#fef2f2', borderRadius: '8px', border: '1px solid #fca5a5' }}>
                      <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem', color: '#991b1b' }}>
                        Lý do từ chối danh mục {CATEGORY_LABELS[rejectingCategory.category]?.name}:
                      </h4>
                      <textarea
                        rows={3}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Nhập lý do chi tiết..."
                        style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                        <button
                          onClick={() => setRejectingCategory(null)}
                          style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '0.8rem', cursor: 'pointer' }}
                        >
                          Hủy
                        </button>
                        <button
                          onClick={handleConfirmRejectProvider}
                          style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#dc2626', color: '#fff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Xác nhận Từ chối
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 3: QUẢN LÝ NGUỒN FAQ CHO RAG */}
      {/* ========================================================================= */}
      {activeTab === 'faqs' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminFAQManagement />
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 4: QUẢN LÝ DANH MỤC & KHU VỰC DÙNG CHUNG */}
      {/* ========================================================================= */}
      {activeTab === 'categories_regions' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminCategoryRegionManagement />
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 5: RÀ SOÁT LOG CHATBOT & BỔ SUNG FAQ (CHỨC NĂNG #28) */}
      {/* ========================================================================= */}
      {activeTab === 'chatbot_reviews' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminChatbotReviewManagement 
            onNavigateToFaqs={() => setActiveTab('faqs')} 
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* NỘI DUNG TAB 6: QUẢN LÝ ĐẶT TOUR & THANH TOÁN ESCROW (CHỨC NĂNG #8) */}
      {/* ========================================================================= */}
      {activeTab === 'bookings_escrow' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminBookingEscrowManagement />
        </div>
      )}

      {activeTab === 'handbook' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <HandbookArticleManager mode="admin" />
        </div>
      )}

      {activeTab === 'videos' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <VideoPromoManager mode="admin" />
        </div>
      )}

      {activeTab === 'users' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminUserManagement />
        </div>
      )}

      {activeTab === 'vouchers' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <VoucherManagerPanel mode="admin" />
        </div>
      )}

      {activeTab === 'automation' && (
        <div style={{ flex: 1, padding: '24px 32px' }}>
          <AdminAutomationMonitor />
        </div>
      )}
      </div>

      {/* MODAL THẨM ĐỊNH CHI TIẾT DỊCH VỤ */}
      <AdminServiceReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        service={reviewingService}
        onApprove={handleApproveServiceAction}
        onReject={handleRejectServiceAction}
        actionLoading={actionLoading}
      />

      {/* MODAL PHÓNG TO XEM GIẤY PHÉP KINH DOANH CỦA NHÀ CUNG CẤP */}
      {licensePreviewDoc && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '900px',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '16px 24px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid #1e293b'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={20} color="#38bdf8" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>
                    Hồ sơ Giấy phép kinh doanh & Giấy tờ pháp lý
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {selectedProvider?.provider_info?.business_name || 'Nhà cung cấp'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <a
                  href={licensePreviewDoc}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    backgroundColor: '#1e293b',
                    color: '#f8fafc',
                    fontSize: '0.8rem',
                    textDecoration: 'none',
                    border: '1px solid #334155',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <ExternalLink size={13} /> Mở tab riêng
                </a>
                <button
                  type="button"
                  onClick={() => setLicensePreviewDoc(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    borderRadius: '6px'
                  }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body: Hiển thị ảnh hoặc iframe PDF */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px' }}>
              {licensePreviewDoc.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={licensePreviewDoc}
                  title="Business License PDF"
                  style={{ width: '100%', height: '70vh', border: 'none', borderRadius: '8px', backgroundColor: '#fff' }}
                />
              ) : (
                <img
                  src={licensePreviewDoc}
                  alt="Business License"
                  style={{
                    maxWidth: '100%',
                    maxHeight: '75vh',
                    objectFit: 'contain',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }}
                />
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '12px 24px', backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setLicensePreviewDoc(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
