import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../i18n';

export default function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const currentLang = SUPPORTED_LANGUAGES.find(
    (l) => l.code === i18n.language || i18n.language.startsWith(l.code)
  ) || SUPPORTED_LANGUAGES[0];

  const handleSelect = (langCode) => {
    i18n.changeLanguage(langCode);
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div style={{ position: 'relative' }} ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="btn btn-outline"
        style={{ padding: '0.38rem 0.72rem', minHeight: '38px', gap: '0.35rem', fontSize: '0.84rem' }}
        title={`Ngôn ngữ: ${currentLang.name}`}
        aria-label={`Chọn ngôn ngữ (${currentLang.name})`}
      >
        <span style={{ fontSize: '1.05rem', lineHeight: 1 }}>{currentLang.flag}</span>
        <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>{currentLang.code}</span>
        <ChevronDown size={13} style={{ opacity: 0.7 }} />
      </button>

      {isOpen && (
        <div
          className="glass-panel"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '180px',
            padding: '0.5rem',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 1100,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
          }}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              onClick={() => handleSelect(lang.code)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.5rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                width: '100%',
                textAlign: 'left',
                backgroundColor: currentLang.code === lang.code ? 'var(--primary-light)' : 'transparent',
                color: currentLang.code === lang.code ? 'var(--primary)' : 'var(--text-primary)',
                fontWeight: currentLang.code === lang.code ? 700 : 500,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ fontSize: '1.15rem' }}>{lang.flag}</span>
                <span>{lang.name}</span>
              </div>
              {currentLang.code === lang.code && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
