import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, PhoneCall, X, MapPin, ArrowRight } from 'lucide-react';
import { handbookAPI } from '../api/handbook';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function EmergencyModal({ isOpen, onClose }) {
  const { t } = useTranslation();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  const { tr } = useAutoTranslate(
    isOpen ? contacts.flatMap((c) => [c.title, c.address]) : []
  );

  useEffect(() => {
    if (isOpen) {
      handbookAPI.getEmergencyContacts().then((data) => {
        setContacts(data);
        setLoading(false);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hotlines = [
    { name: t('emergency_hub.medical_name'), number: '115', color: '#ef4444', desc: t('emergency_hub.medical_desc') },
    { name: t('emergency_hub.police_name'), number: '113', color: '#3b82f6', desc: t('emergency_hub.police_desc') },
    { name: t('emergency_hub.fire_name'), number: '114', color: '#f59e0b', desc: t('emergency_hub.fire_desc') },
  ];

  return createPortal(
    <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={onClose}>
      <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: '#ef4444',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.35rem' }}>{t('emergency_hub.title')}</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('emergency_hub.desc')}</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-icon" style={{ borderRadius: '50%' }}>
            <X size={18} />
          </button>
        </div>

        {/* Big Quick Call Buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {hotlines.map((item) => (
            <a
              key={item.number}
              href={`tel:${item.number}`}
              style={{
                background: item.color,
                color: '#fff',
                borderRadius: 'var(--radius-md)',
                padding: '1rem 0.5rem',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.3rem',
                boxShadow: `0 4px 12px ${item.color}40`,
                transition: 'transform 0.2s',
              }}
            >
              <PhoneCall size={20} />
              <span style={{ fontSize: '1.4rem', fontWeight: 800 }}>{item.number}</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, opacity: 0.9 }}>{item.name}</span>
            </a>
          ))}
        </div>

        {/* Embassy & Contacts list */}
        <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          {t('emergency_hub.embassy_list')}
        </h4>
        <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {loading ? (
            <p style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)' }}>{t('emergency_hub.loading_contacts')}</p>
          ) : (
            contacts
              .filter((c) => c.contact_type === 'embassy' || c.contact_type === 'helpline')
              .map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.75rem',
                    background: 'var(--bg-card)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{tr(c.title)}</div>
                    {c.address && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        <MapPin size={12} />
                        <span>{tr(c.address)}</span>
                      </div>
                    )}
                  </div>
                  <a
                    href={`tel:${c.phone_number}`}
                    className="btn btn-primary"
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.85rem', gap: '0.3rem' }}
                  >
                    <PhoneCall size={13} />
                    <span>{c.phone_number}</span>
                  </a>
                </div>
              ))
          )}
        </div>

        <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end' }}>
          <Link
            to="/emergency"
            onClick={onClose}
            className="btn btn-outline"
            style={{ fontSize: '0.88rem', padding: '0.5rem 1rem' }}
          >
            <span>{t('emergency_hub.btn_view_directory', 'Xem đầy đủ Danh bạ Khẩn cấp')}</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}
