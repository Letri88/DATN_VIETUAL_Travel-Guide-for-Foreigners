import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, ArrowRight, ShieldAlert, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import HeroBanner from '../components/HeroBanner';
import CategoryCard from '../components/CategoryCard';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';

export default function HomePage({ onOpenEmergency }) {
  const { t, i18n } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadHomeData() {
      setLoading(true);
      try {
        const [cats, arts] = await Promise.all([
          handbookAPI.getCategories(i18n.language),
          handbookAPI.getArticles({ featured: true, lang: i18n.language }),
        ]);
        if (isMounted) {
          setCategories(cats);
          setFeaturedArticles(arts);
        }
      } catch (err) {
        console.error('Failed to load home data', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadHomeData();
    return () => { isMounted = false; };
  }, [i18n.language]);

  return (
    <div>
      <HeroBanner />

      {/* Categories Section */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t('categories.section_title')}</h2>
              <p className="section-subtitle">{t('categories.section_subtitle')}</p>
            </div>
            <Link to="/categories/visa-legal" className="btn btn-outline" style={{ gap: '0.4rem' }}>
              <span>{t('categories.view_all')}</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="grid-categories">
            {categories.map((category) => (
              <CategoryCard key={category.id || category.slug} category={category} />
            ))}
          </div>
        </div>
      </section>

      {/* Featured Articles Section */}
      <section className="section" style={{ backgroundColor: 'rgba(13, 148, 136, 0.03)' }}>
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t('featured.section_title')}</h2>
              <p className="section-subtitle">{t('featured.section_subtitle')}</p>
            </div>
          </div>

          <div className="grid-articles">
            {featuredArticles.map((article) => (
              <ArticleCard key={article.id || article.slug} article={article} />
            ))}
          </div>
        </div>
      </section>

      {/* 24/7 Emergency Support Section */}
      <section className="section">
        <div className="container">
          <div className="emergency-banner" style={{
            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(220, 38, 38, 0.15) 100%)',
            border: '1.5px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 'var(--radius-xl)',
            padding: '3rem 2.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.5rem',
            textAlign: 'center',
            alignItems: 'center',
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: '#fee2e2',
              color: '#dc2626',
              padding: '0.35rem 1rem',
              borderRadius: 'var(--radius-full)',
              fontWeight: 700,
              fontSize: '0.85rem',
            }}>
              <ShieldAlert size={18} />
              <span>{t('emergency_hub.badge')}</span>
            </div>

            <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              {t('emergency_hub.title')}
            </h2>

            <p style={{ maxWidth: '650px', color: 'var(--text-secondary)', fontSize: '1.05rem', margin: 0, lineHeight: 1.6 }}>
              {t('emergency_hub.desc')}
            </p>

            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link to="/emergency" className="btn btn-emergency" style={{ padding: '0.75rem 1.75rem', fontSize: '1rem' }}>
                <ShieldAlert size={18} />
                <span>{t('emergency_hub.btn_view_directory')}</span>
              </Link>
              <a href="tel:115" className="btn btn-outline" style={{ padding: '0.75rem 1.5rem', fontSize: '1rem' }}>
                <span>{t('emergency_hub.btn_call_medical')}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
