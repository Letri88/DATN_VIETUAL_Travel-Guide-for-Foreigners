import React from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Mail, Globe, Calendar, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return (
      <div className="container section-py" style={{ textAlign: 'center' }}>
        <h2>Vui lòng đăng nhập để xem thông tin hồ sơ</h2>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="container section-py animate-fade-in" style={{ maxWidth: '640px' }}>
      <div className="glass-panel" style={{ padding: '2.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '2rem', paddingBottom: '1.5rem', borderBottom: '1px solid var(--border-color)' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'var(--primary)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              fontWeight: 800,
            }}
          >
            {user.username?.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 style={{ fontSize: '1.6rem' }}>{user.username}</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Thành viên cộng đồng Vietual</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Mail size={18} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Email</div>
              <div style={{ fontWeight: 600 }}>{user.email || 'Chưa cung cấp'}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Globe size={18} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Quốc gia / Ngôn ngữ</div>
              <div style={{ fontWeight: 600 }}>{user.country_of_origin || 'Quốc tế'} ({user.preferred_language?.toUpperCase()})</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Calendar size={18} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Ngày tham gia</div>
              <div style={{ fontWeight: 600 }}>{user.date_joined ? new Date(user.date_joined).toLocaleDateString() : '2026'}</div>
            </div>
          </div>
        </div>

        <button onClick={handleLogout} className="btn btn-outline" style={{ color: 'var(--accent-red)', borderColor: 'rgba(239,68,68,0.3)', width: '100%', padding: '0.75rem' }}>
          <LogOut size={16} />
          <span>Đăng xuất khỏi tài khoản</span>
        </button>
      </div>
    </div>
  );
}
