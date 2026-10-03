import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, PhoneCall, MapPin, Building2, Search, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { handbookAPI } from '../api/handbook';

export default function EmergencyPage() {
  const { t, i18n } = useTranslation();
  const [contacts, setContacts] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadContacts() {
      setLoading(true);
      try {
        const data = await handbookAPI.getEmergencyContacts({
          type: filterType,
          lang: i18n.language,
        });
        setContacts(data);
      } catch (err) {
        console.error('Failed to load emergency contacts', err);
      } finally {
        setLoading(false);
      }
    }
    loadContacts();
  }, [filterType, i18n.language]);

  const filteredContacts = contacts.filter((c) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.title.toLowerCase().includes(term) ||
      c.phone_number.includes(term) ||
      (c.city && c.city.toLowerCase().includes(term))
    );
  });

  return (
    <div className="section">
      <div className="container">
        <Link to="/" className="btn btn-outline" style={{ display: 'inline-flex', padding: '0.4rem 0.8rem', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
          <ArrowLeft size={16} />
          <span>{t('nav.home')}</span>
        </Link>

        {/* Emergency Header */}
        <div style={{ textAlign: 'center', maxWidth: '750px', margin: '0 auto 3rem auto' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            backgroundColor: '#fee2e2',
            color: '#dc2626',
            padding: '0.4rem 1.25rem',
            borderRadius: 'var(--radius-full)',
            fontWeight: 700,
            fontSize: '0.9rem',
            marginBottom: '1rem',
          }}>
            <ShieldAlert size={18} />
            <span>{t('emergency_hub.badge')}</span>
          </div>

          <h1 style={{ fontSize: '2.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '1rem' }}>
            {t('emergency_hub.title')}
          </h1>
          <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {t('emergency_hub.desc')}
          </p>

          {/* Quick Search */}
          <div style={{ marginTop: '2rem', position: 'relative' }}>
            <input
              type="text"
              placeholder={t('emergency_hub.search_placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.85rem 1.25rem 0.85rem 3rem',
                borderRadius: 'var(--radius-full)',
                border: '1.5px solid var(--border-color)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontSize: '1rem',
                outline: 'none',
                boxShadow: 'var(--shadow-sm)',
              }}
            />
            <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)' }} />
          </div>
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '2.5rem' }}>
          {[
            { key: 'all', label: t('emergency_hub.filter_all') },
            { key: 'medical', label: t('emergency_hub.filter_medical') },
            { key: 'police', label: t('emergency_hub.filter_police') },
            { key: 'embassy', label: t('emergency_hub.filter_embassy') },
            { key: 'helpline', label: t('emergency_hub.filter_helpline') },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setFilterType(item.key)}
              className={`btn ${filterType === item.key ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '0.45rem 1rem', fontSize: '0.9rem', borderRadius: 'var(--radius-full)' }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Emergency Contacts Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.5rem' }}>
          {filteredContacts.map((contact) => (
            <div
              key={contact.id}
              className="glass-panel"
              style={{
                padding: '1.75rem',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '0.2rem 0.6rem',
                    borderRadius: 'var(--radius-full)',
                    background: contact.contact_type === 'medical' ? '#fee2e2' : contact.contact_type === 'police' ? '#dbeafe' : 'var(--primary-light)',
                    color: contact.contact_type === 'medical' ? '#dc2626' : contact.contact_type === 'police' ? '#2563eb' : 'var(--primary)',
                  }}>
                    {contact.city || 'Việt Nam'}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  {contact.title}
                </h3>
                {contact.description && (
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                    {contact.description}
                  </p>
                )}
                {contact.address && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1.25rem' }}>
                    <MapPin size={14} /> {contact.address}
                  </p>
                )}
              </div>

              <a
                href={`tel:${contact.phone_number.replace(/\s+/g, '')}`}
                className="btn btn-emergency btn-block"
                style={{ textDecoration: 'none', padding: '0.7rem 1rem' }}
              >
                <PhoneCall size={16} />
                <span>{contact.phone_number}</span>
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
