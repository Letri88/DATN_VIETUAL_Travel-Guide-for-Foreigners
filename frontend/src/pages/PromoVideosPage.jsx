import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Play, Heart, Eye, Search, MapPin, Film } from 'lucide-react';
import { videosAPI } from '../api/videos';
import { getMediaUrl } from '../api/publicServices';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import VideoPlayerModal, { resolveVideoSource } from '../components/VideoPlayerModal';
import notify from '../utils/notify';

const VIDEO_CATS = [
  { id: 'all', icon: '🎬', key: 'videos.cat_all', fallback: 'Tất cả Video' },
  { id: 'food', icon: '🍜', key: 'videos.cat_food', fallback: 'Ẩm thực bản địa' },
  { id: 'tour', icon: '🧭', key: 'videos.cat_tour', fallback: 'Điểm đến & Tour' },
  { id: 'culture', icon: '🏮', key: 'videos.cat_culture', fallback: 'Văn hóa & Đời sống' },
  { id: 'stay', icon: '🏠', key: 'videos.cat_stay', fallback: 'Không gian Lưu trú' },
  { id: 'tips', icon: '💡', key: 'videos.cat_tips', fallback: 'Mẹo du lịch' },
];

export default function PromoVideosPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCat = searchParams.get('cat') || 'all';
  const watchId = searchParams.get('watch');

  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [activeVideo, setActiveVideo] = useState(null);

  const fetchVideos = async () => {
    try {
      setLoading(true);
      const res = await videosAPI.getPublicVideos({
        cat: activeCat,
        search: searchInput.trim() || undefined,
      });
      const list = res?.results || [];
      setVideos(list);
      if (watchId && !activeVideo) {
        const found = list.find((v) => String(v.id) === String(watchId));
        if (found) setActiveVideo(found);
      }
    } catch (_) {
      notify.error(t('videos.load_error', 'Không thể tải danh sách video khám phá.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
  }, [activeCat]);

  const translatableTexts = useMemo(() => {
    const arr = [];
    videos.forEach((v) => {
      if (v.title) arr.push(v.title);
      if (v.caption) arr.push(v.caption);
    });
    return arr;
  }, [videos]);

  const preserveTerms = useMemo(
    () => videos.flatMap((v) => [v.location_name, v.author_name]).filter(Boolean),
    [videos]
  );

  const { tr } = useAutoTranslate(translatableTexts, preserveTerms);

  const handleVideoUpdated = (updated) => {
    setActiveVideo(updated);
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
  };

  return (
    <div style={{ minHeight: 'calc(100vh - 76px)', backgroundColor: 'var(--bg-body, #f8fafc)', paddingBottom: '48px' }}>
      <div style={{
        backgroundColor: 'var(--bg-surface, #ffffff)',
        borderBottom: '1px solid var(--border-color, #e2e8f0)',
        padding: '22px 0 18px',
      }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 11px', borderRadius: '999px', backgroundColor: '#e0f2fe', color: '#0284c7', fontSize: '0.76rem', fontWeight: 800, marginBottom: '6px' }}>
                <Film size={14} /> {t('videos.badge', 'VIETNAM IN MOTION • REELS')}
              </div>
              <h1 style={{ margin: 0, fontSize: 'clamp(1.4rem, 2.6vw, 1.95rem)', fontWeight: 800, color: 'var(--text-primary, #0f172a)' }}>
                {t('videos.title', 'Video Trải nghiệm Thực tế tại Việt Nam')}
              </h1>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchVideos();
              }}
              style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
            >
              <Search size={15} color="#64748b" style={{ position: 'absolute', left: '12px' }} />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('videos.search_placeholder', 'Tìm địa điểm, món ăn, trải nghiệm...')}
                style={{
                  padding: '9px 14px 9px 35px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.86rem',
                  minWidth: '240px',
                  backgroundColor: '#ffffff',
                }}
              />
            </form>
          </div>

          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {VIDEO_CATS.map((cat) => {
              const active = activeCat === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSearchParams({ cat: cat.id })}
                  style={{
                    padding: '8px 15px',
                    borderRadius: '999px',
                    border: active ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                    backgroundColor: active ? '#0284c7' : '#ffffff',
                    color: active ? '#ffffff' : '#334155',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span>{cat.icon}</span>
                  <span>{t(cat.key, cat.fallback)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="container" style={{ marginTop: '26px' }}>
        {loading ? (
          <div style={{ padding: '50px', textAlign: 'center', color: '#64748b' }}>
            {t('common.loading', 'Đang tải...')}
          </div>
        ) : videos.length === 0 ? (
          <div style={{ padding: '50px', textAlign: 'center', backgroundColor: '#fff', borderRadius: '16px', color: '#64748b' }}>
            {t('videos.empty', 'Chưa có video quảng bá nào trong chuyên mục này.')}
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))',
            gap: '20px',
          }}>
            {videos.map((v) => {
              const resolved = resolveVideoSource(v);
              const cover = resolved.poster;
              return (
                <div
                  key={v.id}
                  onClick={() => setActiveVideo(v)}
                  style={{
                    position: 'relative',
                    aspectRatio: '9 / 14',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    backgroundColor: '#0f172a',
                    boxShadow: '0 10px 26px rgba(15, 23, 42, 0.14)',
                  }}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={v.title}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.35s ease' }}
                    />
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
                    background: 'linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.05) 42%, rgba(15,23,42,0.88) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '14px',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{
                        padding: '3px 9px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(15, 23, 42, 0.68)',
                        color: '#ffffff',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                      }}>
                        {v.author_name || 'Vietual'}
                      </span>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(15, 23, 42, 0.68)',
                        color: '#ffffff',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                      }}>
                        {v.duration_seconds || 30}s
                      </span>
                    </div>

                    {/* Play circle */}
                    <div style={{ alignSelf: 'center', width: 50, height: 50, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.25)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', border: '1.5px solid rgba(255,255,255,0.6)' }}>
                      <Play size={22} fill="#ffffff" />
                    </div>

                    <div>
                      {v.location_name && (
                        <div style={{ fontSize: '0.74rem', color: '#38bdf8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                          <MapPin size={12} /> {v.location_name}
                        </div>
                      )}
                      <h3 style={{
                        margin: '0 0 8px',
                        fontSize: '0.96rem',
                        fontWeight: 800,
                        color: '#ffffff',
                        lineHeight: 1.32,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}>
                        {tr(v.title)}
                      </h3>
                      <div style={{ display: 'flex', gap: '12px', fontSize: '0.76rem', color: 'rgba(255,255,255,0.88)', fontWeight: 700 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Eye size={13} /> {v.view_count || 0}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Heart size={13} fill={v.is_liked ? '#fb7185' : 'none'} color={v.is_liked ? '#fb7185' : '#ffffff'} />
                          {v.like_count || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <VideoPlayerModal
        video={activeVideo}
        videos={videos}
        onClose={() => setActiveVideo(null)}
        onSelectVideo={(next) => setActiveVideo(next)}
        onVideoUpdated={handleVideoUpdated}
        tr={tr}
      />
    </div>
  );
}
