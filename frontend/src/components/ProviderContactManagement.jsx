import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, Calendar, Phone, Mail, Clock, CheckCircle2, 
  AlertCircle, Search, Filter, RefreshCw, X, Send, ExternalLink,
  User, Home, ArrowRight, Check
} from 'lucide-react';
import { toast } from 'sonner';
import { getProviderContactRequests, updateProviderContactRequest } from '../api/bookings';

export default function ProviderContactManagement({ providerProfile, hasHouse = true }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalItems, setTotalItems] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filters
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'new' | 'responded' | 'converted'
  const [typeFilter, setTypeFilter] = useState(''); // '' | 'viewing' | 'inquiry'
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State for responding
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [responseStatus, setResponseStatus] = useState('responded');
  const [responseNote, setResponseNote] = useState('');
  const [savingResponse, setSavingResponse] = useState(false);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        page_size: 15
      };
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.request_type = typeFilter;

      const res = await getProviderContactRequests(params);
      if (res?.data) {
        setRequests(res.data);
        setTotalItems(res.total_items || 0);
        setTotalPages(res.total_pages || 1);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách yêu cầu liên hệ:', err);
      toast.error('Không thể tải danh sách khách hỏi thuê. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [statusFilter, typeFilter, currentPage]);

  const handleOpenRespondModal = (req) => {
    setSelectedRequest(req);
    setResponseStatus(req.status === 'new' ? 'responded' : req.status);
    setResponseNote(req.provider_note || '');
  };

  const handleSaveResponse = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;

    setSavingResponse(true);
    try {
      await updateProviderContactRequest(selectedRequest.id, {
        status: responseStatus,
        provider_note: responseNote.trim()
      });

      toast.success('Cập nhật trạng thái phản hồi thành công!');
      setSelectedRequest(null);
      fetchRequests();
    } catch (err) {
      console.error('Lỗi cập nhật phản hồi:', err);
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi lưu phản hồi.');
    } finally {
      setSavingResponse(false);
    }
  };

  // Lọc local search
  const filteredRequests = requests.filter(req => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (req.user_name || '').toLowerCase().includes(q) ||
      (req.phone || '').toLowerCase().includes(q) ||
      (req.email || '').toLowerCase().includes(q) ||
      (req.service_title || '').toLowerCase().includes(q) ||
      (req.message || '').toLowerCase().includes(q) ||
      String(req.id).includes(q)
    );
  });

  const countNew = requests.filter(r => r.status === 'new').length;
  const countResponded = requests.filter(r => r.status === 'responded').length;
  const countConverted = requests.filter(r => r.status === 'converted').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* 1. THẺ THỐNG KÊ NHANH */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px'
      }}>
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '18px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '12px',
            backgroundColor: '#fef3c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#b45309'
          }}>
            <Clock size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Mới tiếp nhận (Chưa xử lý)
            </div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#b45309', marginTop: '2px' }}>
              {countNew}
            </div>
          </div>
        </div>

        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '18px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '12px',
            backgroundColor: '#e0f2fe',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0369a1'
          }}>
            <MessageSquare size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Đã phản hồi khách
            </div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#0369a1', marginTop: '2px' }}>
              {countResponded}
            </div>
          </div>
        </div>

        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '18px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '12px',
            backgroundColor: '#dcfce7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#15803d'
          }}>
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Đã chốt thuê thành công
            </div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#15803d', marginTop: '2px' }}>
              {countConverted}
            </div>
          </div>
        </div>
      </div>

      {/* 2. THANH BỘ LỌC & TÌM KIẾM */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '16px 20px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px'
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', flex: 1, minWidth: '280px' }}>
          {/* Ô tìm kiếm */}
          <div style={{ position: 'relative', minWidth: '240px', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Tìm theo tên khách, WhatsApp, căn hộ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px 8px 34px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>

          {/* Lọc trạng thái */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontSize: '13.5px',
              color: '#334155',
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="new">Mới tiếp nhận</option>
            <option value="responded">Đã phản hồi</option>
            <option value="converted">Đã chốt thuê</option>
          </select>

          {/* Lọc loại yêu cầu */}
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontSize: '13.5px',
              color: '#334155',
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="">Mọi loại yêu cầu</option>
            <option value="viewing">{hasHouse ? '🗓 Hẹn xem nhà trực tiếp' : '🗓 Hẹn lịch gặp trực tiếp'}</option>
            <option value="inquiry">💬 Tư vấn thông tin / Trao đổi</option>
          </select>
        </div>

        <button
          type="button"
          onClick={fetchRequests}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            color: '#475569',
            fontSize: '13px',
            fontWeight: '600',
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={14} /> Làm mới
        </button>
      </div>

      {/* 3. DANH SÁCH YÊU CẦU */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
      }}>
        {loading ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={26} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px', color: '#0284c7' }} />
            Đang tải danh sách khách hỏi thuê...
          </div>
        ) : filteredRequests.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <MessageSquare size={44} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
            <h4 style={{ margin: '0 0 6px', fontSize: '16px', color: '#1e293b' }}>Chưa có yêu cầu nào phù hợp</h4>
            <p style={{ margin: 0, fontSize: '13.5px' }}>Khi du khách hoặc khách nước ngoài gửi tin nhắn tư vấn / hẹn xem phòng, yêu cầu sẽ xuất hiện tại đây.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {filteredRequests.map((req) => {
              const isNew = req.status === 'new';
              const isResponded = req.status === 'responded';
              const isConverted = req.status === 'converted';

              // Clean phone for WhatsApp Link (e.g. +84987654321 -> 84987654321)
              const cleanPhone = (req.phone || '').replace(/[^0-9]/g, '');

              return (
                <div
                  key={req.id}
                  style={{
                    padding: '20px',
                    borderBottom: '1px solid #f1f5f9',
                    backgroundColor: isNew ? '#fffbeb' : '#ffffff',
                    transition: 'background-color 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                    
                    {/* Căn hộ & Phân loại yêu cầu */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '20px',
                        fontSize: '12px',
                        fontWeight: '700',
                        backgroundColor: req.request_type === 'viewing' ? '#e0f2fe' : '#f3e8ff',
                        color: req.request_type === 'viewing' ? '#0369a1' : '#7c3aed',
                        border: req.request_type === 'viewing' ? '1px solid #bae6fd' : '1px solid #ddd6fe'
                      }}>
                        {req.request_type === 'viewing' ? '🗓 Hẹn xem nhà' : '💬 Tư vấn thông tin'}
                      </span>

                      <strong style={{ fontSize: '15px', color: '#0f172a' }}>
                        #{req.id} • {req.service_title}
                      </strong>
                    </div>

                    {/* Trạng thái Badge & Nút phản hồi */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '20px',
                        fontSize: '12px',
                        fontWeight: '700',
                        backgroundColor: isNew ? '#fef3c7' : (isResponded ? '#e0f2fe' : '#dcfce7'),
                        color: isNew ? '#b45309' : (isResponded ? '#0369a1' : '#15803d'),
                        border: isNew ? '1px solid #fde68a' : (isResponded ? '1px solid #bae6fd' : '1px solid #bbf7d0')
                      }}>
                        {isNew ? '⏳ Mới tiếp nhận' : (isResponded ? '✓ Đã phản hồi' : '🎉 Đã chốt thuê')}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleOpenRespondModal(req)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          fontSize: '12.5px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <Send size={13} /> Phản hồi / Cập nhật
                      </button>
                    </div>
                  </div>

                  {/* Chi tiết nội dung yêu cầu */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '12px',
                    backgroundColor: isNew ? '#fefce8' : '#f8fafc',
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '13px'
                  }}>
                    {/* Thông tin khách hàng & Hotline liên hệ */}
                    <div>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                        Khách hàng liên hệ
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#0f172a' }}>
                        <User size={14} color="#0284c7" /> {req.user_name}
                      </div>
                      {req.email && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', marginTop: '2px' }}>
                          <Mail size={13} color="#64748b" /> {req.email}
                        </div>
                      )}
                      {req.phone && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                          <span style={{ fontWeight: '700', color: '#0284c7', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Phone size={13} /> {req.phone}
                          </span>
                          {/* Nút mở WhatsApp chat */}
                          {cleanPhone && (
                            <a
                              href={`https://wa.me/${cleanPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                backgroundColor: '#25d366',
                                color: '#ffffff',
                                textDecoration: 'none',
                                fontSize: '11.5px',
                                fontWeight: '700'
                              }}
                            >
                              WhatsApp <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Kế hoạch thuê / hẹn ngày */}
                    <div>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                        Kế hoạch nhận nhà & Thời hạn
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0f172a', fontWeight: '600' }}>
                        <Calendar size={14} color="#0284c7" />
                        {req.move_in_date ? (
                          <span>Ngày hẹn / nhận: <strong>{new Date(req.move_in_date).toLocaleDateString('vi-VN')}</strong></span>
                        ) : (
                          <span style={{ color: '#64748b', fontStyle: 'italic' }}>Chưa cố định ngày</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', marginTop: '4px' }}>
                        <Clock size={14} color="#64748b" />
                        <span>Thời gian thuê dự kiến: <strong>{req.lease_months ? `${req.lease_months} tháng` : 'Thỏa thuận'}</strong></span>
                      </div>
                    </div>

                    {/* Nội dung lời nhắn của khách */}
                    <div style={{ gridColumn: 'span 2' }}>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                        Nội dung lời nhắn từ khách
                      </div>
                      <div style={{
                        padding: '8px 12px',
                        backgroundColor: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        color: '#1e293b',
                        fontStyle: req.message ? 'normal' : 'italic',
                        whiteSpace: 'pre-line'
                      }}>
                        "{req.message || 'Khách không để lại lời nhắn thêm.'}"
                      </div>
                    </div>

                    {/* Ghi chú phản hồi của chủ nhà nếu có */}
                    {req.provider_note && (
                      <div style={{ gridColumn: 'span 2', marginTop: '4px' }}>
                        <div style={{ color: '#0369a1', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '2px' }}>
                          Ghi chú trao đổi của bạn:
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#334155', backgroundColor: '#e0f2fe', padding: '6px 10px', borderRadius: '6px' }}>
                          ✓ {req.provider_note}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. MODAL PHẢN HỒI & CẬP NHẬT TRẠNG THÁI */}
      {selectedRequest && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '24px',
            maxWidth: '500px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                Cập nhật phản hồi yêu cầu #{selectedRequest.id}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveResponse}>
              {/* Chọn trạng thái */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Trạng thái xử lý:
                </label>
                <select
                  value={responseStatus}
                  onChange={(e) => setResponseStatus(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    outline: 'none',
                    backgroundColor: '#ffffff'
                  }}
                >
                  <option value="new">⏳ Mới tiếp nhận (Chưa xử lý)</option>
                  <option value="responded">✓ Đã phản hồi (Đã gọi/nhắn tin WhatsApp)</option>
                  <option value="converted">🎉 Đã chốt thuê thành công (Đã ký hợp đồng)</option>
                </select>
              </div>

              {/* Nhập ghi chú trao đổi */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Ghi chú trao đổi & Thỏa thuận:
                </label>
                <textarea
                  rows="3"
                  placeholder="Ví dụ: Đã gửi video qua WhatsApp cho khách. Hẹn 10h sáng thứ Bảy đón khách tại sảnh căn hộ..."
                  value={responseNote}
                  onChange={(e) => setResponseNote(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    boxSizing: 'border-box',
                    outline: 'none',
                    resize: 'vertical'
                  }}
                />
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  style={{
                    padding: '9px 16px',
                    backgroundColor: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '13.5px',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingResponse}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 20px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    cursor: savingResponse ? 'not-allowed' : 'pointer'
                  }}
                >
                  {savingResponse ? 'Đang lưu...' : 'Lưu phản hồi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

