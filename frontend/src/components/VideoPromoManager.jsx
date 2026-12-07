import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Film, Plus, Edit3, Trash2, CheckCircle2, XCircle, Clock,
  Play, Eye, Heart, Star, X, RefreshCw, AlertTriangle
} from 'lucide-react';
import { videosAPI } from '../api/videos';
import { getProviderServices } from '../api/services';
import { getMediaUrl } from '../api/publicServices';
import VideoPlayerModal from './VideoPlayerModal';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';

const VIDEO_CATEGORIES = [
  { value: 'food', label: '🍜 Ẩm thực bản địa' },
  { value: 'tour', label: '🧭 Điểm đến & Tour' },
  { value: 'culture', label: '🏮 Văn hóa & Đời sống' },
  { value: 'stay', label: '🏠 Không gian Lưu trú' },
  { value: 'tips', label: '💡 Mẹo du lịch Việt Nam' },
];

export default function VideoPromoManager({ mode = 'provider' }) {
  const isAdmin = mode === 'admin';
  const dialog = useDialog();

  const [videos, setVideos] = useState([]);
  const [myServices, setMyServices] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending_review: 0, published: 0, rejected: 0 });
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('tour');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [locationName, setLocationName] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('30');
  const [serviceId, setServiceId] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [saving, setSaving] = useState(false);

  // Preview & Moderation
  const [previewVideo, setPreviewVideo] = useState(null);
  const [moderateTarget, setModerateTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchVideos = async () => {
    try {
      setLoading(true);
      const params = statusFilter !== 'all' ? { status: statusFilter } : {};
      const res = isAdmin
        ? await videosAPI.getAdminVideos(params)
        : await videosAPI.getProviderVideos(params);
      setVideos(res?.results || []);
      if (res?.counts) setCounts(res.counts);
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể tải danh sách video quảng bá.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
    if (!isAdmin) {
      getProviderServices()
        .then((res) => {
          const list = Array.isArray(res) ? res : (res?.results || []);
          setMyServices(list);
        })
        .catch(() => {});
    }
  }, [mode, statusFilter]);

  const openCreate = () => {
    setEditingVideo(null);
    setTitle('');
    setCategory('tour');
    setVideoUrl('');
    setVideoFile(null);
    setThumbnailUrl('');
    setThumbnailFile(null);
    setCaption('');
    setLocationName('');
    setGoogleMapsUrl('');
    setDurationSeconds('30');
    setServiceId('');
    setIsFeatured(false);
    setIsFormOpen(true);
  };

  const openEdit = (vid) => {
    setEditingVideo(vid);
    setTitle(vid.title || '');
    setCategory(vid.category || 'tour');
    setVideoUrl(vid.video_url || '');
    setVideoFile(null);
    setThumbnailUrl(vid.thumbnail_url || '');
    setThumbnailFile(null);
    setCaption(vid.caption || '');
    setLocationName(vid.location_name || '');
    setGoogleMapsUrl(vid.google_maps_url || '');
    setDurationSeconds(String(vid.duration_seconds || 30));
    setServiceId(vid.service ? String(vid.service) : '');
    setIsFeatured(Boolean(vid.is_featured));
    setIsFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editingVideo && !videoFile && !videoUrl.trim()) {
      notify.error('Vui lòng chọn tệp video (.mp4/.webm) hoặc dán đường dẫn Video URL / YouTube.');
      return;
    }

    try {
      setSaving(true);
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('video_url', videoUrl.trim());
      fd.append('thumbnail_url', thumbnailUrl.trim());
      fd.append('caption', caption.trim());
      fd.append('location_name', locationName.trim());
      fd.append('google_maps_url', googleMapsUrl.trim());
      fd.append('duration_seconds', String(parseInt(durationSeconds, 10) || 30));
      if (serviceId) fd.append('service', serviceId);
      if (isAdmin) fd.append('is_featured', isFeatured ? 'true' : 'false');
      if (videoFile) fd.append('video_file', videoFile);
      if (thumbnailFile) fd.append('thumbnail_file', thumbnailFile);

      if (editingVideo) {
        const res = isAdmin
          ? await videosAPI.updateAdminVideo(editingVideo.id, fd)
          : await videosAPI.updateProviderVideo(editingVideo.id, fd);
        notify.success(res?.message || 'Đã cập nhật video quảng bá.');
      } else {
        const res = isAdmin
          ? await videosAPI.createAdminVideo(fd)
          : await videosAPI.createProviderVideo(fd);
        notify.success(res?.message || 'Đã đăng video quảng bá.');
      }
      setIsFormOpen(false);
      fetchVideos();
    } catch (err) {
      const errData = err?.response?.data;
      const firstErr = typeof errData === 'object' ? Object.values(errData).flat()[0] : null;
      notify.error(errData?.message || firstErr || 'Không thể lưu video quảng bá.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (vid) => {
    const ok = await dialog.confirm({
      title: 'Xóa video quảng bá',
      message: `Xác nhận xóa video "${vid.title}"?`,
      confirmText: 'Xóa video',
      cancelText: 'Hủy',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (isAdmin) await videosAPI.deleteAdminVideo(vid.id);
      else await videosAPI.deleteProviderVideo(vid.id);
      notify.success('Đã xóa video quảng bá.');
      fetchVideos();
    } catch (_) {
      notify.error('Không thể xóa video.');
    }
  };

  const handleModerate = async (action) => {
    if (!moderateTarget) return;
    if (action === 'reject' && !rejectReason.trim()) {
      notify.error('Vui lòng nhập lý do từ chối video.');
      return;
    }
    try {
      const res = await videosAPI.moderateAdminVideo(moderateTarget.id, {
        action,
        rejection_reason: rejectReason.trim(),
      });
      notify.success(res?.message || 'Đã xử lý kiểm duyệt video.');
      setModerateTarget(null);
      setRejectReason('');
      fetchVideos();
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể xử lý kiểm duyệt.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{
        backgroundColor: '#ffffff', borderRadius: '14px', padding: '18px 22px',
        border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Film size={20} color="#0284c7" />
            {isAdmin ? 'Quản lý & Kiểm duyệt Video Quảng bá' : 'Video Quảng bá Dịch vụ & Điểm đến'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
            {isAdmin
              ? 'Đăng video ngắn (Reels/Shorts) xuất bản ngay và phê duyệt video từ Nhà cung cấp.'
              : 'Đăng video ngắn giới thiệu tour, căn hộ, quán ăn để tiếp cận trực quan du khách quốc tế.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button type="button" onClick={fetchVideos} style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <RefreshCw size={15} /> Làm mới
          </button>
          <button type="button" onClick={openCreate} style={{ padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={16} /> Đăng Video mới
          </button>
        </div>
      </div>

      {/* Status Filter */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {[
          { id: 'all', label: `Tất cả (${counts.all})` },
          { id: 'pending_review', label: `Chờ duyệt (${counts.pending_review})` },
          { id: 'published', label: `Đã xuất bản (${counts.published})` },
          { id: 'rejected', label: `Từ chối (${counts.rejected})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStatusFilter(item.id)}
            style={{
              padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem',
              border: statusFilter === item.id ? '1px solid #0284c7' : '1px solid #e2e8f0',
              backgroundColor: statusFilter === item.id ? '#e0f2fe' : '#ffffff',
              color: statusFilter === item.id ? '#0369a1' : '#475569',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Video Table */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Đang tải danh sách video...</div>
        ) : videos.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Chưa có video quảng bá nào.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '12px 16px' }}>Video</th>
                <th style={{ padding: '12px 16px' }}>Chuyên mục</th>
                {isAdmin && <th style={{ padding: '12px 16px' }}>Tác giả</th>}
                <th style={{ padding: '12px 16px' }}>Trạng thái</th>
                <th style={{ padding: '12px 16px' }}>Tương tác</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {videos.map((vid) => (
                <tr key={vid.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', maxWidth: '340px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        onClick={() => setPreviewVideo(vid)}
                        style={{
                          width: 52, height: 68, borderRadius: '8px', overflow: 'hidden',
                          backgroundColor: '#0f172a', flexShrink: 0, position: 'relative', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {vid.cover_url && (
                          <img src={getMediaUrl(vid.cover_url)} alt={vid.title} style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} />
                        )}
                        <Play size={18} fill="#ffffff" color="#ffffff" style={{ position: 'absolute' }} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vid.title}</span>
                          {vid.is_featured && <Star size={14} fill="#eab308" color="#eab308" />}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          {vid.location_name || 'Việt Nam'} • {vid.duration_seconds || 30}s
                        </div>
                        {vid.status === 'rejected' && vid.rejection_reason && (
                          <div style={{ color: '#dc2626', fontSize: '0.74rem', marginTop: '2px' }}>
                            <AlertTriangle size={12} /> {vid.rejection_reason}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 600 }}>{vid.category_display}</td>
                  {isAdmin && (
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '3px 8px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 700,
                        backgroundColor: vid.author_role === 'provider' ? '#e0f2fe' : '#f3e8ff',
                        color: vid.author_role === 'provider' ? '#0369a1' : '#7e22ce',
                      }}>
                        {vid.author_name}
                      </span>
                    </td>
                  )}
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      padding: '4px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
                      backgroundColor: vid.status === 'published' ? '#dcfce7' : (vid.status === 'rejected' ? '#fee2e2' : '#fef3c7'),
                      color: vid.status === 'published' ? '#15803d' : (vid.status === 'rejected' ? '#dc2626' : '#b45309'),
                    }}>
                      {vid.status_display}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>
                    <span style={{ marginRight: '10px' }}><Eye size={13} /> {vid.view_count || 0}</span>
                    <span><Heart size={13} /> {vid.like_count || 0}</span>
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <button type="button" onClick={() => setPreviewVideo(vid)} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #bae6fd', background: '#f0f9ff', color: '#0284c7', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}>
                        Xem thử
                      </button>
                      {isAdmin && vid.status === 'pending_review' && (
                        <button type="button" onClick={() => { setModerateTarget(vid); setRejectReason(''); }} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #bbf7d0', background: '#dcfce7', color: '#15803d', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}>
                          Duyệt
                        </button>
                      )}
                      <button type="button" onClick={() => openEdit(vid)} style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                        <Edit3 size={14} />
                      </button>
                      <button type="button" onClick={() => handleDelete(vid)} style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Create / Edit Video */}
      {isFormOpen && createPortal(
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '16px', width: '100%', maxWidth: '680px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                {editingVideo ? 'Chỉnh sửa Video Quảng bá' : 'Đăng Video Quảng bá Mới'}
              </h3>
              <button type="button" onClick={() => setIsFormOpen(false)} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Tiêu đề Video *</label>
                  <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Trải nghiệm ẩm thực đêm Sơn Trà" style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Chuyên mục *</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    {VIDEO_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Cách 1: Tải tệp Video (.mp4, .webm)</label>
                  <input type="file" accept="video/mp4,video/webm" onChange={(e) => setVideoFile(e.target.files?.[0] || null)} style={{ fontSize: '0.82rem', width: '100%' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Hoặc Cách 2: Dán link Video MP4 / YouTube / YouTube Shorts</label>
                  <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtube.com/shorts/... hoặc https://.../video.mp4" style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Ảnh bìa (Upload)</label>
                  <input type="file" accept="image/*" onChange={(e) => setThumbnailFile(e.target.files?.[0] || null)} style={{ fontSize: '0.8rem', width: '100%' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Hoặc Link Ảnh bìa URL</label>
                  <input type="url" value={thumbnailUrl} onChange={(e) => setThumbnailUrl(e.target.value)} placeholder="https://..." style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.6fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Địa điểm</label>
                  <input type="text" value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="Đà Nẵng, Hội An..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Link Google Maps (tùy chọn)</label>
                  <input type="url" value={googleMapsUrl} onChange={(e) => setGoogleMapsUrl(e.target.value)} placeholder="https://maps.google.com/..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Thời lượng (s)</label>
                  <input type="number" min="5" max="600" value={durationSeconds} onChange={(e) => setDurationSeconds(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              {!isAdmin && myServices.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Gắn Dịch vụ của bạn vào Video (tùy chọn)</label>
                  <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <option value="">-- Không gắn dịch vụ --</option>
                    {myServices.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Mô tả / Caption</label>
                <textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Giới thiệu điểm hấp dẫn trong video..." style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>

              {isAdmin && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                  Hiển thị nổi bật trên Trang chủ (Vietnam in Motion)
                </label>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setIsFormOpen(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600 }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>
                  {saving ? 'Đang tải lên...' : (isAdmin ? 'Xuất bản ngay' : 'Gửi duyệt Video')}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Moderate */}
      {moderateTarget && createPortal(
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '16px' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '16px', width: '100%', maxWidth: '500px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem', fontWeight: 800 }}>Kiểm duyệt Video: {moderateTarget.title}</h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: '#475569' }}>Tác giả: {moderateTarget.author_name}</p>
            <textarea rows={2} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Lý do từ chối (nếu bấm Từ chối)..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', marginBottom: '12px' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setModerateTarget(null)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Đóng</button>
              <button type="button" onClick={() => handleModerate('reject')} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontWeight: 700, cursor: 'pointer' }}>Từ chối</button>
              <button type="button" onClick={() => handleModerate('approve')} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Phê duyệt</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <VideoPlayerModal
        video={previewVideo}
        videos={videos}
        onClose={() => setPreviewVideo(null)}
        onSelectVideo={(next) => setPreviewVideo(next)}
      />
    </div>
  );
}
