import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, ArrowRight, ShieldAlert, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import HeroBanner from '../components/HeroBanner';
import CategoryCard from '../components/CategoryCard';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';

export default function HomePage({ onOpenEmergency }) {
  const { t } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [cats, arts] = await Promise.all([
          handbookAPI.getCategories(),
          handbookAPI.getArticles({ featured: 'true' }),
        ]);
        setCategories(cats);
        setFeaturedArticles(arts);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="animate-fade-in">
      {/* Hero Section */}
      <HeroBanner />

      {/* Categories Grid */}
      <section className="container section-py" style={{ paddingTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '1.5rem' }}>
          <div>
            <span style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Khám phá theo chủ đề
            </span>
            <h2 style={{ fontSize: '2rem', marginTop: '0.25rem' }}>{t('categories.title')}</h2>
          </div>
        </div>

        <div className="grid-categories">
          {categories.map((cat) => (
            <CategoryCard key={cat.id || cat.slug} category={cat} />
          ))}
        </div>
      </section>

      {/* SOS Banner Quick Callout */}
      <section className="container" style={{ margin: '2rem auto' }}>
        <div
          className="glass-panel"
          style={{
            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(245, 158, 11, 0.08) 100%)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            padding: '2rem 2.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: '#ef4444',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(239, 68, 68, 0.4)',
              }}
            >
              <ShieldAlert size={28} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>Cần trợ giúp khẩn cấp tại Việt Nam?</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                Cứu thương 115 • Cảnh sát 113 • Cứu hỏa 114 • Danh bạ Đại sứ quán các quốc gia.
              </p>
            </div>
          </div>
          <button onClick={onOpenEmergency} className="btn btn-emergency" style={{ padding: '0.75rem 1.5rem' }}>
            <span>Mở Danh Bạ Cứu Hộ</span>
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {/* Featured Articles */}
      <section className="container section-py">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2rem' }}>
          <div>
            <span style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Kiến thức & Kinh nghiệm
            </span>
            <h2 style={{ fontSize: '2rem', marginTop: '0.25rem' }}>{t('featured.title')}</h2>
          </div>
          <Link
            to="/categories"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              color: 'var(--primary)',
              fontWeight: 700,
            }}
          >
            <span>Xem tất cả bài viết</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        <div className="grid-articles">
          {featuredArticles.map((art) => (
            <ArticleCard key={art.id || art.slug} article={art} />
          ))}
        </div>
      </section>
    </div>
  );
}
