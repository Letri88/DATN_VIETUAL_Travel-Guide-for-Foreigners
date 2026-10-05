import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../api/client';
import { Building, CheckCircle2, Clock, XCircle, LayoutDashboard, Settings, LogOut } from 'lucide-react';

export default function ProviderDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'provider') {
      navigate('/');
      return;
    }

    const fetchCategories = async () => {
      try {
        const res = await apiClient.get('/api/provider/categories/');
        setCategories(res.data);
      } catch (err) {
        console.error('Failed to fetch categories', err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchCategories();
  }, [user, navigate]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getStatusConfig = (status) => {
    switch(status) {
      case 'PENDING':
        return { icon: <Clock size={20} />, color: '#f59e0b', bg: '#fef3c7', border: '#fde68a', text: 'Đang xét duyệt' };
      case 'APPROVED':
        return { icon: <CheckCircle2 size={20} />, color: '#10b981', bg: '#d1fae5', border: '#a7f3d0', text: 'Đã duyệt' };
      case 'REJECTED':
        return { icon: <XCircle size={20} />, color: '#ef4444', bg: '#fee2e2', border: '#fecaca', text: 'Từ chối' };
      default:
        return { icon: <Clock size={20} />, color: '#6b7280', bg: '#f3f4f6', border: '#e5e7eb', text: status };
    }
  };

  if (loading) {
    return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-secondary)', color: 'var(--primary)' }}>Đang tải Dashboard...</div>;
  }

  const isAllPendingOrRejected = categories.length > 0 && categories.every(c => c.status !== 'APPROVED');

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg-secondary)', display: 'flex', flexDirection: 'row', fontFamily: 'inherit' }}>
      {/* Sidebar */}
      <aside style={{ width: '260px', backgroundColor: 'var(--bg-primary)', borderRight: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Building size={20} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>Vietual</h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Provider Portal</p>
          </div>
        </div>
        
        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <div style={{ padding: '12px 16px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <LayoutDashboard size={18} />
            Tổng quan
          </div>
          <div style={{ padding: '12px 16px', color: 'var(--text-secondary)', borderRadius: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <Settings size={18} />
            Hồ sơ doanh nghiệp
          </div>
          
          <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
            <button onClick={handleLogout} style={{ width: '100%', padding: '12px 16px', color: '#ef4444', backgroundColor: 'transparent', border: 'none', borderRadius: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', textAlign: 'left' }}>
              <LogOut size={18} />
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '32px', overflowY: 'auto' }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
          
          <header>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>Xin chào, {user?.username || user?.email}!</h1>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Chào mừng bạn đến với trung tâm quản lý Nhà cung cấp.</p>
          </header>

          {isAllPendingOrRejected && (
            <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '16px', padding: '24px', display: 'flex', gap: '16px' }}>
              <div style={{ color: '#f59e0b', marginTop: '2px' }}><Clock size={24} /></div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#92400e', margin: '0 0 8px 0' }}>Hồ sơ đang trong quá trình xét duyệt</h3>
                <p style={{ color: '#b45309', margin: 0, lineHeight: 1.5 }}>Hiện tại các dịch vụ bạn đăng ký chưa được duyệt. Bạn chưa thể đăng tải hoặc quản lý sản phẩm trên hệ thống. Vui lòng kiên nhẫn chờ đợi, Admin sẽ phản hồi trong thời gian sớm nhất.</p>
              </div>
            </div>
          )}

          <section>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>Trạng thái các danh mục dịch vụ của bạn</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {categories.map(cat => {
                const config = getStatusConfig(cat.status);
                return (
                  <div key={cat.id} style={{ padding: '20px', borderRadius: '16px', border: `1px solid ${config.border}`, backgroundColor: 'var(--bg-primary)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{cat.category}</div>
                      <div style={{ padding: '8px', borderRadius: '50%', backgroundColor: config.bg, color: config.color }}>
                        {config.icon}
                      </div>
                    </div>
                    <div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, backgroundColor: config.bg, color: config.color }}>
                        <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: config.color }}></div>
                        {config.text}
                      </div>
                      {cat.rejection_reason && (
                        <p style={{ marginTop: '12px', fontSize: '0.875rem', color: '#dc2626', backgroundColor: '#fef2f2', padding: '8px', borderRadius: '8px', border: '1px solid #fee2e2' }}>
                          <strong>Lý do từ chối:</strong> {cat.rejection_reason}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
              {categories.length === 0 && (
                <div style={{ gridColumn: '1 / -1', padding: '32px', textAlign: 'center', backgroundColor: 'var(--bg-secondary)', border: '1px dashed var(--border-color)', borderRadius: '16px', color: 'var(--text-secondary)' }}>
                  Bạn chưa đăng ký danh mục dịch vụ nào.
                </div>
              )}
            </div>
          </section>

          {!isAllPendingOrRejected && categories.length > 0 && (
            <section style={{ marginTop: '32px', paddingTop: '32px', borderTop: '1px solid var(--border-color)' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>Bắt đầu kinh doanh</h2>
              <div style={{ backgroundColor: 'var(--bg-primary)', padding: '24px', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Bạn đã có danh mục được duyệt! Tính năng Đăng bài và Quản lý sản phẩm đang được xây dựng (Coming soon trong các cụm tính năng tới).</p>
              </div>
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
