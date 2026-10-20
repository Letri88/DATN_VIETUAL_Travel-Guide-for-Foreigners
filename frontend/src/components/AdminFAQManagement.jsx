import React, { useState, useEffect } from 'react';
import { 
  Database, Plus, Search, Filter, RefreshCw, Edit3, Trash2, 
  X, Check, AlertCircle, FileText, Globe, Layers, CheckCircle2,
  HelpCircle, ChevronRight, ChevronLeft, Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  getAdminFaqs, 
  createAdminFaq, 
  updateAdminFaq, 
  deleteAdminFaq, 
  syncChromaFaqs,
  syncSingleFaq
} from '../api/adminFaqs';

const TOPIC_CONFIG = {
  visa: {
    label: 'Thị thực & Visa',
    bg: '#eff6ff',
    color: '#2563eb',
    border: '#bfdbfe'
  },
  tam_tru: {
    label: 'Đăng ký Tạm trú',
    bg: '#f5f3ff',
    color: '#7c3aed',
    border: '#ddd6fe'
  }
};

const LANGUAGE_LABELS = {
  vi: { name: 'Tiếng Việt', flag: '🇻🇳' },
  en: { name: 'English', flag: '🇬🇧' },
  ko: { name: '한국어', flag: '🇰🇷' },
  ja: { name: '日本語', flag: '🇯🇵' },
  zh: { name: '中文', flag: '🇨🇳' },
  ru: { name: 'Русский', flag: '🇷🇺' }
};

