import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, PhoneCall, MapPin, Building2, HeartHandshake, Search } from 'lucide-react';
import { handbookAPI } from '../api/handbook';

export default function EmergencyPage() {
  const { t } = useTranslation();
  const [contacts, setContacts] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadContacts() {
      try {
        const data = await handbookAPI.getEmergencyContacts();
        setContacts(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadContacts();
  }, []);

  const filtered = contacts.filter((c) => {
    const matchType = filterType === 'all' || c.contact_type === filterType;
    const matchSearch =
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone_number.includes(searchTerm) ||
      (c.city && c.city.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchType && matchSearch;
  });

  return (
    <div className="container section-py animate-fade-in">
      <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 3rem' }}>
        <div className="hero-badge" style={{ color: 'var(--accent-red)', borderColor: 'rgba(239, 68, 68, 0.3)' }}>
          <ShieldAlert size={16} />
          <span>Trung tâm Trợ giúp Khẩn cấp 24/7</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2.2rem, 4vw, 3rem)', marginTop: '0.5rem' }}>
          Danh Bạ Cứu Hộ & Ngoại Giao
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginTop: '0.75rem' }}>
          Đường dây nóng hỗ trợ khẩn cấp, bệnh viện quốc tế, cảnh sát và đại sứ quán các quốc gia tại Việt Nam.
        </p>
      </div>

      {/* 3 Core Emergency Numbers Banner */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
        <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', borderTop: '4px solid #ef4444' }}>
          <span style={{ fontSize: '2.5rem' }}>🚑</span>
          <h3 style={{ fontSize: '1.4rem', marginTop: '0.5rem' }}>Cấp Cứu Y Tế</h3>
          <a
            href="tel:115"
            className="btn btn-emergency"
            style={{ marginTop: '1rem', width: '100%', fontSize: '1.25rem', padding: '0.75rem' }}
          >
            <PhoneCall size={20} />
            <span>Gọi 115</span>
          </a>
        </div>

        <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', borderTop: '4px solid #3b82f6' }}>
          <span style={{ fontSize: '2.5rem' }}>👮</span>
          <h3 style={{ fontSize: '1.4rem', marginTop: '0.5rem' }}>Cảnh Sát / Công An</h3>
          <a
            href="tel:113"
            className="btn btn-primary"
            style={{ marginTop: '1rem', width: '100%', fontSize: '1.25rem', padding: '0.75rem', background: '#2563eb' }}
          >
            <PhoneCall size={20} />
            <span>Gọi 113</span>
          </a>
        </div>

        <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', borderTop: '4px solid #f59e0b' }}>
          <span style={{ fontSize: '2.5rem' }}>🚒</span>
          <h3 style={{ fontSize: '1.4rem', marginTop: '0.5rem' }}>Cứu Nạn & PCCC</h3>
          <a
            href="tel:114"
            className="btn btn-primary"
            style={{ marginTop: '1rem', width: '100%', fontSize: '1.25rem', padding: '0.75rem', background: '#d97706' }}
          >
            <PhoneCall size={20} />
            <span>Gọi 114</span>
          </a>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'embassy', label: 'Đại sứ quán' },
            { id: 'helpline', label: 'Trợ giúp du khách' },
            { id: 'police', label: 'Công an' },
            { id: 'medical', label: 'Y tế' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setFilterType(item.id)}
              className={`btn ${filterType === item.id ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 'var(--radius-full)', padding: '0.4rem 1rem', fontSize: '0.88rem' }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="search-bar" style={{ maxWidth: '320px', padding: '0.35rem 0.85rem' }}>
          <Search size={16} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm cơ quan, số điện thoại..."
            style={{ fontSize: '0.9rem' }}
          />
        </div>
      </div>

      {/* Directory Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.5rem' }}>
        {filtered.map((item) => (
          <div key={item.id} className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                <span className="article-badge" style={{ textTransform: 'capitalize' }}>{item.contact_type}</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{item.city}</span>
              </div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '0.5rem' }}>{item.title}</h3>
              {item.description && (
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                  {item.description}
                </p>
              )}
              {item.address && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                  <MapPin size={14} />
                  <span>{item.address}</span>
                </div>
              )}
            </div>

            <a
              href={`tel:${item.phone_number}`}
              className="btn btn-outline"
              style={{ width: '100%', borderColor: 'var(--primary)', color: 'var(--primary)', fontWeight: 700 }}
            >
              <PhoneCall size={16} />
              <span>{item.phone_number}</span>
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
