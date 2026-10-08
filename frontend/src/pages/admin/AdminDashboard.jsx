import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../api/client';
import { 
  ShieldCheck, CheckCircle2, XCircle, Clock, Filter, 
  LogOut, ExternalLink, RefreshCw, AlertTriangle, Building2, 
  CreditCard, FileText, Check, AlertCircle, ArrowLeft
} from 'lucide-react';
import { toast } from 'sonner';

const CATEGORY_LABELS = {
  tour: { name: 'Tour du lịch', color: '#0284c7', bg: '#e0f2fe' },
  house: { name: 'Bất động sản & Nhà ở', color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { name: 'Phương tiện di chuyển', color: '#ea580c', bg: '#ffedd5' },
  sim: { name: 'SIM & Viễn thông', color: '#059669', bg: '#d1fae5' },
  job: { name: 'Việc làm & Tuyển dụng', color: '#d97706', bg: '#fef3c7' }
};

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [selectedProviderId, setSelectedProviderId] = useState(null);
  
  // Modal / Prompt for Rejection
  const [rejectingCategory, setRejectingCategory] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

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
    fetchVerifications();
  }, [user, navigate, selectedCategory]);

  const fetchVerifications = async () => {
    try {
      setLoading(true);
      const url = selectedCategory 
        ? `/api/admin/provider-verifications/?category=${selectedCategory}`
        : '/api/admin/provider-verifications/';
      const res = await apiClient.get(url);
      setVerifications(res.data);
    } catch (err) {
      console.error('Fetch error:', err);
      toast.error('Không thể tải danh sách yêu cầu xác minh.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProvider = async (providerId) => {
    try {
      setSelectedProviderId(providerId);
      const res = await apiClient.get(`/api/admin/provider-verifications/${providerId}/`);
      setSelectedProvider(res.data);
      setRejectingCategory(null);
      setRejectionReason('');
    } catch (err) {
      toast.error('Không thể tải thông tin chi tiết nhà cung cấp.');
    }
  };

  const handleApprove = async (providerId, category) => {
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
        const msg = err.response.data?.message || 'Yêu cầu này đã được xử lý bởi Admin khác hoặc trạng thái đã thay đổi.';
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

  const openRejectModal = (cat) => {
    setRejectingCategory(cat);
    setRejectionReason('');
  };

  const handleConfirmReject = async () => {
    if (!rejectionReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối. Provider cần lý do cụ thể để bổ sung hồ sơ.');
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
        toast.error(err.response?.data?.message || err.response?.data?.rejection_reason?.[0] || 'Từ chối thất bại.');
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* Top Header - Dedicated Admin Navbar */}
      <header style={{ 
        backgroundColor: '#0f172a', color: '#fff', padding: '0 24px', height: '64px', 
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: '1px solid #1e293b', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ 
              width: '36px', height: '36px', borderRadius: '10px', 
              background: 'linear-gradient(135deg, #e11d48, #be123c)', 
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800' 
            }}>
              V
            </div>
            <div>
              <span style={{ fontSize: '1.2rem', fontWeight: 800, letterSpacing: '-0.5px' }}>VIET<span style={{ color: '#e11d48' }}>UAL</span></span>
              <span style={{ marginLeft: '8px', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#e11d48', fontWeight: 700, textTransform: 'uppercase' }}>
                Admin Portal
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color: '#94a3b8' }}>
            <span>Đăng nhập với tư cách:</span>
            <strong style={{ color: '#f8fafc' }}>{user?.email || 'admin@vietual.vn'}</strong>
            <span style={{ padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#0369a1', color: '#e0f2fe', fontSize: '0.75rem', fontWeight: 600 }}>
              {user?.role?.toUpperCase()}
            </span>
          </div>

          <button 
            onClick={handleLogout}
            style={{ 
              display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', 
              backgroundColor: '#1e293b', color: '#f1f5f9', border: '1px solid #334155', 
              borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 500,
              transition: 'background 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#334155'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#1e293b'}
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      </header>

      {/* Main Container - Split View */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Left Sidebar: Verification Requests List */}
        <aside style={{ 
          width: '420px', backgroundColor: '#fff', borderRight: '1px solid #e2e8f0', 
          display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)'
        }}>
          {/* List Header & Filters */}
          <div style={{ padding: '20px', borderBottom: '1px solid #f1f5f9', backgroundColor: '#fafafa' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>Hồ sơ chờ phê duyệt</h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  {verifications.length} yêu cầu đang chờ xử lý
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
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* Category Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Filter size={16} style={{ color: '#64748b' }} />
              <select 
                value={selectedCategory} 
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{ 
                  flex: 1, padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', 
                  fontSize: '0.85rem', color: '#334155', backgroundColor: '#fff', outline: 'none' 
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
            {loading ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
                Đang tải danh sách chờ duyệt...
              </div>
            ) : verifications.length === 0 ? (
              <div style={{ padding: '60px 24px', textAlign: 'center', color: '#94a3b8' }}>
                <CheckCircle2 size={48} style={{ color: '#10b981', margin: '0 auto 12px', opacity: 0.8 }} />
                <h4 style={{ margin: 0, color: '#0f172a', fontSize: '1rem', fontWeight: 600 }}>Tất cả đã được xử lý!</h4>
                <p style={{ margin: '6px 0 0', fontSize: '0.85rem' }}>Hiện không có hồ sơ nào đang ở trạng thái pending.</p>
              </div>
            ) : (
              verifications.map((item) => {
                const isSelected = selectedProviderId === item.provider?.id;
                const catMeta = CATEGORY_LABELS[item.category] || { name: item.category, color: '#475569', bg: '#f1f5f9' };
                
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelectProvider(item.provider?.id)}
                    style={{
                      padding: '16px 20px',
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                      backgroundColor: isSelected ? '#eff6ff' : '#fff',
                      borderLeft: isSelected ? '4px solid #0284c7' : '4px solid transparent',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseOver={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                    onMouseOut={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = '#fff'; }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.95rem' }}>
                        {item.provider?.business_name || 'Doanh nghiệp'}
                      </div>
                      <span style={{ 
                        fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px',
                        color: catMeta.color, backgroundColor: catMeta.bg
                      }}>
                        {item.category.toUpperCase()}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: '#64748b' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={13} />
                        {new Date(item.requested_at).toLocaleString('vi-VN')}
                      </div>
                      <span style={{ color: '#0284c7', fontWeight: 500 }}>Xem hồ sơ &rarr;</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Main Panel: Provider Full Details & Approval Actions */}
        <main style={{ flex: 1, backgroundColor: '#f8fafc', overflowY: 'auto', padding: '32px 40px' }}>
          {!selectedProvider ? (
            <div style={{ 
              height: '100%', minHeight: '400px', display: 'flex', flexDirection: 'column', 
              alignItems: 'center', justifyContent: 'center', color: '#94a3b8' 
            }}>
              <ShieldCheck size={64} style={{ color: '#cbd5e1', marginBottom: '16px' }} />
              <h3 style={{ margin: 0, color: '#475569', fontSize: '1.2rem', fontWeight: 600 }}>
                Chọn một hồ sơ bên trái để xem chi tiết
              </h3>
              <p style={{ margin: '8px 0 0', fontSize: '0.9rem', maxWidth: '440px', textAlign: 'center' }}>
                Hệ thống hỗ trợ duyệt độc lập theo từng danh mục dịch vụ. Bạn có thể xem toàn bộ lịch sử các lần nộp hồ sơ trước khi đưa ra quyết định.
              </p>
            </div>
          ) : (
            <div style={{ maxWidth: '900px', margin: '0 auto' }}>
              {/* Provider Info Card */}
              <div style={{ 
                backgroundColor: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', 
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)', padding: '24px', marginBottom: '28px' 
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Building2 size={24} />
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: '#0f172a' }}>
                        {selectedProvider.provider_info?.business_name}
                      </h2>
                      <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        Provider ID: #{selectedProvider.provider_info?.id}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                  {/* Business License File */}
                  <div style={{ backgroundColor: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontWeight: 600, fontSize: '0.9rem', marginBottom: '10px' }}>
                      <FileText size={18} style={{ color: '#0284c7' }} />
                      Giấy phép kinh doanh / Giấy tờ xác minh
                    </div>
                    {selectedProvider.provider_info?.verification_document ? (
                      <a 
                        href={selectedProvider.provider_info.verification_document} 
                        target="_blank" 
                        rel="noreferrer" 
                        style={{ 
                          display: 'inline-flex', alignItems: 'center', gap: '6px', 
                          padding: '8px 14px', backgroundColor: '#fff', border: '1px solid #cbd5e1', 
                          borderRadius: '8px', color: '#0284c7', fontWeight: 600, textDecoration: 'none', fontSize: '0.85rem' 
                        }}
                      >
                        <ExternalLink size={15} /> Mở file tài liệu đính kèm
                      </a>
                    ) : (
                      <span style={{ color: '#ef4444', fontSize: '0.85rem' }}>Chưa có file tài liệu</span>
                    )}
                  </div>

                  {/* Bank Information */}
                  <div style={{ backgroundColor: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontWeight: 600, fontSize: '0.9rem', marginBottom: '10px' }}>
                      <CreditCard size={18} style={{ color: '#059669' }} />
                      Thông tin tài khoản ngân hàng
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#334155', lineHeight: '1.6' }}>
                      <div><strong>Ngân hàng:</strong> {selectedProvider.provider_info?.bank_code || 'Chưa cập nhật'}</div>
                      <div><strong>Số tài khoản:</strong> {selectedProvider.provider_info?.bank_account_no || 'Chưa cập nhật'}</div>
                      <div><strong>Chủ tài khoản:</strong> {selectedProvider.provider_info?.bank_account_holder || 'Chưa cập nhật'}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Category Status & Action Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                    Danh sách & Lịch sử duyệt từng danh mục dịch vụ
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                    Việc duyệt được thực hiện độc lập theo từng category (không duyệt chung 1 lần cho cả Provider).
                  </p>
                </div>
              </div>

              {/* Categories List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {selectedProvider.categories?.map((cat) => {
                  const catMeta = CATEGORY_LABELS[cat.category] || { name: cat.category, color: '#475569', bg: '#f1f5f9' };
                  const isPending = cat.status?.toLowerCase() === 'pending';
                  const isApproved = cat.status?.toLowerCase() === 'approved';
                  const isRejected = cat.status?.toLowerCase() === 'rejected';

                  return (
                    <div 
                      key={cat.id} 
                      style={{ 
                        backgroundColor: '#fff', borderRadius: '12px', padding: '20px 24px', 
                        border: `1px solid ${isPending ? '#fcd34d' : isApproved ? '#86efac' : '#fca5a5'}`,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                        {/* Category Left Meta */}
                        <div style={{ flex: 1, minWidth: '240px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                            <span style={{ 
                              padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700,
                              color: catMeta.color, backgroundColor: catMeta.bg 
                            }}>
                              {cat.category.toUpperCase()}
                            </span>
                            <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                              {catMeta.name}
                            </h4>
                            <span style={{ 
                              fontSize: '0.75rem', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px',
                              backgroundColor: isPending ? '#fef3c7' : isApproved ? '#dcfce7' : '#fee2e2',
                              color: isPending ? '#d97706' : isApproved ? '#16a34a' : '#dc2626'
                            }}>
                              {cat.status.toUpperCase()}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            Thời gian yêu cầu: {new Date(cat.requested_at).toLocaleString('vi-VN')}
                          </div>

                          {/* Rejection Reason notice if rejected */}
                          {cat.rejection_reason && (
                            <div style={{ 
                              marginTop: '12px', padding: '10px 14px', borderRadius: '8px', 
                              backgroundColor: '#fef2f2', border: '1px solid #fee2e2', color: '#991b1b', fontSize: '0.85rem' 
                            }}>
                              <strong>Lý do từ chối:</strong> {cat.rejection_reason}
                            </div>
                          )}
                        </div>

                        {/* Action Buttons for Pending Category */}
                        {isPending && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <button
                              onClick={() => handleApprove(selectedProvider.provider_info.id, cat.category)}
                              disabled={actionLoading}
                              style={{ 
                                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', 
                                backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '8px', 
                                fontWeight: 600, fontSize: '0.9rem', cursor: actionLoading ? 'not-allowed' : 'pointer',
                                transition: 'background 0.2s'
                              }}
                              onMouseOver={(e) => { if (!actionLoading) e.currentTarget.style.backgroundColor = '#059669'; }}
                              onMouseOut={(e) => { if (!actionLoading) e.currentTarget.style.backgroundColor = '#10b981'; }}
                            >
                              <CheckCircle2 size={18} /> Phê duyệt
                            </button>

                            <button
                              onClick={() => openRejectModal(cat)}
                              disabled={actionLoading}
                              style={{ 
                                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', 
                                backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', 
                                borderRadius: '8px', fontWeight: 600, fontSize: '0.9rem', cursor: actionLoading ? 'not-allowed' : 'pointer',
                                transition: 'background 0.2s'
                              }}
                              onMouseOver={(e) => { if (!actionLoading) e.currentTarget.style.backgroundColor = '#fecaca'; }}
                              onMouseOut={(e) => { if (!actionLoading) e.currentTarget.style.backgroundColor = '#fee2e2'; }}
                            >
                              <XCircle size={18} /> Từ chối
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Rejection Modal / Prompt */}
              {rejectingCategory && (
                <div style={{ 
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
                  backgroundColor: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(2px)', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' 
                }}>
                  <div style={{ 
                    backgroundColor: '#fff', borderRadius: '16px', maxWidth: '520px', width: '100%', 
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)', padding: '28px', border: '1px solid #e2e8f0' 
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <AlertTriangle size={22} />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                          Từ chối danh mục: {rejectingCategory.category.toUpperCase()}
                        </h3>
                        <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                          Provider: {selectedProvider.provider_info?.business_name}
                        </p>
                      </div>
                    </div>

                    <p style={{ fontSize: '0.9rem', color: '#475569', lineHeight: '1.5', marginBottom: '14px' }}>
                      Vui lòng nhập lý do từ chối cụ thể để Provider biết rõ nguyên nhân và tiến hành bổ sung hồ sơ theo quy định:
                    </p>

                    <textarea
                      rows={4}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Ví dụ: Giấy phép kinh doanh mờ không rõ số đăng ký; hoặc chưa đủ chứng chỉ hành nghề du lịch quốc tế..."
                      style={{ 
                        width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #cbd5e1', 
                        fontSize: '0.9rem', outline: 'none', resize: 'vertical', boxSizing: 'border-box',
                        fontFamily: 'inherit'
                      }}
                    />

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                      <button
                        onClick={() => setRejectingCategory(null)}
                        disabled={actionLoading}
                        style={{ 
                          padding: '10px 18px', backgroundColor: '#f1f5f9', color: '#475569', 
                          border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' 
                        }}
                      >
                        Huỷ bỏ
                      </button>
                      <button
                        onClick={handleConfirmReject}
                        disabled={actionLoading}
                        style={{ 
                          padding: '10px 20px', backgroundColor: '#dc2626', color: '#fff', 
                          border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: '6px'
                        }}
                      >
                        {actionLoading ? 'Đang xử lý...' : 'Xác nhận từ chối'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