export default function AdminFAQManagement() {
  const [faqs, setFaqs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);

  // Syncing state
  const [syncing, setSyncing] = useState(false);
  const [syncingId, setSyncingId] = useState(null);

  // Modal State (Create / Edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    topic: 'visa',
    language: 'vi',
    content: ''
  });
  const [formError, setFormError] = useState('');

  // Delete State
  const [deletingFaq, setDeletingFaq] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Fetch FAQs
  const fetchFaqs = async (page = currentPage) => {
    setLoading(true);
    try {
      const params = {
        page: page,
        page_size: pageSize
      };
      if (search.trim()) params.search = search.trim();
      if (topicFilter) params.topic = topicFilter;
      if (langFilter) params.language = langFilter;

      const res = await getAdminFaqs(params);
      if (res && res.data) {
        setFaqs(res.data);
        setTotal(res.total !== undefined ? res.total : (res.pagination ? res.pagination.total_items : res.data.length));
        if (res.pagination) {
          setTotalPages(res.pagination.total_pages || 1);
        }
      }
    } catch (err) {
      console.error('Lỗi tải danh sách FAQ:', err);
      toast.error('Không thể tải danh sách FAQ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
    const timer = setTimeout(() => {
      fetchFaqs(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, topicFilter, langFilter, pageSize]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages && newPage !== currentPage) {
      setCurrentPage(newPage);
      fetchFaqs(newPage);
    }
  };

  // Sync single FAQ
  const handleSyncSingleFaq = async (id) => {
    setSyncingId(id);
    try {
      const res = await syncSingleFaq(id);
      toast.success(res.message || `Đã đồng bộ vector FAQ #${id} vào ChromaDB!`);
      setFaqs(prev => prev.map(f => f.id === id ? { ...f, is_synced: true, embedding_id: String(id) } : f));
    } catch (err) {
      console.error('Lỗi đồng bộ FAQ đơn lẻ:', err);
      toast.error('Không thể đồng bộ vector cho câu hỏi này.');
    } finally {
      setSyncingId(null);
    }
  };

  // Sync Chroma
  const handleSyncChroma = async () => {
    setSyncing(true);
    try {
      const res = await syncChromaFaqs();
      toast.success(res.message || 'Đồng bộ toàn bộ Vector DB thành công!');
      fetchFaqs();
    } catch (err) {
      console.error('Lỗi đồng bộ Chroma:', err);
      toast.error('Lỗi khi đồng bộ Vector DB.');
    } finally {
      setSyncing(false);
    }
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingFaq(null);
    setFormData({
      topic: 'visa',
      language: 'vi',
      content: ''
    });
    setFormError('');
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (faq) => {
    setEditingFaq(faq);
    setFormData({
      topic: faq.topic || 'visa',
      language: faq.language || 'vi',
      content: faq.content || ''
    });
    setFormError('');
    setIsModalOpen(true);
  };

  // Submit Save
  const handleSaveFaq = async (e) => {
    e.preventDefault();
    if (!formData.content.trim() || formData.content.trim().length < 10) {
      setFormError('Nội dung FAQ phải có ít nhất 10 ký tự.');
      return;
    }

    setFormSubmitting(true);
    setFormError('');

    try {
      if (editingFaq) {
        await updateAdminFaq(editingFaq.id, {
          topic: formData.topic,
          language: formData.language,
          content: formData.content.trim()
        });
        toast.success('Đã cập nhật FAQ và tự động re-embed Vector DB thành công!');
      } else {
        await createAdminFaq({
          topic: formData.topic,
          language: formData.language,
          content: formData.content.trim()
        });
        toast.success('Đã tạo FAQ mới và đồng bộ Vector DB thành công!');
      }
      setIsModalOpen(false);
      fetchFaqs();
    } catch (err) {
      console.error('Lỗi lưu FAQ:', err);
      const errMsg = err?.response?.data?.message || 'Có lỗi xảy ra khi lưu FAQ.';
      setFormError(errMsg);
      toast.error(errMsg);
    } finally {
      setFormSubmitting(false);
    }
  };

  // Delete FAQ
  const handleConfirmDelete = async () => {
    if (!deletingFaq) return;
    setDeleteLoading(true);
    try {
      await deleteAdminFaq(deletingFaq.id);
      toast.success('Đã xóa FAQ và gỡ bỏ embedding khỏi Vector DB!');
      setDeletingFaq(null);
      fetchFaqs();
    } catch (err) {
      console.error('Lỗi xóa FAQ:', err);
      toast.error('Không thể xóa FAQ.');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header & Stats Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        color: '#fff',
        padding: '24px',
        borderRadius: '16px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <div style={{
              background: 'rgba(56, 189, 248, 0.2)',
              color: '#38bdf8',
              padding: '8px',
              borderRadius: '10px',
              display: 'flex'
            }}>
              <Database size={22} />
            </div>
            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
              Quản lý FAQ cho RAG
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8', maxWidth: '650px', lineHeight: 1.5 }}>
            Quản trị cơ sở dữ liệu tri thức thủ tục hành chính (Visa, Tạm trú). Mọi thao tác thêm/sửa/xóa đều được
            tự động đồng bộ và tính toán vector embedding tức thì trong Chroma DB phục vụ RAG.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            onClick={handleSyncChroma}
            disabled={syncing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.15)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              fontSize: '0.88rem',
              fontWeight: 600,
              cursor: syncing ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
              backdropFilter: 'blur(10px)'
            }}
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Đang đồng bộ...' : 'Đồng bộ Chroma DB'}
          </button>

          <button
            onClick={handleOpenCreate}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              color: '#fff',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.35)',
              transition: 'all 0.2s'
            }}
          >
            <Plus size={18} />
            Thêm FAQ mới
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div style={{
        background: '#fff',
        padding: '16px 20px',
        borderRadius: '12px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px'
      }}>
        {/* Search */}
        <div style={{
          position: 'relative',
          flex: '1 1 300px',
          maxWidth: '420px'
        }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Tìm kiếm nội dung câu hỏi/trả lời..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Dropdowns */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              color: '#334155',
              backgroundColor: '#fff',
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="">Tất cả chủ đề</option>
            <option value="visa">Thị thực & Visa</option>
            <option value="tam_tru">Đăng ký Tạm trú</option>
          </select>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              color: '#334155',
              backgroundColor: '#fff',
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="">Tất cả ngôn ngữ</option>
            {Object.entries(LANGUAGE_LABELS).map(([code, info]) => (
              <option key={code} value={code}>
                {info.flag} {info.name} ({code})
              </option>
            ))}
          </select>

          {(search || topicFilter || langFilter) && (
            <button
              onClick={() => { setSearch(''); setTopicFilter(''); setLangFilter(''); }}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#64748b',
                fontSize: '0.82rem',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Main Table View */}
      <div style={{
        background: '#fff',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        overflow: 'hidden'
      }}>
        <div style={{
          padding: '14px 20px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#f8fafc'
        }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#334155' }}>
            Tổng số bản ghi: <strong style={{ color: '#0284c7' }}>{total}</strong>
          </span>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Cơ sở tri thức RAG kết nối Chroma Persistent Collection
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', color: '#0284c7' }} />
            <p style={{ margin: 0, fontSize: '0.92rem' }}>Đang nạp danh sách tri thức FAQ...</p>
          </div>
        ) : faqs.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <HelpCircle size={40} style={{ margin: '0 auto 12px', color: '#cbd5e1' }} />
            <h4 style={{ margin: '0 0 6px', color: '#1e293b' }}>Không tìm thấy bản ghi FAQ nào</h4>
            <p style={{ margin: '0 0 16px', fontSize: '0.88rem' }}>
              Hãy thử điều chỉnh lại bộ lọc hoặc tạo một bản ghi FAQ mới cho trợ lý AI.
            </p>
            <button
              onClick={handleOpenCreate}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                background: '#0284c7',
                color: '#fff',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Plus size={16} /> Thêm FAQ mới
            </button>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <th style={{ padding: '12px 18px', width: '60px' }}>ID</th>
                  <th style={{ padding: '12px 16px', width: '160px' }}>Chủ đề</th>
                  <th style={{ padding: '12px 16px', width: '130px' }}>Ngôn ngữ</th>
                  <th style={{ padding: '12px 16px' }}>Nội dung chuẩn hóa</th>
                  <th style={{ padding: '12px 16px', width: '160px' }}>Vector DB Ref</th>
                  <th style={{ padding: '12px 16px', width: '140px' }}>Cập nhật</th>
                  <th style={{ padding: '12px 18px', width: '110px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {faqs.map((faq) => {
                  const topicCfg = TOPIC_CONFIG[faq.topic] || { label: faq.topic, bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
                  const langCfg = LANGUAGE_LABELS[faq.language] || { name: faq.language, flag: '🌐' };

                  return (
                    <tr
                      key={faq.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                    >
                      <td style={{ padding: '14px 18px', fontWeight: 700, color: '#94a3b8' }}>
                        #{faq.id}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          background: topicCfg.bg,
                          color: topicCfg.color,
                          border: `1px solid ${topicCfg.border}`
                        }}>
                          {topicCfg.label}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: '#334155' }}>
                          <span>{langCfg.flag}</span>
                          <span>{langCfg.name}</span>
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px', color: '#1e293b' }}>
                        <div style={{
                          maxHeight: '4.2em',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                          lineHeight: 1.45,
                          fontSize: '0.86rem'
                        }}>
                          {faq.content}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        {faq.is_synced || faq.embedding_id ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: '#ecfdf5',
                            color: '#059669',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            fontFamily: 'monospace'
                          }}>
                            <CheckCircle2 size={12} /> doc_{faq.embedding_id || faq.id}
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: '#fef3c7',
                            color: '#d97706',
                            fontSize: '0.75rem',
                            fontWeight: 600
                          }}>
                            <AlertCircle size={12} /> Chưa đồng bộ
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px', color: '#64748b', fontSize: '0.78rem' }}>
                        {faq.updated_at ? new Date(faq.updated_at).toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : '--'}
                      </td>

                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => handleOpenEdit(faq)}
                            title="Chỉnh sửa FAQ"
                            style={{
                              padding: '6px',
                              borderRadius: '6px',
                              border: '1px solid #e2e8f0',
                              background: '#fff',
                              color: '#0284c7',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s'
                            }}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            onClick={() => setDeletingFaq(faq)}
                            title="Xóa FAQ"
                            style={{
                              padding: '6px',
                              borderRadius: '6px',
                              border: '1px solid #fee2e2',
                              background: '#fef2f2',
                              color: '#ef4444',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s'
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Thanh điều hướng phân trang (Pagination) */}
          {totalPages > 1 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 20px',
              borderTop: '1px solid #f1f5f9',
              background: '#f8fafc',
              fontSize: '0.84rem',
              color: '#64748b'
            }}>
              <div>
                Đang hiển thị <strong>{faqs.length}</strong> trên tổng số <strong>{total}</strong> câu hỏi
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: currentPage <= 1 ? '#f1f5f9' : '#fff',
                    color: currentPage <= 1 ? '#94a3b8' : '#334155',
                    cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                    fontSize: '0.8rem'
                  }}
                >
                  <ChevronLeft size={14} /> Trước
                </button>

                <span style={{ fontWeight: 600, color: '#1e293b', padding: '0 6px' }}>
                  Trang {currentPage} / {totalPages}
                </span>

                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: currentPage >= totalPages ? '#f1f5f9' : '#fff',
                    color: currentPage >= totalPages ? '#94a3b8' : '#334155',
                    cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                    fontSize: '0.8rem'
                  }}
                >
                  Sau <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
          </>
        )}
      </div>

      {/* Modal Thêm / Chỉnh sửa FAQ */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '16px',
            maxWidth: '620px',
            width: '100%',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  background: '#e0f2fe',
                  color: '#0284c7',
                  padding: '7px',
                  borderRadius: '8px',
                  display: 'flex'
                }}>
                  {editingFaq ? <Edit3 size={18} /> : <Plus size={18} />}
                </div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                  {editingFaq ? `Chỉnh sửa FAQ #${editingFaq.id}` : 'Thêm mới tri thức FAQ cho RAG'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveFaq} style={{ padding: '24px' }}>
              {formError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: '#fef2f2',
                  border: '1px solid #fee2e2',
                  color: '#ef4444',
                  fontSize: '0.86rem',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <AlertCircle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '18px' }}>
                {/* Topic */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Chủ đề hỏi đáp *
                  </label>
                  <select
                    value={formData.topic}
                    onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      background: '#fff'
                    }}
                  >
                    <option value="visa">Thị thực & Xuất nhập cảnh (Visa)</option>
                    <option value="tam_tru">Đăng ký tạm trú & Cư trú (Tạm trú)</option>
                  </select>
                </div>

                {/* Language */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Ngôn ngữ biên soạn *
                  </label>
                  <select
                    value={formData.language}
                    onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      background: '#fff'
                    }}
                  >
                    {Object.entries(LANGUAGE_LABELS).map(([code, info]) => (
                      <option key={code} value={code}>
                        {info.flag} {info.name} ({code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Content */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                    Nội dung chuẩn hóa (Câu hỏi & Trả lời chi tiết) *
                  </label>
                  <span style={{ fontSize: '0.76rem', color: formData.content.length < 10 ? '#ef4444' : '#64748b' }}>
                    {formData.content.length} ký tự (tối thiểu 10)
                  </span>
                </div>
                <textarea
                  rows={7}
                  placeholder="Ví dụ: Thủ tục cấp thị thực điện tử (E-visa): Người nước ngoài nộp hồ sơ trực tuyến qua Cổng thông tin xuất nhập cảnh. Lệ phí 25 USD cho loại 1 lần và 50 USD cho loại nhiều lần. Thời hạn xử lý thông thường là 03 ngày làm việc..."
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    lineHeight: 1.5,
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    resize: 'vertical'
                  }}
                />
                <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                  💡 Lưu ý: Nội dung này sẽ được tính toán vector embedding tức thì và nạp vào Chroma DB phục vụ RAG.
                </p>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    color: '#475569',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    color: '#fff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: formSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)'
                  }}
                >
                  {formSubmitting ? 'Đang lưu & Tạo vector...' : editingFaq ? 'Cập nhật FAQ' : 'Lưu & Nhúng Vector'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingFaq && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '16px',
            maxWidth: '440px',
            width: '100%',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            textAlign: 'center'
          }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: '#fee2e2',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <Trash2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
              Xác nhận xóa FAQ #{deletingFaq.id}?
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '0.88rem', color: '#64748b', lineHeight: 1.5 }}>
              Hành động này sẽ xóa bản ghi khỏi cơ sở dữ liệu và <strong>tự động gỡ bỏ vector embedding tương ứng trong Chroma DB</strong>.
              Trợ lý AI sẽ không còn sử dụng thông tin này trong RAG.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                onClick={() => setDeletingFaq(null)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#475569',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Hủy
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleteLoading}
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: deleteLoading ? 'not-allowed' : 'pointer'
                }}
              >
                {deleteLoading ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
