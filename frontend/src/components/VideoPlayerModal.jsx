import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  X, Heart, Eye, Share2, MapPin, Navigation, ChevronLeft, ChevronRight, Sparkles, ExternalLink, AlertCircle
} from 'lucide-react';
import { videosAPI } from '../api/videos';
import { getMediaUrl } from '../api/publicServices';
import notify from '../utils/notify';

export function extractYouTubeId(rawUrl = '') {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id || null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2] || null;
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2] || null;
      const vParam = u.searchParams.get('v');
      if (vParam) return vParam;
    }
  } catch (_) {
    const m = rawUrl.match(/(?:youtube\.com\/(?:shorts\/|embed\/|watch\?.*v=)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
    if (m) return m[1];
  }
  return null;
}

export function resolveVideoSource(video) {
  if (!video) return { kind: 'none', src: '', poster: '' };
  const rawPlayback = (video.playback_url || video.video_url || '').trim();
  const ytId = extractYouTubeId(rawPlayback);

  if (ytId) {
    return {
      kind: 'iframe',
      src: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1`,
      poster: video.cover_url ? getMediaUrl(video.cover_url) : `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  const tiktokMatch = rawPlayback.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/);
  if (tiktokMatch) {
    return {
      kind: 'iframe',
      src: `https://www.tiktok.com/embed/v2/${tiktokMatch[1]}`,
      poster: video.cover_url ? getMediaUrl(video.cover_url) : '',
    };
  }

  const vimeoMatch = rawPlayback.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`,
      poster: video.cover_url ? getMediaUrl(video.cover_url) : '',
    };
  }

  // Normalize local stream/media URLs to match frontend API_BASE_URL
  let normalizedUrl = rawPlayback;
  const localPathMatch = rawPlayback.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/(?:api|media)\/.*)$/);
  if (localPathMatch) {
    normalizedUrl = getMediaUrl(localPathMatch[1]);
  } else if (rawPlayback) {
    normalizedUrl = getMediaUrl(rawPlayback);
  }

  return {
    kind: 'video',
    src: normalizedUrl,
    poster: video.cover_url ? getMediaUrl(video.cover_url) : '',
  };
}

export default function VideoPlayerModal({
  video,
  videos = [],
  onClose,
  onSelectVideo,
  onVideoUpdated,
  tr = (s) => s,
}) {
  const { t } = useTranslation();
  const videoElRef = useRef(null);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    setPlaybackError(false);
    if (!video?.id) return;
    if (video.status === 'published' || !video.status) {
      videosAPI.trackVideoView(video.id)
        .then((res) => {
          if (onVideoUpdated && res?.view_count !== undefined) {
            onVideoUpdated({ ...video, view_count: res.view_count });
          }
        })
        .catch(() => {});
    }
  }, [video?.id]);

  const resolved = resolveVideoSource(video);

  useEffect(() => {
    if (resolved.kind === 'video' && videoElRef.current && resolved.src) {
      const el = videoElRef.current;
      el.load();
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If browser blocks unmuted autoplay, retry muted so video plays immediately
          el.muted = true;
          el.play().catch(() => {});
        });
      }
    }
  }, [resolved.kind, resolved.src]);

  if (!video) return null;

  const currentIdx = videos.findIndex((v) => v.id === video.id);
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < videos.length - 1;

  const handleToggleLike = async () => {
    try {
      const res = await videosAPI.toggleVideoLike(video.id);
      if (onVideoUpdated) {
        onVideoUpdated({
          ...video,
          is_liked: res.is_liked,
          like_count: res.like_count,
        });
      }
    } catch (err) {
      if (err?.response?.status === 401) {
        notify.error(t('videos.login_to_like', 'Vui lòng đăng nhập để thả tim video yêu thích!'));
      } else {
        notify.error('Không thể thực hiện thao tác thích video.');
      }
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/videos?watch=${video.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      notify.success(t('videos.copied_link', 'Đã sao chép liên kết video!'));
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.88)',
        zIndex: 10500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      {hasPrev && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectVideo(videos[currentIdx - 1]);
          }}
          style={{
            position: 'fixed', left: 20, top: '50%', transform: 'translateY(-50%)',
            width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.25)',
            backgroundColor: 'rgba(15,23,42,0.75)', color: '#fff', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10510,
          }}
        >
          <ChevronLeft size={22} />
        </button>
      )}

      {hasNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectVideo(videos[currentIdx + 1]);
          }}
          style={{
            position: 'fixed', right: 20, top: '50%', transform: 'translateY(-50%)',
            width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.25)',
            backgroundColor: 'rgba(15,23,42,0.75)', color: '#fff', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10510,
          }}
        >
          <ChevronRight size={22} />
        </button>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '90vh',
          backgroundColor: '#0f172a',
          borderRadius: '20px',
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          boxShadow: '0 25px 60px rgba(0,0,0,0.55)',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        {/* Player Area */}
        <div style={{ backgroundColor: '#000', minHeight: '460px', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          {resolved.kind === 'iframe' ? (
            <iframe
              key={resolved.src}
              title={video.title}
              src={resolved.src}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              style={{ width: '100%', height: '100%', minHeight: '460px', border: 'none' }}
            />
          ) : playbackError ? (
            <div style={{ padding: '28px', textAlign: 'center', color: '#e2e8f0' }}>
              <AlertCircle size={36} color="#fb923c" style={{ marginBottom: '10px' }} />
              <div style={{ fontWeight: 700, marginBottom: '8px' }}>Không thể phát trực tiếp nguồn video này</div>
              {(video.video_url || resolved.src) && (
                <a
                  href={video.video_url || resolved.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', backgroundColor: '#0284c7', color: '#fff', textDecoration: 'none', fontWeight: 700, fontSize: '0.84rem' }}
                >
                  <ExternalLink size={14} /> Mở video trong tab mới
                </a>
              )}
            </div>
          ) : (
            <video
              ref={videoElRef}
              key={resolved.src}
              src={resolved.src}
              poster={resolved.poster || undefined}
              controls
              playsInline
              preload="auto"
              onError={() => setPlaybackError(true)}
              style={{ width: '100%', maxHeight: '86vh', objectFit: 'contain', backgroundColor: '#000' }}
            />
          )}
        </div>

        {/* Info Sidebar */}
        <div style={{
          backgroundColor: '#ffffff',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '16px',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
              <span style={{
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}>
                {video.author_name || 'Ban biên tập Vietual'}
              </span>
              <button
                type="button"
                onClick={onClose}
                style={{ border: 'none', background: '#f1f5f9', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} />
              </button>
            </div>

            <h2 style={{ margin: '0 0 10px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
              {tr(video.title)}
            </h2>

            {video.location_name && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', fontWeight: 700, color: '#ea580c', marginBottom: '12px' }}>
                <MapPin size={14} /> {video.location_name}
              </div>
            )}

            {video.caption && (
              <p style={{ margin: '0 0 16px', fontSize: '0.9rem', lineHeight: 1.65, color: '#334155', whiteSpace: 'pre-wrap' }}>
                {tr(video.caption)}
              </p>
            )}

            {video.service && (
              <Link
                to={`/services/${video.service}`}
                onClick={onClose}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  textDecoration: 'none',
                  color: '#0369a1',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  marginBottom: '10px',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={16} /> {video.service_title || t('videos.view_linked_service', 'Xem dịch vụ liên kết')}
                </span>
                <span>→</span>
              </Link>
            )}

            {video.google_maps_url && (
              <a
                href={video.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                }}
              >
                <Navigation size={14} /> {t('food_map.directions', 'Chỉ đường Google Maps')}
              </a>
            )}
          </div>

          <div style={{
            borderTop: '1px solid #e2e8f0',
            paddingTop: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={handleToggleLike}
                style={{
                  padding: '8px 14px',
                  borderRadius: '999px',
                  border: video.is_liked ? '1px solid #fecdd3' : '1px solid #cbd5e1',
                  backgroundColor: video.is_liked ? '#fff1f2' : '#ffffff',
                  color: video.is_liked ? '#e11d48' : '#334155',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Heart size={16} fill={video.is_liked ? '#e11d48' : 'none'} />
                {video.like_count || 0}
              </button>

              <span style={{
                padding: '8px 12px',
                borderRadius: '999px',
                backgroundColor: '#f8fafc',
                color: '#475569',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}>
                <Eye size={15} /> {video.view_count || 0}
              </span>
            </div>

            <button
              type="button"
              onClick={handleShare}
              style={{
                padding: '8px 14px',
                borderRadius: '999px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Share2 size={15} /> {t('videos.share', 'Chia sẻ')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
