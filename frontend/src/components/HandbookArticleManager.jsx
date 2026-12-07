import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen, Plus, Search, Edit3, Trash2, CheckCircle2, XCircle,
  Clock, Eye, Star, Image as ImageIcon, X, RefreshCw, AlertTriangle
} from 'lucide-react';
import { handbookAPI } from '../api/handbook';
import { getMediaUrl } from '../api/publicServices';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';
import FoodSpotManager from './FoodSpotManager';

const STATUS_BADGE = {
  pending_review: {
    label: 'Chờ Admin duyệt',
    bg: '#fef3c7',
    color: '#b45309',
    border: '#fde68a',
  },
  approved: {
    label: 'Đã duyệt & Xuất bản',
    bg: '#dcfce7',
    color: '#15803d',
    border: '#bbf7d0',
  },
  rejected: {
    label: 'Bị từ chối',
    bg: '#fee2e2',
    color: '#dc2626',
    border: '#fecaca',
  },
};

export default function HandbookArticleManager({ mode = 'provider' }) {
  const isAdmin = mode === 'admin';
  const dialog = useDialog();
  const [subTab, setSubTab] = useState('articles'); // 'articles' | 'food_spots'

  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending_review: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal Create / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState(null);
  const [formCategory, setFormCategory] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formFeatured, setFormFeatured] = useState(false);
  const [formPublished, setFormPublished] = useState(true);
  const [formThumbnailFile, setFormThumbnailFile] = useState(null);
  const [formThumbnailPreview, setFormThumbnailPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal Preview / Moderate (Admin)
  const [inspectArticle, setInspectArticle] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [moderating, setModerating] = useState(false);

  // Quick Add Category (Admin)
  const [showQuickAddCat, setShowQuickAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = {};
      if (statusFilter !== 'all') params.approval_status = statusFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const [catsOutcome, articlesOutcome] = await Promise.allSettled([
        handbookAPI.getCategories('vi'),
        isAdmin ? handbookAPI.getAdminArticles(params) : handbookAPI.getProviderArticles(params),
      ]);

      if (catsOutcome.status === 'fulfilled') {
        const catsRes = catsOutcome.value;
        const catList = Array.isArray(catsRes) ? catsRes : (catsRes?.results || []);
        setCategories(catList);
        if (!formCategory && catList.length > 0) {
          setFormCategory(String(catList[0].id));
        }
      }

      if (articlesOutcome.status === 'fulfilled') {
        const articlesRes = articlesOutcome.value;
        setArticles(articlesRes?.results || []);
        if (articlesRes?.counts) setCounts(articlesRes.counts);
      } else {
        const err = articlesOutcome.reason;
        notify.error(err?.response?.data?.message || 'Không thể tải danh sách bài viết Cẩm nang.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [mode, statusFilter, categoryFilter]);

  const openCreateModal = async () => {
    setEditingArticle(null);
    let currentCats = categories;
    if (currentCats.length === 0) {
      try {
        const catsRes = await handbookAPI.getCategories('vi');
        currentCats = Array.isArray(catsRes) ? catsRes : (catsRes?.results || []);
        setCategories(currentCats);
      } catch (_) {}
    }
    setFormCategory(currentCats[0]?.id ? String(currentCats[0].id) : '');
    setFormTitle('');
    setFormSummary('');
    setFormContent('');
    setFormFeatured(false);
    setFormPublished(true);
    setFormThumbnailFile(null);
    setFormThumbnailPreview('');
    setShowQuickAddCat(false);
    setNewCatName('');
    setIsFormOpen(true);
  };

  const handleQuickCreateCategory = async () => {
    if (newCatName.trim().length < 2) {
      notify.error('Tên danh mục phải có ít nhất 2 ký tự.');
      return;
    }
    try {
      setCreatingCat(true);
      const res = await handbookAPI.createAdminCategory({ name: newCatName.trim() });
      const created = res?.data;
      if (created?.id) {
        const nextCats = [...categories, created];
        setCategories(nextCats);
        setFormCategory(String(created.id));
      }
      setNewCatName('');
      setShowQuickAddCat(false);
      notify.success(res?.message || 'Đã thêm danh mục Cẩm nang mới.');
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể tạo danh mục mới.');
    } finally {
      setCreatingCat(false);
    }
  };

  const openEditModal = (art) => {
    setEditingArticle(art);
    setFormCategory(art.category ? String(art.category) : (categories[0]?.id ? String(categories[0].id) : ''));
    setFormTitle(art.title || '');
    setFormSummary(art.summary || '');
    setFormContent(art.content || '');
    setFormFeatured(Boolean(art.is_featured));
    setFormPublished(art.is_published !== false);
    setFormThumbnailFile(null);
    setFormThumbnailPreview(art.thumbnail ? getMediaUrl(art.thumbnail) : '');
    setIsFormOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormThumbnailFile(file);
    setFormThumbnailPreview(URL.createObjectURL(file));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!formCategory) {
      notify.error('Vui lòng chọn danh mục Cẩm nang.');
      return;
    }
    if (formTitle.trim().length < 5) {
      notify.error('Tiêu đề bài viết phải có ít nhất 5 ký tự.');
      return;
    }
    if (formContent.trim().length < 30) {
      notify.error('Nội dung bài viết phải có ít nhất 30 ký tự.');
      return;
    }

    try {
      setSubmitting(true);
      const fd = new FormData();
      fd.append('category', formCategory);
      fd.append('title', formTitle.trim());
      fd.append('summary', formSummary.trim());
      fd.append('content', formContent.trim());
      if (isAdmin) {
        fd.append('is_featured', formFeatured ? 'true' : 'false');
        fd.append('is_published', formPublished ? 'true' : 'false');
      }
      if (formThumbnailFile) {
        fd.append('thumbnail', formThumbnailFile);
      }

      if (editingArticle) {
        const res = isAdmin
          ? await handbookAPI.updateAdminArticle(editingArticle.id, fd)
          : await handbookAPI.updateProviderArticle(editingArticle.id, fd);
        notify.success(res?.message || 'Đã cập nhật bài viết Cẩm nang.');
      } else {
        const res = isAdmin
          ? await handbookAPI.createAdminArticle(fd)
          : await handbookAPI.createProviderArticle(fd);
        notify.success(res?.message || 'Đã đăng bài viết Cẩm nang.');
      }
      setIsFormOpen(false);
      fetchData();
    } catch (err) {
      const errData = err?.response?.data;
      const firstErr = typeof errData === 'object' ? Object.values(errData).flat()[0] : null;
      notify.error(errData?.message || firstErr || 'Không thể lưu bài viết. Vui lòng kiểm tra lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (art) => {
    const confirmed = await dialog.confirm({
      title: 'Xác nhận xóa bài viết',
      message: `Bạn có chắc muốn xóa bài viết "${art.title}"? Hành động này không thể hoàn tác.`,
      confirmText: 'Xóa bài viết',
      cancelText: 'Hủy',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = isAdmin
        ? await handbookAPI.deleteAdminArticle(art.id)
        : await handbookAPI.deleteProviderArticle(art.id);
      notify.success(res?.message || 'Đã xóa bài viết.');
      fetchData();
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể xóa bài viết.');
    }
  };

  const handleModerate = async (action) => {
    if (!inspectArticle) return;
    if (action === 'reject' && !rejectReason.trim()) {
      notify.error('Vui lòng nhập lý do từ chối bài viết.');
      return;
    }

    try {
      setModerating(true);
      const res = await handbookAPI.moderateAdminArticle(inspectArticle.id, {
        action,
        rejection_reason: rejectReason.trim(),
      });
      notify.success(res?.message || 'Đã xử lý kiểm duyệt bài viết.');
      setInspectArticle(null);
      setRejectReason('');
      fetchData();
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể xử lý kiểm duyệt.');
    } finally {
      setModerating(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Sub-tab Switcher: Bài viết Cẩm nang vs Bản đồ Nhiệt Ăn uống */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setSubTab('articles')}
          style={{
            padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontWeight: 800, fontSize: '0.86rem',
            border: subTab === 'articles' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
            backgroundColor: subTab === 'articles' ? '#0284c7' : '#ffffff',
            color: subTab === 'articles' ? '#ffffff' : '#334155',
          }}
        >
          📖 Bài viết Cẩm nang
        </button>
        <button
          type="button"
          onClick={() => setSubTab('food_spots')}
          style={{
            padding: '9px 18px', borderRadius: '10px', cursor: 'pointer', fontWeight: 800, fontSize: '0.86rem',
            border: subTab === 'food_spots' ? '1.5px solid #ea580c' : '1px solid #cbd5e1',
            backgroundColor: subTab === 'food_spots' ? '#ea580c' : '#ffffff',
            color: subTab === 'food_spots' ? '#ffffff' : '#334155',
          }}
        >
          🔥 Địa điểm Bản đồ Nhiệt Ăn uống
        </button>
      </div>

      {subTab === 'food_spots' ? (
        <FoodSpotManager mode={mode} />
      ) : (
      <>
      {/* Header */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        padding: '18px 22px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={20} color="#0284c7" />
            {isAdmin ? 'Quản lý & Kiểm duyệt Cẩm nang' : 'Bài viết Cẩm nang của bạn'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
            {isAdmin
              ? 'Đăng bài viết chính thức (xuất bản ngay) và kiểm duyệt bài chia sẻ từ Nhà cung cấp.'
              : 'Chia sẻ kinh nghiệm du lịch, ẩm thực, lưu trú để thu hút du khách. Bài viết sẽ được Admin duyệt trước khi hiển thị công khai.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={fetchData}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontWeight: 600,
              fontSize: '0.84rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RefreshCw size={15} /> Làm mới
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)',
            }}
          >
            <Plus size={16} /> Đăng bài mới
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        padding: '14px 18px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
      }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'Tất cả', count: counts.all, color: '#0284c7', bg: '#e0f2fe' },
            { id: 'pending_review', label: 'Chờ duyệt', count: counts.pending_review, color: '#b45309', bg: '#fef3c7' },
            { id: 'approved', label: 'Đã duyệt', count: counts.approved, color: '#15803d', bg: '#dcfce7' },
            { id: 'rejected', label: 'Từ chối', count: counts.rejected, color: '#dc2626', bg: '#fee2e2' },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: active ? `1px solid ${tab.color}` : '1px solid #e2e8f0',
                  backgroundColor: active ? tab.bg : '#f8fafc',
                  color: active ? tab.color : '#475569',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>{tab.label}</span>
                <span style={{
                  padding: '1px 7px',
                  borderRadius: '999px',
                  backgroundColor: '#ffffff',
                  fontSize: '0.74rem',
                }}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.84rem',
              color: '#1e293b',
              backgroundColor: '#ffffff',
            }}
          >
            <option value="all">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchData();
            }}
            style={{ display: 'flex', alignItems: 'center', position: 'relative' }}
          >
            <Search size={15} color="#64748b" style={{ position: 'absolute', left: '10px' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tiêu đề bài viết..."
              style={{
                padding: '8px 12px 8px 32px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.84rem',
                minWidth: '210px',
              }}
            />
          </form>
        </div>
      </div>

      {/* Table */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        overflowX: 'auto',
      }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            Đang tải danh sách bài viết Cẩm nang...
          </div>
        ) : articles.length === 0 ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            Chưa có bài viết nào phù hợp bộ lọc.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '12px 16px' }}>Bài viết</th>
                <th style={{ padding: '12px 16px' }}>Danh mục</th>
                {isAdmin && <th style={{ padding: '12px 16px' }}>Tác giả</th>}
                <th style={{ padding: '12px 16px' }}>Trạng thái</th>
                <th style={{ padding: '12px 16px' }}>Lượt xem</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((art) => {
                const st = STATUS_BADGE[art.approval_status] || STATUS_BADGE.approved;
                return (
                  <tr key={art.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 16px', maxWidth: '340px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: 56, height: 42, borderRadius: '8px', overflow: 'hidden',
                          backgroundColor: '#f1f5f9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {art.thumbnail ? (
                            <img src={getMediaUrl(art.thumbnail)} alt={art.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <ImageIcon size={18} color="#94a3b8" />
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{art.title}</span>
                            {art.is_featured && (
                              <span title="Bài viết nổi bật" style={{ color: '#eab308', display: 'inline-flex', flexShrink: 0 }}>
                                <Star size={14} fill="#eab308" />
                              </span>
                            )}
                          </div>
                          <div style={{ color: '#64748b', fontSize: '0.76rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {art.summary || 'Chưa có tóm tắt'}
                          </div>
                          {art.approval_status === 'rejected' && art.rejection_reason && (
                            <div style={{ color: '#dc2626', fontSize: '0.74rem', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <AlertTriangle size={12} /> Lý do: {art.rejection_reason}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#334155', fontWeight: 600 }}>
                      {art.category_name || '-'}
                    </td>
                    {isAdmin && (
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          backgroundColor: art.author_role === 'provider' ? '#e0f2fe' : '#f3e8ff',
                          color: art.author_role === 'provider' ? '#0369a1' : '#7e22ce',
                        }}>
                          {art.author_name || 'Ban biên tập Vietual'}
                        </span>
                      </td>
                    )}
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: st.bg,
                        color: st.color,
                        border: `1px solid ${st.border}`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                      }}>
                        {art.approval_status === 'pending_review' && <Clock size={12} />}
                        {art.approval_status === 'approved' && <CheckCircle2 size={12} />}
                        {art.approval_status === 'rejected' && <XCircle size={12} />}
                        {st.label}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>
                      {art.views_count || 0}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectArticle(art);
                              setRejectReason('');
                            }}
                            title="Xem chi tiết & Kiểm duyệt"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #bae6fd',
                              backgroundColor: '#f0f9ff',
                              color: '#0284c7',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Eye size={13} /> {art.approval_status === 'pending_review' ? 'Kiểm duyệt' : 'Xem'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(art)}
                          title="Chỉnh sửa"
                          style={{
                            padding: '6px 9px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#334155',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(art)}
                          title="Xóa bài viết"
                          style={{
                            padding: '6px 9px',
                            borderRadius: '6px',
                            border: '1px solid #fecaca',
                            backgroundColor: '#fef2f2',
                            color: '#dc2626',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL SOẠN / SỬA BÀI VIẾT */}
      {isFormOpen && createPortal(
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: '16px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '720px',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          }}>
            <div style={{
              padding: '16px 22px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                {editingArticle ? 'Chỉnh sửa bài viết Cẩm nang' : 'Đăng bài viết Cẩm nang mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                      Danh mục Cẩm nang *
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowQuickAddCat((v) => !v)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#0284c7',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {showQuickAddCat ? 'Đóng' : '+ Thêm danh mục'}
                      </button>
                    )}
                  </div>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
                  >
                    {categories.length === 0 && (
                      <option value="">-- Đang tải danh mục --</option>
                    )}
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  {isAdmin && showQuickAddCat && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Tên danh mục mới..."
                        style={{ flex: 1, padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                      <button
                        type="button"
                        disabled={creatingCat}
                        onClick={handleQuickCreateCategory}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#0284c7',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                        }}
                      >
                        {creatingCat ? '...' : 'Tạo'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Ảnh đại diện (Thumbnail)
                  </label>
                  <input type="file" accept="image/*" onChange={handleFileChange} style={{ fontSize: '0.82rem', width: '100%' }} />
                </div>
              </div>

              {formThumbnailPreview && (
                <div style={{ width: '100%', maxHeight: '170px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                  <img src={formThumbnailPreview} alt="Preview" style={{ width: '100%', height: '170px', objectFit: 'cover' }} />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Tiêu đề bài viết *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="VD: Kinh nghiệm thuê căn hộ dài hạn tại Đà Nẵng cho người nước ngoài"
                  required
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Tóm tắt ngắn
                </label>
                <textarea
                  rows={2}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Mô tả ngắn gọn nội dung chính của bài viết..."
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Nội dung chi tiết *
                </label>
                <textarea
                  rows={8}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Nhập nội dung hướng dẫn chi tiết (hỗ trợ xuống dòng hoặc HTML/Markdown cơ bản)..."
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', lineHeight: 1.55, boxSizing: 'border-box' }}
                />
              </div>

              {isAdmin && (
                <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input type="checkbox" checked={formPublished} onChange={(e) => setFormPublished(e.target.checked)} />
                    Xuất bản công khai ngay
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input type="checkbox" checked={formFeatured} onChange={(e) => setFormFeatured(e.target.checked)} />
                    Đánh dấu Bài viết nổi bật (Trang chủ)
                  </label>
                </div>
              )}

              {!isAdmin && (
                <div style={{ fontSize: '0.78rem', color: '#0369a1', backgroundColor: '#f0f9ff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #bae6fd' }}>
                  Bài viết của Nhà cung cấp sẽ được Quản trị viên kiểm duyệt trước khi hiển thị công khai trên trang Cẩm nang.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', cursor: 'pointer', fontWeight: 600 }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 700,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {submitting ? 'Đang lưu...' : (editingArticle ? 'Lưu cập nhật' : (isAdmin ? 'Đăng bài ngay' : 'Gửi duyệt bài viết'))}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL XEM & KIỂM DUYỆT (ADMIN) */}
      {inspectArticle && createPortal(
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 10000, padding: '16px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '720px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          }}>
            <div style={{
              padding: '16px 22px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                  {inspectArticle.title}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                  Danh mục: {inspectArticle.category_name} • Tác giả: {inspectArticle.author_name || 'Ban biên tập Vietual'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectArticle(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {inspectArticle.thumbnail && (
                <img
                  src={getMediaUrl(inspectArticle.thumbnail)}
                  alt={inspectArticle.title}
                  style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', borderRadius: '10px' }}
                />
              )}
              {inspectArticle.summary && (
                <div style={{ padding: '12px', backgroundColor: '#f8fafc', borderRadius: '8px', fontStyle: 'italic', color: '#334155', fontSize: '0.88rem' }}>
                  {inspectArticle.summary}
                </div>
              )}
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, color: '#1e293b', fontSize: '0.9rem' }}>
                {inspectArticle.content}
              </div>

              {isAdmin && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                    Lý do từ chối (bắt buộc nếu bấm Từ chối):
                  </label>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập góp ý hoặc lý do từ chối để Nhà cung cấp chỉnh sửa..."
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', boxSizing: 'border-box' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                    <button
                      type="button"
                      disabled={moderating}
                      onClick={() => handleModerate('reject')}
                      style={{
                        padding: '9px 16px', borderRadius: '8px', border: '1px solid #fecaca',
                        backgroundColor: '#fef2f2', color: '#dc2626', fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      Từ chối bài viết
                    </button>
                    <button
                      type="button"
                      disabled={moderating}
                      onClick={() => handleModerate('approve')}
                      style={{
                        padding: '9px 18px', borderRadius: '8px', border: 'none',
                        backgroundColor: '#16a34a', color: '#ffffff', fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      Phê duyệt & Xuất bản
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
      </>
      )}
    </div>
  );
}
