import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, PhoneCall, MapPin, Search } from 'lucide-react';
import { handbookAPI } from '../api/handbook';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function EmergencyPage() {
  const { t, i18n } = useTranslation();
  const [contacts, setContacts] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const { tr } = useAutoTranslate(
    contacts.flatMap((c) => [c.title, c.description, c.address, c.city])
  );

  useEffect(() => {
    async function loadContacts() {
      try {
        const data = await handbookAPI.getEmergencyContacts({
          type: filterType,
          lang: i18n.language,
        });
        setContacts(data);
      } catch (err) {
        console.error('Failed to load emergency contacts', err);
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
    <div>
      {/* Emergency White & Soft Sky-Blue Banner */}
      <section className="wt-page-banner">
        <div className="container" style={{ textAlign: 'center', maxWidth: '800px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            backgroundColor: '#fee2e2',
            border: '1px solid #fecaca',
            color: '#dc2626',
            padding: '0.35rem 1rem',
            borderRadius: 'var(--radius-full)',
            fontWeight: 700,
            fontSize: '0.82rem',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: '1rem',
          }}>
            <ShieldAlert size={17} />
            <span>{t('emergency_hub.badge')}</span>
          </div>

          <h1 style={{ fontSize: 'clamp(1.95rem, 4vw, 2.6rem)', fontWeight: 800, color: 'var(--heading-color)', marginBottom: '0.85rem' }}>
            {t('emergency_hub.title')}
          </h1>
          <p style={{ fontSize: '1.04rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.75rem' }}>
            {t('emergency_hub.desc')}
          </p>

          {/* Quick Search */}
          <div style={{ position: 'relative', maxWidth: '620px', margin: '0 auto' }}>
            <input
              type="text"
              placeholder={t('emergency_hub.search_placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.85rem 1.25rem 0.85rem 3rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px solid var(--border-color)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontSize: '0.98rem',
                outline: 'none',
                boxShadow: '0 10px 26px rgba(2, 132, 199, 0.1)',
              }}
            />
            <Search size={18} color="#0284c7" style={{ position: 'absolute', left: '1.1rem', top: '50%', transform: 'translateY(-50%)' }} />
          </div>
        </div>
      </section>

      <div className="section" style={{ paddingTop: '2.5rem' }}>
        <div className="container">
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
                style={{ padding: '0.45rem 1.1rem', fontSize: '0.9rem' }}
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
                    {tr(contact.city || 'Việt Nam')}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  {tr(contact.title)}
                </h3>
                {contact.description && (
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                    {tr(contact.description)}
                  </p>
                )}
                {contact.address && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1.25rem' }}>
                    <MapPin size={14} /> {tr(contact.address)}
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
    </div>
  );
}
