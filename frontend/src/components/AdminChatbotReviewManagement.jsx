import React, { useState, useEffect } from 'react';
import { 
  BotOff, AlertTriangle, CheckCircle, Search, Filter, MessageSquare, 
  Eye, Plus, Clock, User, Sparkles, RefreshCw, CheckCircle2, 
  X, Check, AlertCircle, FileText, Globe, Layers, ArrowUpRight,
  ShieldAlert, HelpCircle, ExternalLink, ChevronRight, ChevronLeft, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  getChatbotReviews, 
  getChatbotReviewStats, 
  getChatbotReviewContext, 
  resolveChatbotReview, 
  bulkResolveChatbotReviews, 
  createFaqFromReview 
} from '../api/adminChatbotReview';

const TOPIC_OPTIONS = [
  { value: 'visa', label: 'Thủ tục & Thị thực (Visa)' },
  { value: 'tam_tru', label: 'Đăng ký Tạm trú & Cư trú' },
  { value: 'luat_doisong', label: 'Pháp luật & Đời sống (Giao thông, Bằng lái, Ngân hàng)' }
];

const LANGUAGE_OPTIONS = [
  { value: 'vi', label: 'Tiếng Việt (vi)' },
  { value: 'en', label: 'English (en)' },
  { value: 'ko', label: '한국어 (ko)' },
  { value: 'ja', label: '日本語 (ja)' },
  { value: 'zh', label: '中文 (zh)' },
  { value: 'ru', label: 'Русский (ru)' }
];

