import React, { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, MapPin, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import HeroBanner from '../components/HeroBanner';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';
import { getPublicServices } from '../api/publicServices';
import { TOUR_EXPERIENCES } from '../constants/tourExperiences';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function HomePage() {
  const { t, i18n } = useTranslation();
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [featuredServices, setFeaturedServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDraggingTour, setIsDraggingTour] = useState(false);

  const tourTrackRef = useRef(null);
  const isHoveringTourRef = useRef(false);
  const isPointerDownTourRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const hasDraggedTourRef = useRef(false);

  const { tr } = useAutoTranslate(
    featuredServices.map((svc) => svc.title),
    featuredServices.flatMap((svc) => [svc.region_name, svc.provider_business_name])
  );

  useEffect(() => {
    const track = tourTrackRef.current;
    if (!track) return undefined;

    let rafId;
    let lastTime = performance.now();

    const step = (now) => {
      const dt = Math.min(now - lastTime, 40);
      lastTime = now;

      if (!isHoveringTourRef.current && !isPointerDownTourRef.current) {
        const halfWidth = track.scrollWidth / 2;
        if (halfWidth > 0) {
          track.scrollLeft += dt * 0.045;
          if (track.scrollLeft >= halfWidth) {
            track.scrollLeft -= halfWidth;
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleTourPointerDown = (e) => {
    if (e.pointerType === 'touch') {
      isPointerDownTourRef.current = true;
      return;
    }
    const track = tourTrackRef.current;
    if (!track) return;
    isPointerDownTourRef.current = true;
    hasDraggedTourRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollRef.current = track.scrollLeft;
    setIsDraggingTour(true);
  };

  const handleTourPointerMove = (e) => {
    if (!isPointerDownTourRef.current || e.pointerType === 'touch') return;
    const track = tourTrackRef.current;
    if (!track) return;
    const deltaX = e.clientX - dragStartXRef.current;
    if (Math.abs(deltaX) > 6) {
      hasDraggedTourRef.current = true;
    }
    const halfWidth = track.scrollWidth / 2;
    let nextScroll = dragStartScrollRef.current - deltaX;
    if (halfWidth > 0) {
      if (nextScroll < 0) nextScroll += halfWidth;
      else if (nextScroll >= halfWidth) nextScroll -= halfWidth;
    }
    track.scrollLeft = nextScroll;
  };

  const handleTourPointerUpOrCancel = () => {
    isPointerDownTourRef.current = false;
    setIsDraggingTour(false);
    setTimeout(() => {
      hasDraggedTourRef.current = false;
    }, 60);
  };

  const handleTourCardClick = (e) => {
    if (hasDraggedTourRef.current) {
      e.preventDefault();
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function loadHomeData() {
      setLoading(true);
      try {
        const [arts, servicesRes] = await Promise.all([
          handbookAPI.getArticles({ featured: true, lang: i18n.language }),
          getPublicServices({ page_size: 4 }).catch(() => ({ results: [] }))
        ]);
        if (isMounted) {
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

      {/* Khám phá Trải nghiệm Tour theo danh mục (Tự động chuyển động mượt & vuốt/kéo ngang) */}
      <section className="wt-tour-strip-section" aria-label="Khám phá trải nghiệm tour">
        <div className="container">
          <div className="wt-tour-strip-head">
            <div>
              <div className="wt-tour-strip-kicker">{t('tour_exp.kicker')}</div>
              <h2 className="wt-tour-strip-title">{t('tour_exp.section_title')}</h2>
            </div>

            <div className="wt-tour-strip-controls">
              <Link
                to="/services?type=tour"
                className="btn btn-outline"
                style={{ padding: '0.45rem 0.95rem', fontSize: '0.84rem', minHeight: '38px' }}
              >
                <span>{t('tour_exp.all_tours')}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          <div
            className={`wt-tour-track ${isDraggingTour ? 'dragging' : ''}`}
            ref={tourTrackRef}
            onMouseEnter={() => { isHoveringTourRef.current = true; }}
            onMouseLeave={() => {
              isHoveringTourRef.current = false;
              handleTourPointerUpOrCancel();
            }}
            onPointerDown={handleTourPointerDown}
            onPointerMove={handleTourPointerMove}
            onPointerUp={handleTourPointerUpOrCancel}
            onPointerCancel={handleTourPointerUpOrCancel}
          >
            {[...TOUR_EXPERIENCES, ...TOUR_EXPERIENCES].map((exp, idx) => (
              <Link
                key={`${exp.key}-${idx}`}
                to={exp.to}
                className="wt-tour-card"
                draggable={false}
                onClick={handleTourCardClick}
              >
                <img
                  src={exp.image}
                  alt={t(exp.shortKey)}
                  className="wt-tour-card-img"
                  loading="lazy"
                  draggable={false}
                />
                <div className="wt-tour-card-scrim">
                  <span className="wt-tour-card-pill">
                    <Compass size={12} />
                    <span>{t(exp.badgeKey)}</span>
                  </span>

                  <div>
                    <h3 className="wt-tour-card-title" style={{ color: exp.accent }}>
                      {t(exp.titleKey)}
                    </h3>
                    <p className="wt-tour-card-desc">{t(exp.descKey)}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Articles Section */}
      <section className="section" style={{ backgroundColor: 'var(--bg-subtle)' }}>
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
        <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="container">
            <div className="section-header">
              <div>
                <h2 className="section-title">{t('home.approved_services_title')}</h2>
                <p className="section-subtitle">{t('home.approved_services_subtitle')}</p>
              </div>
              <Link to="/services" className="btn btn-outline" style={{ gap: '0.4rem' }}>
                <span>{t('home.view_all_services')}</span>
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="grid-services">
              {featuredServices.map((svc) => (
                <Link
                  key={svc.id}
                  to={`/services/${svc.id}`}
                  className="service-card"
                >
                  <div className="service-card-media">
                    <img
                      src={svc.primary_image}
                      alt={tr(svc.title)}
                      className="service-card-img"
                      loading="lazy"
                    />
                    <div className="service-card-badge">
                      <MapPin size={11} color="#38bdf8" />
                      <span>{svc.region_name || t('common.all_locations')}</span>
                    </div>
                  </div>

                  <div className="service-card-body">
                    <div className="service-card-provider">
                      {svc.provider_business_name}
                    </div>
                    <h4 className="service-card-title">
                      {tr(svc.title)}
                    </h4>
                    <div className="service-card-footer">
                      <span className="service-card-price">
                        {Number(svc.price).toLocaleString('vi-VN')} ₫
                      </span>
                      <span className="service-card-cta">
                        {t('common.view_now')} →
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
