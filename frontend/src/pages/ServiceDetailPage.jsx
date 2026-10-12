import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  ArrowLeft, MapPin, Calendar, Users, CheckCircle2, ShieldCheck, 
  Clock, Share2, Tag, Compass, Home, Car, Smartphone, Briefcase, 
  MessageSquare, CreditCard, ChevronRight, RefreshCw, AlertCircle,
  Sparkles, Check
} from 'lucide-react';
import { toast } from 'sonner';
import { getPublicServiceDetail } from '../api/publicServices';
import { useAuth } from '../context/AuthContext';

const CATEGORY_CONFIG = {
  tour: { name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { name: 'Căn hộ & Nhà ở', icon: Home, color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
};

export default function ServiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();

  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Gallery Active Image
  const [activeImage, setActiveImage] = useState('');

  // Tour Booking State
  const [selectedDeparture, setSelectedDeparture] = useState(null);
  const [ticketQuantity, setTicketQuantity] = useState(1);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [contactMessage, setContactMessage] = useState('');

  useEffect(() => {
    let isMounted = true;
    async function loadDetail() {
      setLoading(true);
      setError(null);
      try {
        const data = await getPublicServiceDetail(id);
        if (isMounted) {
          setService(data);
          setActiveImage(data.primary_image || '');
          if (data.service_type === 'tour' && data.departures && data.departures.length > 0) {
            setSelectedDeparture(data.departures[0]);
          }
        }
      } catch (err) {
        console.error('Lỗi tải chi tiết dịch vụ:', err);
        if (isMounted) {
          setError('Dịch vụ không tồn tại hoặc chưa được xuất bản công khai.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadDetail();
    return () => { isMounted = false; };
  }, [id]);

  if (loading) {
    return (
      <div style={{ padding: '120px 20px', textAlign: 'center', backgroundColor: '#f8fafc', minHeight: '80vh' }}>
        <RefreshCw size={36} color="#0284c7" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
        <h3 style={{ margin: 0, fontSize: '18px', color: '#334155' }}>Đang tải thông tin chi tiết dịch vụ...</h3>
      </div>
    );
  }

  if (error || !service) {
    return (
      <div style={{ padding: '100px 20px', textAlign: 'center', backgroundColor: '#f8fafc', minHeight: '80vh' }}>
        <AlertCircle size={48} color="#dc2626" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ margin: '0 0 10px', fontSize: '20px', color: '#1e293b' }}>Không tìm thấy dịch vụ</h2>
        <p style={{ margin: '0 0 24px', fontSize: '14.5px', color: '#64748b' }}>{error}</p>
        <button
          type="button"
          onClick={() => navigate('/services')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 20px',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: '600',
            cursor: 'pointer'
          }}
        >
          <ArrowLeft size={16} /> Quay lại danh sách dịch vụ
        </button>
      </div>
    );
  }

  const typeConf = CATEGORY_CONFIG[service.service_type] || CATEGORY_CONFIG.tour;
  const TypeIcon = typeConf.icon;

  const handleBookTour = () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tiến hành đặt tour.');
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    if (!selectedDeparture) {
      toast.warning('Vui lòng chọn ngày khởi hành chuyến tour.');
      return;
    }
    toast.success(`Đã chọn đặt ${ticketQuantity} vé cho chuyến ngày ${selectedDeparture.departure_date}. Hệ thống sẽ điều hướng tới cổng xác nhận đơn.`);
  };

  const handleSendContact = (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để gửi yêu cầu liên hệ.');
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    if (!contactMessage.trim()) {
      toast.error('Vui lòng nhập nội dung lời nhắn cần tư vấn.');
      return;
    }
    toast.success('Yêu cầu liên hệ của bạn đã được gửi trực tiếp tới nhà cung cấp!');
    setIsContactModalOpen(false);
    setContactMessage('');
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh', padding: '30px 20px 80px' }}>
      <div className="container" style={{ maxWidth: '1180px', margin: '0 auto' }}>
        
        {/* BREADCRUMB & NÚT QUAY LẠI */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          fontSize: '13.5px',
          color: '#64748b'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/" style={{ color: '#64748b', textDecoration: 'none' }}>Trang chủ</Link>
            <ChevronRight size={14} />
            <Link to="/services" style={{ color: '#64748b', textDecoration: 'none' }}>Dịch vụ</Link>
            <ChevronRight size={14} />
            <span style={{ color: '#0284c7', fontWeight: '600' }}>{typeConf.name}</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/services')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: '600',
              color: '#334155',
              cursor: 'pointer'
            }}
          >
            <ArrowLeft size={15} /> Tất cả dịch vụ
          </button>
        </div>

        {/* TIÊU ĐỀ & TAGS HEADER */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '20px',
              backgroundColor: typeConf.bg,
              color: typeConf.color,
              fontSize: '12.5px',
              fontWeight: '700'
            }}>
              <TypeIcon size={15} /> {typeConf.name}
            </span>

            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 12px',
              borderRadius: '20px',
              backgroundColor: '#f1f5f9',
              color: '#475569',
              fontSize: '12.5px',
              fontWeight: '600'
            }}>
              <MapPin size={13} color="#0284c7" /> {service.region_name || 'Toàn quốc'}
            </span>

            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 10px',
              borderRadius: '20px',
              backgroundColor: '#dcfce7',
              color: '#166534',
              fontSize: '12px',
              fontWeight: '700'
            }}>
              <ShieldCheck size={14} /> Đã kiểm duyệt
            </span>
          </div>

          <h1 style={{
            margin: '0 0 10px',
            fontSize: '2rem',
            fontWeight: '800',
            color: '#0f172a',
            lineHeight: 1.3
          }}>
            {service.title}
          </h1>

          <div style={{ fontSize: '13px', color: '#64748b' }}>
            Cung cấp bởi: <strong style={{ color: '#0f172a' }}>{service.provider_business_name}</strong> • Ngày đăng: {new Date(service.created_at).toLocaleDateString('vi-VN')}
          </div>
        </div>

        {/* KHUNG MEDIA GALLERY */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
          marginBottom: '32px'
        }}>
          {/* Ảnh chính to */}
          <div style={{ height: '440px', backgroundColor: '#0f172a', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img
              src={activeImage || service.primary_image}
              alt={service.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          {/* Dải ảnh thumbnails nhỏ */}
          {service.media_files && service.media_files.length > 1 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '14px 18px',
              overflowX: 'auto',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #f1f5f9'
            }}>
              {service.media_files.map((m, idx) => (
                <img
                  key={m.id || idx}
                  src={m.file_url}
                  alt={`Thumbnail ${idx}`}
                  onClick={() => setActiveImage(m.file_url)}
                  style={{
                    width: '74px',
                    height: '56px',
                    borderRadius: '8px',
                    objectFit: 'cover',
                    cursor: 'pointer',
                    border: activeImage === m.file_url ? '2px solid #0284c7' : '1px solid #e2e8f0',
                    opacity: activeImage === m.file_url ? 1 : 0.75,
                    transition: 'all 0.15s ease'
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* 2 CỘT CHÍNH: NỘI DUNG CHI TIẾT (TRÁI) & KHUNG ĐẶT CHỖ (PHẢI) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 360px',
          gap: '32px',
          alignItems: 'start'
        }}>
          {/* CỘT TRÁI: NỘI DUNG CHI TIẾT */}
          <div>
            {/* 1. MÔ TẢ TỔNG QUAN */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '28px',
              border: '1px solid #e2e8f0',
              marginBottom: '28px'
            }}>
              <h2 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                Giới thiệu dịch vụ
              </h2>
              <div style={{
                fontSize: '15px',
                lineHeight: 1.7,
                color: '#334155',
                whiteSpace: 'pre-line'
              }}>
                {service.description || 'Chưa có mô tả chi tiết cho dịch vụ này.'}
              </div>
            </div>

            {/* 2. KHỐI TOUR: LỊCH TRÌNH VÀ LỊCH KHỞI HÀNH */}
            {service.service_type === 'tour' && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <h2 style={{ margin: '0 0 20px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Lịch trình chuyến đi (Itinerary)
                </h2>

                {service.itinerary && service.itinerary.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {service.itinerary.map((step, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '16px', position: 'relative' }}>
                        {/* Timeline Icon */}
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          backgroundColor: '#e0f2fe',
                          color: '#0284c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '800',
                          fontSize: '13px',
                          flexShrink: 0
                        }}>
                          {step.day || idx + 1}
                        </div>

                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: '0 0 6px', fontSize: '15.5px', fontWeight: '700', color: '#0f172a' }}>
                            {step.title || `Ngày ${idx + 1}`}
                          </h4>
                          <p style={{ margin: 0, fontSize: '14px', color: '#475569', lineHeight: 1.6 }}>
                            {step.desc || step.description || step.content}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '14px', color: '#64748b', fontStyle: 'italic' }}>
                    Nhà cung cấp sẽ tư vấn chi tiết lịch trình linh hoạt khi liên hệ.
                  </p>
                )}

                {/* BẢNG CHỌN NGÀY KHỞI HÀNH */}
                <h3 style={{ margin: '32px 0 16px', fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                  Lịch khởi hành sắp tới & Số chỗ còn trống
                </h3>

                {service.departures && service.departures.length > 0 ? (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                    gap: '12px'
                  }}>
                    {service.departures.map((dep) => {
                      const isSelected = selectedDeparture?.id === dep.id;
                      return (
                        <div
                          key={dep.id}
                          onClick={() => setSelectedDeparture(dep)}
                          style={{
                            padding: '12px 16px',
                            borderRadius: '10px',
                            border: isSelected ? '2px solid #0284c7' : '1px solid #cbd5e1',
                            backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', marginBottom: '4px' }}>
                            📅 {new Date(dep.departure_date).toLocaleDateString('vi-VN')}
                          </div>
                          <div style={{ fontSize: '12.5px', color: dep.seats_available > 0 ? '#166534' : '#dc2626', fontWeight: '600' }}>
                            {dep.seats_available > 0 ? `Còn ${dep.seats_available} chỗ` : 'Đã hết chỗ'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>
                    Hiện tại chưa có lịch khởi hành cố định. Vui lòng bấm liên hệ để yêu cầu ngày đi riêng.
                  </p>
                )}
              </div>
            )}

            {/* 3. KHỐI NHÀ Ở (HOUSE SPECS) */}
            {service.service_type === 'house' && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <h2 style={{ margin: '0 0 18px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Thông tin căn hộ & Tiện nghi
                </h2>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: '16px',
                  marginBottom: '20px'
                }}>
                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Diện tích sử dụng</div>
                    <div style={{ fontSize: '17px', fontWeight: '700', color: '#0f172a', marginTop: '4px' }}>
                      📐 {service.area_sqm ? `${service.area_sqm} m²` : 'Đang cập nhật'}
                    </div>
                  </div>
                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Hạn thuê tối thiểu</div>
                    <div style={{ fontSize: '17px', fontWeight: '700', color: '#0f172a', marginTop: '4px' }}>
                      ⏳ {service.min_lease_months ? `${service.min_lease_months} tháng` : 'Thỏa thuận'}
                    </div>
                  </div>
                </div>

                {service.extra_attributes && Object.keys(service.extra_attributes).length > 0 && (
                  <div>
                    <h4 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: '700', color: '#334155' }}>
                      Tiện ích bổ sung:
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {Object.entries(service.extra_attributes).map(([k, v]) => (
                        <span key={k} style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          backgroundColor: '#f1f5f9',
                          fontSize: '13px',
                          color: '#334155'
                        }}>
                          <Check size={14} color="#059669" />
                          <span>{k}: {String(v)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. KHỐI THUỘC TÍNH PHƯƠNG TIỆN, SIM, VIỆC LÀM */}
            {['vehicle', 'sim', 'job'].includes(service.service_type) && service.extra_attributes && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <h2 style={{ margin: '0 0 18px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Thông số & Điều kiện áp dụng
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '14px' }}>
                  {Object.entries(service.extra_attributes).map(([k, v]) => (
                    <div key={k} style={{ padding: '12px 16px', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'capitalize' }}>{k}</div>
                      <div style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', marginTop: '4px' }}>
                        {String(v)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* CỘT PHẢI: STICKY BOOKING / CONTACT CARD */}
          <div style={{ position: 'sticky', top: '100px' }}>
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 8px 30px rgba(0, 0, 0, 0.06)'
            }}>
              {/* GIÁ NIÊM YẾT */}
              <div style={{ marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', fontWeight: '700' }}>
                  Giá niêm yết chính thức
                </span>
                <div style={{ fontSize: '26px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {Number(service.price).toLocaleString('vi-VN')} ₫
                  <span style={{ fontSize: '14px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                    {service.service_type === 'tour' ? '/ khách' : (service.service_type === 'house' ? '/ tháng' : '')}
                  </span>
                </div>
              </div>

              {/* HỘP ĐỐI TÁC CUNG CẤP */}
              <div style={{
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '20px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', fontWeight: '700', marginBottom: '4px' }}>
                  Đơn vị cung cấp
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={16} color="#0284c7" />
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>{service.provider_business_name}</strong>
                </div>
              </div>

              {/* NÚT HÀNH ĐỘNG TÙY THEO LOẠI DỊCH VỤ */}
              {service.service_type === 'tour' ? (
                <div>
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                      Số lượng vé / người tham gia:
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={ticketQuantity}
                        onChange={(e) => setTicketQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        style={{
                          width: '80px',
                          padding: '10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '15px',
                          fontWeight: '700',
                          textAlign: 'center'
                        }}
                      />
                      <span style={{ fontSize: '13px', color: '#64748b' }}>vé người lớn</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleBookTour}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <CreditCard size={18} /> Đặt Tour ngay (VietQR)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsContactModalOpen(true)}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: '#0f172a',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontSize: '15px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.25)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <MessageSquare size={18} /> Gửi yêu cầu tư vấn / Liên hệ
                </button>
              )}

              {/* CAM KẾT SÀN */}
              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: '#64748b' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="#059669" /> Đảm bảo nội dung đã kiểm duyệt chính xác
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CreditCard size={14} color="#0284c7" /> Thanh toán liên ngân hàng chuẩn VietQR
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} color="#64748b" /> Phản hồi yêu cầu trong vòng 24 giờ
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MODAL LIÊN HỆ DÀNH CHO LISTING (HOUSE, VEHICLE, SIM, JOB) */}
        {isContactModalOpen && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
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
              padding: '28px',
              maxWidth: '500px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)'
            }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                Gửi yêu cầu liên hệ tới {service.provider_business_name}
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: '13.5px', color: '#64748b' }}>
                Để lại lời nhắn chi tiết về nhu cầu của bạn. Nhà cung cấp sẽ phản hồi lại bạn qua tài khoản hoặc thông tin liên hệ.
              </p>

              <form onSubmit={handleSendContact}>
                <textarea
                  rows="4"
                  placeholder="Ví dụ: Tôi muốn hỏi thêm về thủ tục thuê nhà / thời gian nhận xe / điều kiện làm việc..."
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                    marginBottom: '16px',
                    outline: 'none',
                    resize: 'vertical'
                  }}
                />

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(false)}
                    style={{
                      padding: '10px 18px',
                      backgroundColor: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '13.5px',
                      fontWeight: '600',
                      cursor: 'pointer'
                    }}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    style={{
                      padding: '10px 20px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Gửi yêu cầu ngay
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