export default function AdminChatbotReviewManagement({ onNavigateToFaqs }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Stats
  const [stats, setStats] = useState({
    total_unresolved: 0,
    total_resolved: 0,
    total_messages: 0
  });

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('true'); // 'true' | 'false' | 'all'
  const [legalTopicFilter, setLegalTopicFilter] = useState(''); // '' | 'visa' | 'tam_tru'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [totalPages, setTotalPages] = useState(1);

  // Selection for bulk action
  const [selectedIds, setSelectedIds] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);

  // Context Modal
  const [contextModalOpen, setContextModalOpen] = useState(false);
  const [contextLoading, setContextLoading] = useState(false);
  const [currentContext, setCurrentContext] = useState(null);

  // Create FAQ Modal
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqSubmitting, setFaqSubmitting] = useState(false);
  const [targetMessage, setTargetMessage] = useState(null);
  const [faqFormData, setFaqFormData] = useState({
    topic: 'visa',
    language: 'vi',
    question: '',
    answer: ''
  });

  // Fetch Stats
  const fetchStats = async () => {
    try {
      const res = await getChatbotReviewStats();
      setStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch Logs
  const fetchLogs = async (page = 1) => {
    try {
      setLoading(true);
      const params = {
        page,
        page_size: pageSize,
        needs_review: statusFilter
      };
      if (legalTopicFilter) params.legal_topic = legalTopicFilter;
      if (search.trim()) params.search = search.trim();
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const res = await getChatbotReviews(params);
      setLogs(res.results || []);
      setTotal(res.count || 0);
      setTotalPages(res.total_pages || 1);
      setCurrentPage(res.current_page || page);
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách log rà soát chatbot.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, statusFilter, legalTopicFilter, dateFrom, dateTo]);

  // Handle View Context
  const handleOpenContext = async (messageId) => {
    setContextModalOpen(true);
    setContextLoading(true);
    try {
      const data = await getChatbotReviewContext(messageId);
      setCurrentContext(data);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải ngữ cảnh phiên hội thoại.');
      setContextModalOpen(false);
    } finally {
      setContextLoading(false);
    }
  };

  // Handle Single Resolve
  const handleResolve = async (messageId) => {
    try {
      setActionLoading(true);
      const res = await resolveChatbotReview(messageId);
      toast.success(res.message || 'Đã đánh dấu xử lý thành công.');
      fetchLogs(currentPage);
      fetchStats();
    } catch (err) {
      console.error(err);
      toast.error('Có lỗi xảy ra khi cập nhật trạng thái.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Bulk Resolve
  const handleBulkResolve = async () => {
    if (selectedIds.length === 0) return;
    try {
      setActionLoading(true);
      const res = await bulkResolveChatbotReviews(selectedIds);
      toast.success(res.message || `Đã đánh dấu xử lý ${res.affected_count} tin nhắn.`);
      fetchLogs(currentPage);
      fetchStats();
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      toast.error('Có lỗi xảy ra khi xử lý hàng loạt.');
    } finally {
      setActionLoading(false);
    }
  };

  // Select / Deselect checkbox
  const handleToggleSelect = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const allSelectable = logs.filter(item => item.needs_review).map(item => item.id);
      setSelectedIds(allSelectable);
    } else {
      setSelectedIds([]);
    }
  };

  // Handle Open Create FAQ Modal
  const handleOpenFaqModal = (item) => {
    setTargetMessage(item);
    const initialTopic = item?.legal_topic?.code || 'visa';
    setFaqFormData({
      topic: initialTopic,
      language: 'vi',
      question: item.user_question || '',
      answer: ''
    });
    setFaqModalOpen(true);
  };

  // Handle Submit FAQ
  const handleSubmitFaq = async (e) => {
    e.preventDefault();
    if (!faqFormData.question.trim() || !faqFormData.answer.trim()) {
      toast.error('Vui lòng nhập đầy đủ câu hỏi và câu trả lời chuẩn.');
      return;
    }

    try {
      setFaqSubmitting(true);
      const payload = {
        topic: faqFormData.topic,
        language: faqFormData.language,
        question: faqFormData.question.trim(),
        answer: faqFormData.answer.trim()
      };
      const res = await createFaqFromReview(targetMessage.id, payload);
      toast.success(`Đã bổ sung FAQ #${res.faq.id} và tự động đồng bộ sang RAG!`);
      setFaqModalOpen(false);
      setTargetMessage(null);
      fetchLogs(currentPage);
      fetchStats();
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.content || err.response?.data?.message || 'Có lỗi xảy ra khi tạo FAQ.';
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    } finally {
      setFaqSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* HEADER SECTION */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        borderBottom: '1px solid #e2e8f0',
        paddingBottom: '20px'
      }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: '#0f172a', margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BotOff size={26} color="#ef4444" />
            Rà soát Chatbot & Bổ sung Tri thức FAQ
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>
            Quản lý các phản hồi Fallback / Không trả lời được của Trợ lý AI để kịp thời cập nhật dữ liệu hỏi đáp (Chức năng #28).
          </p>
        </div>

        {onNavigateToFaqs && (
          <button
            onClick={onNavigateToFaqs}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              borderRadius: '8px',
              backgroundColor: '#eff6ff',
              color: '#2563eb',
              border: '1px solid #bfdbfe',
              fontWeight: '600',
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <Layers size={16} />
            Đến Kho Cơ sở Tri thức FAQ
            <ArrowUpRight size={15} />
          </button>
        )}
      </div>

      {/* KPI METRIC CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', backgroundColor: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
            <AlertTriangle size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>CẦN RÀ SOÁT / CHỜ XỬ LÝ</div>
            <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#ef4444' }}>{stats.total_unresolved}</div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', backgroundColor: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
            <CheckCircle2 size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>ĐÃ XỬ LÝ / HOÀN TẤT</div>
            <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#16a34a' }}>{stats.total_resolved}</div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '10px', backgroundColor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
            <MessageSquare size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>TỔNG LƯỢT PHẢN HỒI GHI NHẬN</div>
            <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#0f172a' }}>{stats.total_messages}</div>
          </div>
        </div>
      </div>

      {/* BUSINESS SCOPING INFO BANNER */}
      <div style={{
        backgroundColor: '#f0f9ff',
        border: '1px solid #bae6fd',
        borderRadius: '10px',
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        fontSize: '0.85rem',
        color: '#0369a1',
        lineHeight: '1.45'
      }}>
        <Info size={18} style={{ flexShrink: 0, marginTop: '2px', color: '#0284c7' }} />
        <div>
          <strong>Phạm vi rà soát chuẩn hóa:</strong> Hệ thống chỉ ghi nhận log rà soát (<code>needs_review=True</code>) đối với các câu hỏi thuộc <strong>cụm Pháp luật & Thủ tục hành chính</strong> (Visa, Tạm trú, Cư trú) mà AI thiếu dữ liệu FAQ. Các câu hỏi dịch vụ (Tour, Nhà, Xe, Sim...) thiếu địa điểm và trò chuyện thông thường sẽ không đưa vào log này nhằm tiết kiệm tài nguyên lưu trữ.
        </div>
      </div>

      {/* TOOLBAR: SEARCH & FILTERS */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px',
        flexWrap: 'wrap',
        backgroundColor: '#ffffff',
        padding: '16px',
        borderRadius: '12px',
        border: '1px solid #e2e8f0'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '320px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Tìm kiếm theo câu hỏi của khách hoặc phản hồi của bot..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                outline: 'none'
              }}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              backgroundColor: '#ffffff',
              color: '#334155',
              cursor: 'pointer'
            }}
          >
            <option value="true">Chờ rà soát (needs_review=True)</option>
            <option value="false">Đã rà soát (needs_review=False)</option>
            <option value="all">Tất cả trạng thái</option>
          </select>

          <select
            value={legalTopicFilter}
            onChange={(e) => setLegalTopicFilter(e.target.value)}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              backgroundColor: '#ffffff',
              color: '#334155',
              cursor: 'pointer'
            }}
          >
            <option value="">Tất cả phân loại</option>
            <optgroup label="Cụm I: Pháp luật & Thủ tục (FAQ)">
              <option value="visa">🛂 Thị thực & Visa</option>
              <option value="tam_tru">🏛️ Đăng ký Tạm trú & Cư trú</option>
              <option value="luat_doisong">⚖️ Pháp luật & Đời sống</option>
            </optgroup>
            <optgroup label="Cụm II: Dịch vụ & Tiện ích">
              <option value="nhathue">🏠 Dịch vụ: Thuê nhà & Căn hộ</option>
              <option value="xe">🛵 Dịch vụ: Thuê xe</option>
              <option value="tour">✈️ Dịch vụ: Tour du lịch</option>
              <option value="sim">📱 Dịch vụ: SIM & 4G/5G</option>
              <option value="vieclam">💼 Dịch vụ: Việc làm</option>
            </optgroup>
            <optgroup label="Cụm III: Khác">
              <option value="khac">💬 Trò chuyện thông thường</option>
            </optgroup>
          </select>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Từ:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                color: '#334155'
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Đến:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                color: '#334155'
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {selectedIds.length > 0 && (
            <button
              onClick={handleBulkResolve}
              disabled={actionLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 14px',
                borderRadius: '8px',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                border: 'none',
                fontWeight: '600',
                fontSize: '0.85rem',
                cursor: 'pointer'
              }}
            >
              <Check size={16} />
              Đánh dấu đã xử lý ({selectedIds.length})
            </button>
          )}

          <button
            onClick={() => { fetchLogs(currentPage); fetchStats(); }}
            title="Làm mới"
            style={{
              padding: '9px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#64748b',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* DATA TABLE */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '700', fontSize: '0.78rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '14px 16px', width: '40px', textAlign: 'center' }}>
                <input
                  type="checkbox"
                  onChange={handleSelectAll}
                  checked={logs.length > 0 && selectedIds.length === logs.filter(i => i.needs_review).length && logs.filter(i => i.needs_review).length > 0}
                />
              </th>
              <th style={{ padding: '14px 16px', width: '150px' }}>Thời Gian & Người Dùng</th>
              <th style={{ padding: '14px 16px', width: '35%' }}>Câu Hỏi Của Khách Hàng</th>
              <th style={{ padding: '14px 16px', width: '35%' }}>Phản Hồi Chatbot (AI)</th>
              <th style={{ padding: '14px 16px', textAlign: 'center', width: '120px' }}>Trạng Thái</th>
              <th style={{ padding: '14px 16px', textAlign: 'right', width: '160px' }}>Hành Động</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px', display: 'block' }} />
                  Đang tải danh sách log rà soát...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  Không tìm thấy log tin nhắn nào cần rà soát trong bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              logs.map((item) => (
                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: item.needs_review ? '#ffffff' : '#fcfcfd' }}>
                  <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                    {item.needs_review && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(item.id)}
                        onChange={() => handleToggleSelect(item.id)}
                      />
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                      <Clock size={13} />
                      {new Date(item.created_at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                    </div>
                    <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '0.85rem' }}>
                      {item.user_info ? item.user_info.full_name : 'Khách vãng lai'}
                    </div>
                    {item.user_info?.email && (
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                        {item.user_info.email}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                    {item.legal_topic && (
                      <div style={{ marginBottom: '6px' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: '700',
                          backgroundColor: 
                            item.legal_topic.cluster === 'service' ? '#f0fdf4' :
                            item.legal_topic.code === 'tam_tru' ? '#f5f3ff' :
                            item.legal_topic.code === 'luat_doisong' ? '#fffbeb' :
                            item.legal_topic.code === 'visa' ? '#e0f2fe' : '#f1f5f9',
                          color: 
                            item.legal_topic.cluster === 'service' ? '#15803d' :
                            item.legal_topic.code === 'tam_tru' ? '#7c3aed' :
                            item.legal_topic.code === 'luat_doisong' ? '#b45309' :
                            item.legal_topic.code === 'visa' ? '#0369a1' : '#475569',
                          border: `1px solid ${
                            item.legal_topic.cluster === 'service' ? '#bbf7d0' :
                            item.legal_topic.code === 'tam_tru' ? '#ddd6fe' :
                            item.legal_topic.code === 'luat_doisong' ? '#fde68a' :
                            item.legal_topic.code === 'visa' ? '#bae6fd' : '#cbd5e1'
                          }`
                        }}>
                          {item.legal_topic.icon || '🏷️'} {item.legal_topic.name}
                        </span>
                      </div>
                    )}
                    <div style={{
                      backgroundColor: '#f8fafc',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      color: '#0f172a',
                      fontWeight: '600',
                      lineHeight: '1.4'
                    }}>
                      {item.user_question || (
                        <span style={{ color: '#94a3b8', fontStyle: 'italic', fontWeight: '400' }}>
                          (Không trích xuất được câu hỏi trực tiếp)
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                    <div style={{
                      backgroundColor: item.needs_review ? '#fffbeb' : '#f8fafc',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: item.needs_review ? '1px solid #fef3c7' : '1px solid #e2e8f0',
                      color: '#334155',
                      lineHeight: '1.4',
                      fontSize: '0.85rem'
                    }}>
                      {item.assistant_response}
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'center', verticalAlign: 'top' }}>
                    {item.needs_review ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '12px',
                        fontSize: '0.75rem',
                        fontWeight: '700',
                        backgroundColor: '#fef2f2',
                        color: '#ef4444',
                        border: '1px solid #fecaca'
                      }}>
                        <AlertTriangle size={13} />
                        Cần rà soát
                      </span>
                    ) : (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '12px',
                        fontSize: '0.75rem',
                        fontWeight: '700',
                        backgroundColor: '#f0fdf4',
                        color: '#16a34a',
                        border: '1px solid #bbf7d0'
                      }}>
                        <CheckCircle size={13} />
                        Đã xử lý
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'right', verticalAlign: 'top' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                      <button
                        onClick={() => handleOpenContext(item.id)}
                        title="Xem toàn bộ ngữ cảnh hội thoại"
                        style={{
                          padding: '7px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#f1f5f9',
                          color: '#475569',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.8rem',
                          fontWeight: '600'
                        }}
                      >
                        <Eye size={14} />
                        Ngữ cảnh
                      </button>

                      {item.needs_review && (
                        <>
                          <button
                            onClick={() => handleOpenFaqModal(item)}
                            title="Tạo FAQ mới từ câu hỏi này"
                            style={{
                              padding: '7px 10px',
                              borderRadius: '6px',
                              backgroundColor: '#eff6ff',
                              color: '#2563eb',
                              border: '1px solid #bfdbfe',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.8rem',
                              fontWeight: '600'
                            }}
                          >
                            <Plus size={14} />
                            Tạo FAQ
                          </button>

                          <button
                            onClick={() => handleResolve(item.id)}
                            title="Đánh dấu đã rà soát"
                            style={{
                              padding: '7px',
                              borderRadius: '6px',
                              backgroundColor: '#f0fdf4',
                              color: '#16a34a',
                              border: '1px solid #bbf7d0',
                              cursor: 'pointer'
                            }}
                          >
                            <Check size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* PAGINATION */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 20px',
          borderTop: '1px solid #e2e8f0',
          backgroundColor: '#f8fafc',
          fontSize: '0.85rem',
          color: '#64748b'
        }}>
          <div>
            Hiển thị <strong>{logs.length}</strong> / <strong>{total}</strong> log tin nhắn
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => fetchLogs(currentPage - 1)}
              disabled={currentPage <= 1 || loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: currentPage <= 1 ? '#94a3b8' : '#334155',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              <ChevronLeft size={16} />
              Trước
            </button>
            <span>Trang {currentPage} / {totalPages}</span>
            <button
              onClick={() => fetchLogs(currentPage + 1)}
              disabled={currentPage >= totalPages || loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: currentPage >= totalPages ? '#94a3b8' : '#334155',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              Sau
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: CONVERSATION CONTEXT (NGỮ CẢNH ĐOẠN CHAT) */}
      {/* ========================================================================= */}
      {contextModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#f8fafc'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <MessageSquare size={18} color="#2563eb" />
                  Ngữ cảnh Phiên Hội Thoại #{currentContext?.conversation?.id}
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Người dùng: <strong>{currentContext?.conversation?.user?.full_name}</strong> ({currentContext?.conversation?.user?.email})
                </p>
              </div>
              <button
                onClick={() => { setContextModalOpen(false); setCurrentContext(null); }}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body: Chat History */}
            <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '14px', backgroundColor: '#f1f5f9' }}>
              {contextLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px', display: 'block' }} />
                  Đang tải mạch hội thoại...
                </div>
              ) : currentContext?.messages?.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>Không có tin nhắn nào.</div>
              ) : (
                currentContext?.messages?.map((msg) => {
                  const isTarget = msg.id === currentContext.target_message_id;
                  const isUser = msg.role === 'user';
                  return (
                    <div 
                      key={msg.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isUser ? 'flex-end' : 'flex-start',
                        gap: '4px'
                      }}
                    >
                      <div style={{
                        fontSize: '0.72rem',
                        color: '#64748b',
                        padding: '0 6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}>
                        <span>{isUser ? 'Người dùng' : 'Trợ lý AI Vietual'}</span>
                        <span>•</span>
                        <span>{new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                        {isTarget && (
                          <span style={{ backgroundColor: '#ef4444', color: '#fff', padding: '1px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700' }}>
                            Tin nhắn đang rà soát
                          </span>
                        )}
                      </div>

                      <div style={{
                        maxWidth: '82%',
                        padding: '12px 16px',
                        borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                        backgroundColor: isUser ? '#2563eb' : (isTarget ? '#fffbeb' : '#ffffff'),
                        color: isUser ? '#ffffff' : '#0f172a',
                        border: isTarget ? '2px solid #f59e0b' : (isUser ? 'none' : '1px solid #e2e8f0'),
                        boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                        fontSize: '0.88rem',
                        lineHeight: '1.45',
                        wordBreak: 'break-word'
                      }}>
                        {msg.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '14px 24px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setContextModalOpen(false); setCurrentContext(null); }}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontWeight: '600',
                  fontSize: '0.88rem',
                  cursor: 'pointer'
                }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: QUICK CREATE FAQ FROM MESSAGE (TẠO NHANH FAQ) */}
      {/* ========================================================================= */}
      {faqModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '620px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#f8fafc'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={18} color="#2563eb" />
                  Bổ Sung FAQ Vào Cơ Sở Tri Thức RAG
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Tạo câu hỏi & câu trả lời chuẩn xác. Hệ thống sẽ tự động đồng bộ sang ChromaDB và đóng mục rà soát này.
                </p>
              </div>
              <button
                onClick={() => { setFaqModalOpen(false); setTargetMessage(null); }}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitFaq} style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Chủ Đề Tri Thức
                  </label>
                  <select
                    value={faqFormData.topic}
                    onChange={(e) => setFaqFormData({ ...faqFormData, topic: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                  >
                    {TOPIC_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Ngôn Ngữ
                  </label>
                  <select
                    value={faqFormData.language}
                    onChange={(e) => setFaqFormData({ ...faqFormData, language: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                  >
                    {LANGUAGE_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Câu Hỏi Chuẩn Hóa
                </label>
                <input
                  type="text"
                  value={faqFormData.question}
                  onChange={(e) => setFaqFormData({ ...faqFormData, question: e.target.value })}
                  placeholder="Ví dụ: Thủ tục xin visa thăm thân cho vợ/chồng là người nước ngoài?"
                  required
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Câu Trả Lời Chuẩn Xác (RAG Context)
                </label>
                <textarea
                  rows={5}
                  value={faqFormData.answer}
                  onChange={(e) => setFaqFormData({ ...faqFormData, answer: e.target.value })}
                  placeholder="Nhập nội dung giải đáp chi tiết, căn cứ pháp lý hoặc hướng dẫn cụ thể..."
                  required
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', fontFamily: 'inherit', resize: 'vertical' }}
                />
              </div>

              <div style={{
                backgroundColor: '#eff6ff',
                padding: '12px 14px',
                borderRadius: '8px',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.82rem',
                color: '#1e40af'
              }}>
                <CheckCircle2 size={18} color="#2563eb" style={{ flexShrink: 0 }} />
                <span>Mục FAQ này sẽ được nhúng vector ngay lập tức để Trợ lý AI có thể trả lời các câu hỏi tương tự trong tương lai.</span>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => { setFaqModalOpen(false); setTargetMessage(null); }}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontWeight: '600',
                    fontSize: '0.88rem',
                    cursor: 'pointer'
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={faqSubmitting}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    fontWeight: '700',
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Plus size={16} />
                  {faqSubmitting ? 'Đang tạo & đồng bộ...' : 'Lưu FAQ & Đồng Bộ RAG'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
