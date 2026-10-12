import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, ArrowRight, ShieldAlert, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import HeroBanner from '../components/HeroBanner';
import CategoryCard from '../components/CategoryCard';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';
import { getPublicServices } from '../api/publicServices';
import { MapPin, Compass } from 'lucide-react';

export default function HomePage({ onOpenEmergency }) {
  const { t, i18n } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [featuredServices, setFeaturedServices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadHomeData() {
      setLoading(true);
      try {
        const [cats, arts, servicesRes] = await Promise.all([
          handbookAPI.getCategories(i18n.language),
          handbookAPI.getArticles({ featured: true, lang: i18n.language }),
          getPublicServices({ page_size: 4 }).catch(() => ({ results: [] }))
        ]);
        if (isMounted) {
          setCategories(cats);
          setFeaturedArticles(arts);
          setFeaturedServices(servicesRes.results || []);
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

      {/* Featured Approved Services Section */}
      {featuredServices.length > 0 && (
        <section className="section" style={{ backgroundColor: '#ffffff' }}>
          <div className="container">
            <div className="section-header">
              <div>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#0284c7',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '6px'
                }}>
                  <Sparkles size={16} /> Dịch vụ & Trải nghiệm chọn lọc
                </div>
                <h2 className="section-title">Khám phá Dịch vụ Đã Kiểm Duyệt</h2>
                <p className="section-subtitle">Các tour du lịch, căn hộ và tiện ích được xác minh danh tính và kiểm duyệt chất lượng nghiêm ngặt.</p>
              </div>
              <Link to="/services" className="btn btn-outline" style={{ gap: '0.4rem' }}>
                <span>Xem tất cả dịch vụ</span>
                <ArrowRight size={16} />
              </Link>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '24px'
            }}>
              {featuredServices.map((svc) => (
                <Link
                  key={svc.id}
                  to={`/services/${svc.id}`}
                  style={{
                    textDecoration: 'none',
                    backgroundColor: '#ffffff',
                    borderRadius: '14px',
                    overflow: 'hidden',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'transform 0.2s, box-shadow 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 10px 25px rgba(0,0,0,0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 15px rgba(0,0,0,0.04)';
                  }}
                >
                  <div style={{ height: '170px', position: 'relative', overflow: 'hidden', backgroundColor: '#e2e8f0' }}>
                    <img
                      src={svc.primary_image}
                      alt={svc.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      loading="lazy"
                    />
                    <div style={{
                      position: 'absolute',
                      bottom: '8px',
                      left: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'rgba(15, 23, 42, 0.75)',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 600
                    }}>
                      <MapPin size={11} color="#38bdf8" />
                      <span>{svc.region_name || 'Toàn quốc'}</span>
                    </div>
                  </div>

                  <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600, marginBottom: '4px' }}>
                      {svc.provider_business_name}
                    </div>
                    <h4 style={{
                      margin: '0 0 10px',
                      fontSize: '14.5px',
                      fontWeight: 700,
                      color: '#0f172a',
                      lineHeight: 1.4,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden'
                    }}>
                      {svc.title}
                    </h4>
                    <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: '15px', fontWeight: 800, color: '#0284c7' }}>
                        {Number(svc.price).toLocaleString('vi-VN')} ₫
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: '#0284c7' }}>
                        Xem ngay →
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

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
