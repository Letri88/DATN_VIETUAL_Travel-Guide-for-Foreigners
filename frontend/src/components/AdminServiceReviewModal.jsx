import React, { useEffect, useState } from 'react';
import { 
  X, CheckCircle, XCircle, MapPin, Building2, Mail, Phone, ShieldCheck, Car, Home, Smartphone, Briefcase, 
  Compass, AlertTriangle, Check, FileText, RotateCcw, AlertOctagon, Edit3, UserCheck, Clock
} from 'lucide-react';
import TourRouteMap from './TourRouteMap';
import notify from '../utils/notify';

const SERVICE_TYPE_CONFIG = {
  tour: { label: 'Tour du lịch', color: '#0284c7', bg: '#e0f2fe', icon: Compass },
  vehicle: { label: 'Thuê xe di chuyển', color: '#ea580c', bg: '#ffedd5', icon: Car },
  house: { label: 'Bất động sản & Nhà ở', color: '#7c3aed', bg: '#f3e8ff', icon: Home },
  sim: { label: 'SIM & Viễn thông', color: '#059669', bg: '#d1fae5', icon: Smartphone },
  job: { label: 'Việc làm & Tuyển dụng', color: '#d97706', bg: '#fef3c7', icon: Briefcase },
};

// GỢI Ý LÝ DO TỪ CHỐI CHUYÊN BIỆT THEO TỪNG LOẠI HÌNH DỊCH VỤ
const SERVICE_REJECTION_SUGGESTIONS = {
  tour: [
    'Lộ trình các ngày chưa rõ ràng, thiếu toạ độ điểm dừng',
    'Thời gian khởi hành hoặc số lượng chỗ ngồi không hợp lý',
    'Mô tả lịch trình chưa chi tiết các hoạt động tham quan',
    'Hình ảnh danh lam thắng cảnh không đúng thực tế'
  ],
  vehicle: [
    'Hình ảnh xe bị mờ, không rõ biển số hoặc không đúng dòng xe đăng ký',
    'Chưa cung cấp đầy đủ dung tích động cơ hoặc loại hộp số',
    'Địa chỉ nhận / trả xe chưa cụ thể số nhà, tên đường',
    'Giá thuê xe theo ngày bất thường so với thị trường'
  ],
  house: [
    'Địa chỉ chi tiết của căn hộ / phòng chưa cụ thể',
    'Thiếu hình ảnh nội thất thực tế hoặc ảnh chụp không rõ ràng',
    'Thời hạn thuê tối thiểu hoặc tiền cọc chưa rõ ràng',
    'Diện tích m2 không khớp với ảnh chụp thực tế'
  ],
  sim: [
    'Chưa ghi rõ thời hạn sử dụng gói cước hoặc dung lượng data/ngày',
    'Chưa phân biệt rõ loại eSIM hay SIM vật lý',
    'Thiếu hướng dẫn kích hoạt SIM cho khách nước ngoài',
    'Giá cước SIM không khớp với nhà mạng công bố'
  ],
  job: [
    'Mức lương hoặc chế độ đãi ngộ chưa minh bạch',
    'Yêu cầu ngôn ngữ hoặc mô tả công việc chưa cụ thể',
    'Địa điểm làm việc hoặc hình thức làm việc không rõ ràng',
    'Thông tin doanh nghiệp tuyển dụng cần xác minh lại'
  ]
};

const UNPUBLISH_SUGGESTIONS = [
  'Nhận được phản ánh dịch vụ không đúng cam kết thực tế',
  'Dịch vụ tạm ngừng cung cấp / nhà xe đã hết xe',
  'Thông tin giấy tờ pháp lý cần xác minh lại',
  'Vi phạm quy chuẩn chất lượng của sàn du lịch Vietual'
];

