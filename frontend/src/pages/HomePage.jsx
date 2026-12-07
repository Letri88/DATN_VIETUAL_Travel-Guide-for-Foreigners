import React, { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, MapPin, Compass, Play, Eye, Heart, Flame } from 'lucide-react';
import { Link } from 'react-router-dom';
import HeroBanner from '../components/HeroBanner';
import ArticleCard from '../components/ArticleCard';
import VideoPlayerModal, { resolveVideoSource } from '../components/VideoPlayerModal';
import { handbookAPI } from '../api/handbook';
import { videosAPI } from '../api/videos';
import { getPublicServices, getMediaUrl } from '../api/publicServices';
import { TOUR_EXPERIENCES } from '../constants/tourExperiences';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function HomePage() {
  const { t, i18n } = useTranslation();
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [featuredServices, setFeaturedServices] = useState([]);
  const [promoVideos, setPromoVideos] = useState([]);
  const [activeHomeVideo, setActiveHomeVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isDraggingTour, setIsDraggingTour] = useState(false);

  const tourTrackRef = useRef(null);
  const isHoveringTourRef = useRef(false);
  const isPointerDownTourRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const hasDraggedTourRef = useRef(false);

  const { tr } = useAutoTranslate(
    [
      ...featuredServices.map((svc) => svc.title),
      ...promoVideos.flatMap((v) => [v.title, v.caption]),
    ],
    [
      ...featuredServices.flatMap((svc) => [svc.region_name, svc.provider_business_name]),
      ...promoVideos.flatMap((v) => [v.location_name, v.author_name]),
    ]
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
        const [arts, servicesRes, vidsRes] = await Promise.all([
          handbookAPI.getArticles({ featured: true, lang: i18n.language }),
          getPublicServices({ page_size: 4 }).catch(() => ({ results: [] })),
          videosAPI.getPublicVideos({ cat: 'all' }).catch(() => ({ results: [] })),
        ]);
        if (isMounted) {
          setFeaturedArticles(arts);
          setFeaturedServices(servicesRes.results || []);
          setPromoVideos((vidsRes.results || []).slice(0, 6));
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

      {/* TripC-Inspired Food Heatmap Banner + Vietnam in Motion Video Reels */}
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="container">
          {/* Food Heatmap Spotlight */}
          <div style={{
            borderRadius: '22px',
            padding: '28px 32px',
            marginBottom: promoVideos.length > 0 ? '42px' : '0',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #7c2d12 100%)',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '20px',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.16)',
          }}>
            <div style={{ maxWidth: '600px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: 'rgba(251, 146, 60, 0.2)', color: '#fdba74', fontSize: '0.76rem', fontWeight: 800, marginBottom: '10px' }}>
                <Flame size={14} /> {t('food_map.badge', 'VIETUAL FOOD HEATMAP')}
              </div>
              <h2 style={{ margin: '0 0 8px', fontSize: 'clamp(1.35rem, 2.4vw, 1.85rem)', fontWeight: 800, color: '#ffffff' }}>
                {t('food_map.home_banner_title', 'Bản đồ Nhiệt Ẩm thực Bản địa & Chỉ đường Google Maps')}
              </h2>
              <p style={{ margin: 0, fontSize: '0.95rem', color: 'rgba(255,255,255,0.82)', lineHeight: 1.6 }}>
                {t('food_map.home_banner_desc', 'Khám phá các tọa độ ăn uống đông khách thật sự, quán cà phê ẩn mình và chợ đêm sôi động tại Việt Nam — bấm 1 chạm mở chỉ đường Google Maps.')}
              </p>
            </div>

            <Link
              to="/food-map?cat=all"
              style={{
                padding: '13px 24px',
                borderRadius: '999px',
                backgroundColor: '#f97316',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.92rem',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 8px 20px rgba(249, 115, 22, 0.35)',
              }}
            >
              <Flame size={17} />
              <span>{t('food_map.explore_btn', 'Mở Bản đồ Nhiệt')}</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          {/* Vietnam in Motion Video Reels Strip */}
          {promoVideos.length > 0 && (
            <div>
              <div className="section-header">
                <div>
                  <h2 className="section-title">{t('videos.home_title', 'Video Trải nghiệm Thực tế')}</h2>
                  <p className="section-subtitle">{t('videos.home_subtitle', 'Xem trước không gian, món ngon và hành trình qua góc nhìn chân thực từ địa phương')}</p>
                </div>
                <Link to="/videos?cat=all" className="btn btn-outline" style={{ gap: '0.4rem' }}>
                  <span>{t('videos.view_all', 'Xem tất cả Video')}</span>
                  <ArrowRight size={16} />
                </Link>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                gap: '16px',
              }}>
                {promoVideos.map((v) => {
                  const resolved = resolveVideoSource(v);
                  const cover = resolved.poster;
                  return (
                    <div
                      key={v.id}
                      onClick={() => setActiveHomeVideo(v)}
                      style={{
                        position: 'relative',
                        aspectRatio: '9 / 14',
                        borderRadius: '16px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        backgroundColor: '#0f172a',
                        boxShadow: '0 8px 22px rgba(15,23,42,0.12)',
                      }}
                    >
                      {cover ? (
                        <img src={cover} alt={v.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : resolved.kind === 'video' && resolved.src ? (
                        <video
                          src={`${resolved.src}#t=0.5`}
                          muted
                          playsInline
                          preload="metadata"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                        />
                      ) : null}
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(180deg, rgba(15,23,42,0.22) 0%, rgba(15,23,42,0.04) 45%, rgba(15,23,42,0.88) 100%)',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}>
                        <div style={{ alignSelf: 'flex-end', padding: '2px 7px', borderRadius: '999px', backgroundColor: 'rgba(15,23,42,0.68)', color: '#fff', fontSize: '0.68rem', fontWeight: 700 }}>
                          {v.duration_seconds || 30}s
                        </div>
                        <div style={{ alignSelf: 'center', width: 42, height: 42, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', border: '1.5px solid rgba(255,255,255,0.6)' }}>
                          <Play size={18} fill="#ffffff" />
                        </div>
                        <div>
                          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: '6px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {tr(v.title)}
                          </div>
                          <div style={{ display: 'flex', gap: '10px', fontSize: '0.72rem', color: 'rgba(255,255,255,0.85)', fontWeight: 700 }}>
                            <span><Eye size={12} /> {v.view_count || 0}</span>
                            <span><Heart size={12} /> {v.like_count || 0}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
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
      <VideoPlayerModal
        video={activeHomeVideo}
        videos={promoVideos}
        onClose={() => setActiveHomeVideo(null)}
        onSelectVideo={(next) => setActiveHomeVideo(next)}
        onVideoUpdated={(updated) => {
          setActiveHomeVideo(updated);
          setPromoVideos((prev) => prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
        }}
        tr={tr}
      />
    </div>
  );
}
