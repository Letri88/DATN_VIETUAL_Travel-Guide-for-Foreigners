import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Sparkles, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function HeroBanner({ onSearch }) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (keyword.trim()) {
      if (onSearch) {
        onSearch(keyword.trim());
      } else {
        navigate(`/categories?search=${encodeURIComponent(keyword.trim())}`);
      }
    }
  };

  return (
    <section className="hero">
      <div className="container animate-fade-in">
        <div className="hero-badge">
          <Sparkles size={16} />
          <span>{t('hero.badge')}</span>
        </div>

        <h1 className="hero-title">
          {t('hero.title_part1')}
          <span className="highlight">{t('hero.title_part2')}</span>
        </h1>

        <p className="hero-desc">{t('hero.desc')}</p>

        {/* Dynamic Search Bar */}
        <div className="search-bar-wrap">
          <form onSubmit={handleSubmit} className="search-bar">
            <Search size={20} style={{ color: 'var(--primary)', marginLeft: '0.2rem' }} />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t('hero.search_placeholder')}
            />
            <button type="submit" className="btn btn-primary" style={{ padding: '0.55rem 1.15rem' }}>
              <span>Tìm kiếm</span>
              <ArrowRight size={16} />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