export default function AdminServiceReviewModal({
  isOpen,
  onClose,
  service,
  onApprove,
  onReject,
  actionLoading
}) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    setActiveImageIndex(0);
    setShowRejectForm(false);
    setRejectionReason(service?.rejection_reason || '');
  }, [service?.id, service?.rejection_reason, isOpen]);

  if (!isOpen || !service) return null;

  const typeConfig = SERVICE_TYPE_CONFIG[service.service_type] || {
    label: service.service_type,
    color: '#475569',
    bg: '#f1f5f9',
    icon: FileText
  };
  const TypeIcon = typeConfig.icon;

  const mediaFiles = service.media_files || [];
  const currentImage = mediaFiles[activeImageIndex]?.file_url || service.primary_image || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80';

  const formatPrice = (val) => {
    if (!val) return '0 ₫';
    return Number(val).toLocaleString('vi-VN') + ' ₫';
  };

  const getPriceUnit = () => {
    if (service.service_type === 'vehicle') return '/ ngày';
    if (service.service_type === 'house') return '/ tháng';
    if (service.service_type === 'job') return 'lương / tháng';
    return '/ dịch vụ';
  };

  const handleConfirmReject = () => {
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      notify.warning(
        'Vui lòng nhập lý do cụ thể',
        'Lý do từ chối hoặc gỡ bài cần tối thiểu 5 ký tự để đối tác nắm rõ nội dung cần chỉnh sửa.'
      );
      return;
    }
    onReject(service.id, rejectionReason.trim());
    setShowRejectForm(false);
  };

  const extra = service.listing_detail?.extra_attributes || {};

  const isPublished = service.status === 'published';
  const isRejected = service.status === 'rejected';
  const isPending = service.status === 'pending_review';

  // Lấy danh sách gợi ý chuyên biệt
  const suggestions = isPublished 
    ? UNPUBLISH_SUGGESTIONS 
    : (SERVICE_REJECTION_SUGGESTIONS[service.service_type] || [
        'Hình ảnh mờ hoặc không đúng thực tế',
        'Thông số phương tiện / dịch vụ còn thiếu sót',
        'Giá niêm yết chưa phù hợp với quy chuẩn sàn',
        'Lộ trình và địa điểm chưa rõ ràng'
      ]);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '20px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '1050px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        overflow: 'hidden',
        animation: 'fadeIn 0.2s ease-out'
      }}>
        {/* MODAL HEADER */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#f8fafc'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '20px',
              backgroundColor: typeConfig.bg,
              color: typeConfig.color,
              fontSize: '12px',
              fontWeight: '700'
            }}>
              <TypeIcon size={14} />
              {typeConfig.label}
            </span>

            <span style={{
              padding: '4px 10px',
              borderRadius: '20px',
              fontSize: '12px',
              fontWeight: '600',
              backgroundColor: isPublished ? '#dcfce7' : (isRejected ? '#fee2e2' : '#fef3c7'),
              color: isPublished ? '#166534' : (isRejected ? '#991b1b' : '#92400e')
            }}>
              {isPublished ? '● Đã xuất bản' : (isRejected ? '● Bị từ chối' : '⏳ Chờ duyệt')}
            </span>

            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: '#0f172a' }}>
              Thẩm định nội dung: #{service.id} - {service.title}
            </h3>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#64748b',
              padding: '6px',
              borderRadius: '8px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <div style={{
          padding: '24px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px'
        }}>
          {/* NHẬT KÝ KIỂM DUYỆT (AUDIT LOG BANNER) */}
          {service.status !== 'pending' ? (
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12.5px',
              color: '#334155'
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserCheck size={18} color="#0284c7" />
                <span>
                  <strong>Nhật ký kiểm duyệt:</strong> Đã xử lý bởi Admin <strong style={{ color: '#0f172a' }}>{service.reviewed_by_name || service.reviewed_by_email || 'Quản trị viên'}</strong>
                </span>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748b', fontSize: '12px' }}>
                <Clock size={13} /> {service.reviewed_at ? new Date(service.reviewed_at).toLocaleString('vi-VN') : 'Dữ liệu trước đó'}
              </span>
            </div>
          ) : (
            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fef3c7',
              borderRadius: '10px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '12.5px',
              color: '#92400e'
            }}>
              <Clock size={16} color="#d97706" />
              <span><strong>Nhật ký kiểm duyệt:</strong> Dịch vụ đang trong trạng thái chờ duyệt (chưa có quản trị viên phê duyệt hoặc từ chối).</span>
            </div>
          )}

          {/* LÝ DO TỪ CHỐI CŨ (NẾU ĐANG BỊ TỪ CHỐI) */}
          {isRejected && service.rejection_reason && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '10px',
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px'
            }}>
              <AlertTriangle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ color: '#991b1b', fontSize: '13px', display: 'block', marginBottom: '2px' }}>
                  Lý do bị từ chối kiểm duyệt trước đó:
                </strong>
                <p style={{ margin: 0, fontSize: '13px', color: '#b91c1c' }}>
                  {service.rejection_reason}
                </p>
              </div>
            </div>
          )}

          {/* BANNER THÔNG BÁO NẾU ĐÃ XUẤT BẢN */}
          {isPublished && (
            <div style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '10px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '13px',
              color: '#166534',
              fontWeight: '600'
            }}>
              <CheckCircle size={18} color="#16a34a" />
              Dịch vụ này hiện đang được xuất bản công khai và hiển thị trực tiếp cho khách du lịch nước ngoài.
            </div>
          )}

          {/* KHỐI 1: THÔNG TIN NHÀ CUNG CẤP & ĐỊA ĐIỂM */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr',
            gap: '18px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Building2 size={16} color="#2563eb" />
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Nhà cung cấp (Provider)</span>
              </div>
              <div style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
                {service.provider_info?.business_name || service.provider_business_name}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '6px', fontSize: '12px', color: '#475569' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Mail size={13} color="#64748b" /> {service.provider_info?.email || service.provider_email || 'N/A'}
                </span>
                {service.provider_info?.phone_number && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Phone size={13} color="#64748b" /> {service.provider_info.phone_number}
                  </span>
                )}
                {service.provider_info?.bank_code && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <ShieldCheck size={13} color="#16a34a" /> {service.provider_info.bank_code} - {service.provider_info.bank_account_no} ({service.provider_info.bank_account_holder})
                  </span>
                )}
              </div>
            </div>

            <div style={{ borderLeft: '1px solid #e2e8f0', paddingLeft: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <MapPin size={16} color="#dc2626" />
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Khu vực & Giá niêm yết</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                <span style={{ fontSize: '20px', fontWeight: '800', color: '#0284c7' }}>
                  {formatPrice(service.price)}
                </span>
                <span style={{ fontSize: '13px', color: '#64748b' }}>{getPriceUnit()}</span>
              </div>
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#475569' }}>
                <strong>Khu vực:</strong> {service.region_name} | <strong>Danh mục:</strong> {service.category_name}
              </div>
            </div>
          </div>

          {/* KHỐI 2: ALBUM ẢNH DỊCH VỤ */}
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#334155', margin: '0 0 10px 0' }}>
              📸 Đa phương tiện ({mediaFiles.length} tệp)
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
              {/* Ảnh chính lớn */}
              <div style={{
                height: '280px',
                borderRadius: '10px',
                overflow: 'hidden',
                border: '1px solid #e2e8f0',
                backgroundColor: '#0f172a'
              }}>
                <img
                  src={currentImage}
                  alt={service.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>

              {/* Danh sách ảnh nhỏ thumbnails */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '8px',
                maxHeight: '280px',
                overflowY: 'auto'
              }}>
                {mediaFiles.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    onClick={() => setActiveImageIndex(idx)}
                    style={{
                      height: '86px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      border: activeImageIndex === idx ? '2px solid #2563eb' : '1px solid #cbd5e1',
                      opacity: activeImageIndex === idx ? 1 : 0.75,
                      transition: 'all 0.15s'
                    }}
                  >
                    <img
                      src={m.file_url}
                      alt={`Ảnh ${idx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* KHỐI 3: MÔ TẢ NỘI DUNG */}
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#334155', margin: '0 0 8px 0' }}>
              📝 Mô tả chi tiết dịch vụ
            </h4>
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '14px 18px',
              fontSize: '13px',
              color: '#334155',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap'
            }}>
              {service.description || 'Chưa có mô tả chi tiết.'}
            </div>
          </div>

          {/* KHỐI 4: ĐẶC THÙ RIÊNG THEO TỪNG LOẠI HÌNH */}
          
          {/* TOUR DU LỊCH: LỘ TRÌNH VÀ BẢN ĐỒ SỐ */}
          {service.service_type === 'tour' && service.tour_detail && (
            <div style={{ border: '1px solid #bae6fd', borderRadius: '12px', padding: '18px', backgroundColor: '#f0f9ff' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#0369a1', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Compass size={18} /> Bản đồ lộ trình & Lịch trình Tour
                </h4>
                <span style={{ fontSize: '12px', fontWeight: '600', color: '#0284c7' }}>
                  Số ghế tối đa: {service.tour_detail.max_seats_per_departure || 20} khách / chuyến
                </span>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <TourRouteMap itinerary={service.tour_detail.itinerary || []} tourTitle={service.title} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(service.tour_detail.itinerary || []).map((step, idx) => (
                  <div key={idx} style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    border: '1px solid #e0f2fe',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <span style={{
                      backgroundColor: '#0284c7',
                      color: '#fff',
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}>
                      Ngày {step.day || idx + 1}
                    </span>
                    <strong style={{ fontSize: '13px', color: '#0f172a' }}>{step.location_name}</strong>
                    {step.description && (
                      <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto' }}>
                        {step.description}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* THUÊ XE: THÔNG SỐ XE CHI TIẾT */}
          {service.service_type === 'vehicle' && (
            <div style={{ border: '1px solid #fed7aa', borderRadius: '12px', padding: '18px', backgroundColor: '#fff7ed' }}>
              <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#c2410c', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Car size={18} /> Thông số kỹ thuật & Tiện ích xe
              </h4>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '12px',
                marginBottom: '14px'
              }}>
                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Loại phương tiện</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.vehicle_type || 'N/A'}</div>
                </div>

                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Hãng & Dòng xe</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.brand_model || 'N/A'}</div>
                </div>

                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Dung tích động cơ</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.engine_capacity || 'N/A'}</div>
                </div>

                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Hộp số / Nhiên liệu</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.transmission || 'N/A'} - {extra.fuel_type || 'Xăng'}</div>
                </div>

                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Số chỗ ngồi</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.seats ? `${extra.seats} chỗ` : 'N/A'}</div>
                </div>

                <div style={{ backgroundColor: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ffedd5' }}>
                  <div style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>Địa chỉ nhận / trả xe</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{extra.detailed_address || 'Theo thỏa thuận'}</div>
                </div>
              </div>

              {/* Tiện ích đi kèm */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {extra.helmet_included && (
                  <span style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '12px', fontWeight: '600', padding: '4px 10px', borderRadius: '6px' }}>
                    ✓ Kèm mũ bảo hiểm
                  </span>
                )}
                {extra.phone_holder && (
                  <span style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '12px', fontWeight: '600', padding: '4px 10px', borderRadius: '6px' }}>
                    ✓ Có giá đỡ điện thoại xem Map
                  </span>
                )}
                {extra.delivery_supported && (
                  <span style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '12px', fontWeight: '600', padding: '4px 10px', borderRadius: '6px' }}>
                    ✓ Hỗ trợ giao xe tận nơi
                  </span>
                )}
              </div>
            </div>
          )}

          {/* NHÀ Ở, SIM, JOB */}
          {['house', 'sim', 'job'].includes(service.service_type) && (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px', backgroundColor: '#f8fafc' }}>
              <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#334155', margin: '0 0 12px 0' }}>
                Thông số bổ sung của dịch vụ
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                {extra.detailed_address && (
                  <div style={{ backgroundColor: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Địa chỉ chi tiết</div>
                    <div style={{ fontSize: '13px', fontWeight: '600' }}>{extra.detailed_address}</div>
                  </div>
                )}
                {extra.property_type && (
                  <div style={{ backgroundColor: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Loại bất động sản</div>
                    <div style={{ fontSize: '13px', fontWeight: '600' }}>{extra.property_type}</div>
                  </div>
                )}
                {extra.job_position && (
                  <div style={{ backgroundColor: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Vị trí tuyển dụng</div>
                    <div style={{ fontSize: '13px', fontWeight: '600' }}>{extra.job_position}</div>
                  </div>
                )}
                {extra.sim_type && (
                  <div style={{ backgroundColor: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Định dạng SIM</div>
                    <div style={{ fontSize: '13px', fontWeight: '600' }}>{extra.sim_type} - {extra.carrier}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* POPUP NHẬP LÝ DO TỪ CHỐI / THU HỒI VỚI GỢI Ý CHUYÊN BIỆT */}
          {showRejectForm && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '2px solid #ef4444',
              borderRadius: '12px',
              padding: '18px',
              animation: 'fadeIn 0.15s ease-out'
            }}>
              <h4 style={{ margin: '0 0 8px 0', color: '#991b1b', fontSize: '14px', fontWeight: '700' }}>
                {isPublished 
                  ? '⚠️ Lý do thu hồi / gỡ bỏ bài đăng vi phạm (Bắt buộc tối thiểu 5 ký tự):'
                  : `Lý do từ chối bài đăng ${typeConfig.label} này (Bắt buộc tối thiểu 5 ký tự):`}
              </h4>
              <textarea
                rows={3}
                placeholder={isPublished 
                  ? "Nhập lý do cụ thể vì sao thu hồi bài đăng (VD: Nhận được phản ánh dịch vụ không đúng cam kết, vi phạm chính sách...)"
                  : `Nhập lý do chi tiết cho dịch vụ ${typeConfig.label}...`}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #f87171',
                  fontSize: '13px',
                  backgroundColor: '#fff',
                  boxSizing: 'border-box'
                }}
              />

              {/* Gợi ý lý do chuyên biệt theo loại hình dịch vụ */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                <span style={{ fontSize: '12px', color: '#7f1d1d', fontWeight: '600' }}>
                  Gợi ý chuyên biệt ({typeConfig.label}):
                </span>
                {suggestions.map((sug, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRejectionReason(sug)}
                    style={{
                      fontSize: '11px',
                      padding: '4px 10px',
                      backgroundColor: '#fee2e2',
                      border: '1px solid #fca5a5',
                      borderRadius: '6px',
                      color: '#991b1b',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    + {sug}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => setShowRejectForm(false)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    color: '#475569',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={actionLoading}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: actionLoading ? 'not-allowed' : 'pointer'
                  }}
                >
                  {actionLoading ? 'Đang xử lý...' : (isPublished ? 'Xác nhận Thu hồi bài' : 'Xác nhận Từ chối')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER ACTION BAR */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid #e2e8f0',
          backgroundColor: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '10px 18px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              color: '#475569',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            Đóng
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {isPublished && (
              <>
                <span style={{ fontSize: '13px', color: '#16a34a', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Check size={16} /> Đang hiển thị công khai
                </span>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setShowRejectForm(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    border: '1px solid #fecaca',
                    backgroundColor: '#fee2e2',
                    color: '#dc2626',
                    fontWeight: '700',
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <AlertOctagon size={16} />
                  Thu hồi / Gỡ bài vi phạm
                </button>
              </>
            )}

            {isPending && (
              <>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setShowRejectForm(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    border: '1px solid #fecaca',
                    backgroundColor: '#fee2e2',
                    color: '#dc2626',
                    fontWeight: '700',
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <XCircle size={16} />
                  Từ chối bài đăng
                </button>

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => onApprove(service.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#fff',
                    fontWeight: '700',
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 6px -1px rgba(22, 163, 74, 0.25)',
                    transition: 'all 0.15s'
                  }}
                >
                  <CheckCircle size={16} />
                  {actionLoading ? 'Đang lưu...' : 'Phê duyệt & Xuất bản'}
                </button>
              </>
            )}

            {isRejected && (
              <>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setShowRejectForm(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontWeight: '600',
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <Edit3 size={15} />
                  Chỉnh sửa lý do từ chối
                </button>

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => onApprove(service.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#fff',
                    fontWeight: '700',
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 6px -1px rgba(22, 163, 74, 0.25)',
                    transition: 'all 0.15s'
                  }}
                >
                  <RotateCcw size={16} />
                  {actionLoading ? 'Đang lưu...' : 'Xem xét lại & Xuất bản'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
