import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, Calendar, Phone, Mail, Clock, CheckCircle2, 
  Search, RefreshCw, X, Send, User, Lock, Unlock, ShieldCheck,
  FileText, Briefcase, ExternalLink
} from 'lucide-react';
import { toast } from 'sonner';
import { getProviderContactRequests, updateProviderContactRequest } from '../api/bookings';

export default function ProviderContactManagement({ hasHouse = true, hasTour = false }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage] = useState(1);

  // Filters
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'new' | 'responded' | 'converted'
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State for responding
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [responseStatus, setResponseStatus] = useState('responded');
  const [responseNote, setResponseNote] = useState('');
  const [savingResponse, setSavingResponse] = useState(false);

  const activeReplyType = selectedRequest?.service_type || (hasHouse ? 'house' : hasTour ? 'tour' : 'other');
  const isJobReq = selectedRequest?.request_type === 'job_application' || selectedRequest?.service_type === 'job';
  const quickHostReplies =
    isJobReq
      ? [
          'Chào bạn, chúng tôi đã xem hồ sơ năng lực của bạn và rất ấn tượng. Bộ phận Tuyển dụng muốn mời bạn tham gia phỏng vấn online qua Google Meet.',
          'Chào bạn, công ty chúng tôi có chính sách hỗ trợ 100% Giấy phép lao động (Work Permit) và Thẻ tạm trú (TRC) 2 năm cho ứng viên ngoại quốc.',
          'Cảm ơn bạn đã ứng tuyển vào vị trí này. Chúng tôi đã nhận được CV và sẽ gửi email phản hồi chi tiết về quy trình tuyển dụng trong vòng 48h tới.'
        ]
      : activeReplyType === 'house'
      ? [
          'Chào bạn, căn hộ hiện vẫn còn trống vào ngày bạn chọn. Bạn có thể bấm Đặt cọc giữ chỗ ngay trên Vietual để khóa lịch phòng nhé!',
          'Chúng tôi hỗ trợ đầy đủ thủ tục đăng ký tạm trú (Temporary Residence) cho người nước ngoài và hợp đồng song ngữ.',
          'Giá thuê đã bao gồm phí quản lý tòa nhà và internet tốc độ cao. Điện nước tính theo giá nhà nước.'
        ]
      : activeReplyType === 'tour'
      ? [
          'Chào bạn, Tour hiện vẫn còn chỗ trống và sẵn sàng phục vụ vào ngày bạn chọn. Bạn có thể bấm Đặt Tour ngay trên Vietual để giữ vé nhé!',
          'Chúng tôi có xe đón tận nơi tại khách sạn trung tâm và hỗ trợ thực đơn ăn chay (Vegetarian/Halal) theo yêu cầu của quý khách.',
          'Chúng tôi đã mở thêm lịch khởi hành theo ngày bạn yêu cầu trên hệ thống. Vui lòng vào trang chi tiết Tour để đặt vé!'
        ]
      : [
          'Chào bạn, dịch vụ hiện sẵn sàng phục vụ theo yêu cầu của bạn. Vui lòng xác nhận trên hệ thống để chúng tôi hỗ trợ ngay!',
          'Chúng tôi đã nhận được thông tin và sẵn sàng cung cấp dịch vụ theo đúng tiêu chuẩn cam kết trên Sàn.'
        ];

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        page_size: 25
      };
      if (statusFilter) params.status = statusFilter;

      const res = await getProviderContactRequests(params);
      if (res?.data) {
        setRequests(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách yêu cầu liên hệ:', err);
      toast.error('Không thể tải danh sách khách hỏi dịch vụ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [statusFilter, currentPage]);

  const handleOpenRespondModal = (req) => {
    setSelectedRequest(req);
    setResponseStatus(req.status === 'new' ? 'responded' : req.status);
    setResponseNote(req.provider_note || '');
  };

  const handleSaveResponse = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;
    if (!responseNote.trim()) {
      toast.warning('Vui lòng nhập nội dung phản hồi gửi tới khách hàng.');
      return;
    }

    setSavingResponse(true);
    try {
      await updateProviderContactRequest(selectedRequest.id, {
        status: responseStatus,
        provider_note: responseNote.trim()
      });

      toast.success('Đã gửi phản hồi tới Hộp thư & Chuông thông báo của khách hàng!');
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
              Câu hỏi mới (Chờ trả lời)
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
              Đã phản hồi & Duyệt phòng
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
              Đã đặt cọc / Chốt trên Sàn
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
          <div style={{ position: 'relative', minWidth: '240px', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Tìm theo tên khách, tên căn hộ/dịch vụ, nội dung câu hỏi..."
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

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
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
            <option value="new">⏳ Câu hỏi / Hồ sơ mới</option>
            <option value="responded">✓ Đã phản hồi & Duyệt</option>
            <option value="converted">🎉 Đã đặt cọc / Tuyển dụng</option>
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
            Đang tải hộp thư hỏi đáp khách hàng...
          </div>
        ) : filteredRequests.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <MessageSquare size={44} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
            <h4 style={{ margin: '0 0 6px', fontSize: '16px', color: '#1e293b' }}>Chưa có câu hỏi nào từ khách hàng</h4>
            <p style={{ margin: 0, fontSize: '13.5px' }}>Khi khách nước ngoài gửi câu hỏi kiểm tra phòng trống hoặc tư vấn dịch vụ, yêu cầu sẽ hiển thị tại đây.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {filteredRequests.map((req) => {
              const isNew = req.status === 'new';
              const isResponded = req.status === 'responded';
              const isUnlocked = !!req.is_contact_unlocked;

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
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      {req.request_type === 'job_application' ? (
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '20px',
                          fontSize: '12px',
                          fontWeight: '700',
                          backgroundColor: '#eff6ff',
                          color: '#2563eb',
                          border: '1px solid #bfdbfe'
                        }}>
                          📄 Hồ sơ ứng tuyển Expat
                        </span>
                      ) : (
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '20px',
                          fontSize: '12px',
                          fontWeight: '700',
                          backgroundColor: '#f3e8ff',
                          color: '#7c3aed',
                          border: '1px solid #ddd6fe'
                        }}>
                          💬 Hỏi đáp trên Sàn
                        </span>
                      )}

                      <strong style={{ fontSize: '15px', color: '#0f172a' }}>
                        #{req.id} • {req.service_title}
                      </strong>
                    </div>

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
                        {isNew
                          ? (req.request_type === 'job_application' ? '⏳ Chờ xem xét CV' : '⏳ Chờ phản hồi')
                          : isResponded
                          ? req.request_type === 'job_application'
                            ? '✓ Đã phản hồi ứng viên'
                            : req.service_type === 'house'
                            ? '✓ Đã phản hồi & Duyệt phòng'
                            : '✓ Đã phản hồi tư vấn'
                          : req.request_type === 'job_application'
                          ? '🎉 Đã chốt tuyển dụng'
                          : req.service_type === 'tour'
                          ? '🎉 Đã đặt Tour trên Sàn'
                          : '🎉 Đã đặt cọc trên Sàn'}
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
                        <Send size={13} />{' '}
                        {req.provider_note
                          ? 'Cập nhật phản hồi'
                          : req.request_type === 'job_application'
                          ? 'Mời phỏng vấn / Trả lời'
                          : req.service_type === 'house'
                          ? 'Trả lời & Duyệt phòng'
                          : 'Trả lời & Tư vấn'}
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
                    {/* Thông tin khách hàng (Có khóa bảo mật chống giao dịch ngoài sàn) */}
                    <div>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {req.request_type === 'job_application' ? 'Ứng viên nộp hồ sơ' : 'Khách hàng gửi câu hỏi'}
                        {isUnlocked ? (
                          <span style={{ color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Unlock size={11} /> (Đã mở khóa)
                          </span>
                        ) : (
                          <span style={{ color: '#d97706', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Lock size={11} /> (Bảo mật Sàn)
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#0f172a' }}>
                        <User size={14} color="#0284c7" /> {req.user_name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', marginTop: '3px', fontSize: '12px' }}>
                        <Mail size={12} color="#64748b" /> {req.email}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: isUnlocked ? '#0284c7' : '#64748b', marginTop: '3px', fontSize: '12px', fontWeight: isUnlocked ? '700' : '500' }}>
                        <Phone size={12} /> {req.phone}
                      </div>
                      {!isUnlocked && (
                        <div style={{ marginTop: '4px', fontSize: '11px', color: '#b45309', fontStyle: 'italic' }}>
                          🔒 SĐT & Email đầy đủ sẽ tự động mở khóa khi khách hoàn tất Đặt chỗ / Đặt cọc trên Sàn.
                        </div>
                      )}
                    </div>

                    {/* Kế hoạch thuê / hẹn ngày */}
                    <div>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                        {req.request_type === 'job_application'
                          ? 'Ngày sẵn sàng nhận việc'
                          : req.service_type === 'tour'
                          ? 'Ngày khởi hành yêu cầu'
                          : req.service_type === 'house'
                          ? 'Kế hoạch nhận nhà & Thời hạn'
                          : 'Thời gian dự kiến sử dụng'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0f172a', fontWeight: '600' }}>
                        <Calendar size={14} color="#0284c7" />
                        {req.move_in_date ? (
                          <span>
                            {req.request_type === 'job_application' ? 'Bắt đầu từ:' : req.service_type === 'tour' ? 'Ngày dự kiến khởi hành:' : 'Ngày dự kiến:'}{' '}
                            <strong>{new Date(req.move_in_date).toLocaleDateString('vi-VN')}</strong>
                          </span>
                        ) : (
                          <span style={{ color: '#64748b', fontStyle: 'italic' }}>
                            {req.request_type === 'job_application' ? 'Sẵn sàng nhận việc ngay' : 'Chưa cố định ngày'}
                          </span>
                        )}
                      </div>
                      {req.service_type === 'house' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', marginTop: '4px' }}>
                          <Clock size={14} color="#64748b" />
                          <span>Thời gian thuê dự kiến: <strong>{req.lease_months ? `${req.lease_months} tháng` : 'Thỏa thuận'}</strong></span>
                        </div>
                      )}
                    </div>

                    {/* Nội dung lời nhắn của khách */}
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ color: '#64748b', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                        {req.request_type === 'job_application' ? 'Hồ sơ năng lực & Thư giới thiệu (CV & Cover Letter):' : 'Câu hỏi từ khách hàng:'}
                      </div>
                      <div style={{
                        padding: '8px 12px',
                        backgroundColor: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        color: '#1e293b',
                        whiteSpace: 'pre-line'
                      }}>
                        &ldquo;{req.message || 'Khách không để lại lời nhắn thêm.'}&rdquo;
                      </div>

                      {/* Trích xuất liên kết CV trực tiếp nếu có trong hồ sơ ứng tuyển */}
                      {(() => {
                        const msg = req.message || '';
                        const cvMatch = msg.match(/(https?:\/\/[^\s]+|(?:\/media\/cvs\/[^\s]+))/i);
                        if (!cvMatch) return null;
                        const fileLink = cvMatch[1];
                        return (
                          <div style={{ marginTop: '8px' }}>
                            <a
                              href={fileLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 14px',
                                borderRadius: '6px',
                                backgroundColor: '#2563eb',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: '700',
                                textDecoration: 'none',
                                boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)'
                              }}
                            >
                              <ExternalLink size={13} /> 📥 Xem / Tải Tệp CV Ứng Viên ↗
                            </a>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Ghi chú phản hồi của chủ nhà nếu có */}
                    {req.provider_note && (
                      <div style={{ gridColumn: '1 / -1', marginTop: '4px' }}>
                        <div style={{ color: '#0369a1', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                          Phản hồi của bạn đã gửi cho khách:
                        </div>
                        <div style={{ fontSize: '13px', color: '#064e3b', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px 12px', borderRadius: '6px', whiteSpace: 'pre-line' }}>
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

      {/* 4. MODAL PHẢN HỒI & DUYỆT TRƯỚC (PRE-APPROVE) */}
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
            maxWidth: '540px',
            width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                {selectedRequest.request_type === 'job_application'
                  ? `Phản hồi hồ sơ ứng viên #${selectedRequest.id}`
                  : selectedRequest.service_type === 'house'
                  ? `Phản hồi khách hàng & Duyệt phòng #${selectedRequest.id}`
                  : `Phản hồi tư vấn khách hàng #${selectedRequest.id}`}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            {selectedRequest.request_type === 'job_application' ? (
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                fontSize: '12px',
                color: '#1e40af',
                marginBottom: '14px',
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start'
              }}>
                <ShieldCheck size={16} color="#2563eb" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>Hồ sơ tuyển dụng minh bạch:</strong> Thông tin SĐT/Email và CV của ứng viên đã được mở khóa tự động để bạn liên hệ phỏng vấn. Bạn có thể gửi phản hồi trực tiếp tại đây qua hệ thống thông báo Vietual.
                </span>
              </div>
            ) : (
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: '12px',
                color: '#92400e',
                marginBottom: '14px',
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start'
              }}>
                <ShieldCheck size={16} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>Quy định Bảo vệ Giao dịch Sàn:</strong> Không chèn Số điện thoại, Email, Zalo hoặc WhatsApp vào nội dung phản hồi. Khi khách bấm <strong>Đặt cọc giữ chỗ</strong>, hệ thống sẽ tự động mở khóa thông tin liên hệ cho cả 2 bên.
                </span>
              </div>
            )}

            <form onSubmit={handleSaveResponse}>
              <div style={{ marginBottom: '14px' }}>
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
                  <option value="responded">
                    {selectedRequest.request_type === 'job_application'
                      ? '✅ Xác nhận hồ sơ hợp lệ & Gửi lời mời phỏng vấn'
                      : selectedRequest.service_type === 'house'
                      ? '✅ Xác nhận còn phòng & Gửi phản hồi (Pre-Approve)'
                      : '✅ Xác nhận sẵn sàng phục vụ & Gửi phản hồi'}
                  </option>
                  <option value="new">⏳ Đang kiểm tra thêm (Chưa duyệt)</option>
                  <option value="converted">
                    {selectedRequest.request_type === 'job_application'
                      ? '🎉 Đã phỏng vấn & Tuyển dụng thành công'
                      : selectedRequest.service_type === 'tour'
                      ? '🎉 Đã chốt Đặt Tour thành công'
                      : '🎉 Đã chốt thuê / Đặt cọc thành công'}
                  </option>
                </select>
              </div>

              {/* Mẫu câu trả lời nhanh cho Chủ nhà */}
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px' }}>
                  Mẫu câu trả lời nhanh (Bấm để chèn):
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {quickHostReplies.map((tpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setResponseNote((prev) => (prev ? `${prev}\n${tpl}` : tpl))}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        fontSize: '11.5px',
                        color: '#334155',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      + {tpl}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Nội dung phản hồi gửi Khách hàng *
                </label>
                <textarea
                  rows="4"
                  placeholder="Nhập câu trả lời chi tiết cho khách hàng (Khách sẽ nhận được thông báo ngay trên Chuông thông báo & Hộp thư)..."
                  value={responseNote}
                  onChange={(e) => setResponseNote(e.target.value)}
                  required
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
                  <Send size={14} />
                  {savingResponse ? 'Đang gửi...' : 'Gửi phản hồi cho Khách'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
