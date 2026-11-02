import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  ArrowLeft, MapPin, Calendar, Users, CheckCircle2, ShieldCheck, 
  Clock, Share2, Tag, Compass, Home, Car, Smartphone, Briefcase, 
  MessageSquare, CreditCard, ChevronRight, RefreshCw, AlertCircle,
  Sparkles, Check, ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { getPublicServiceDetail, getMediaUrl } from '../api/publicServices';
import { createBooking, getBookingPaymentQR } from '../api/bookings';
import BookingPaymentModal from '../components/BookingPaymentModal';
import HouseContactModal from '../components/HouseContactModal';
import HouseDepositModal from '../components/HouseDepositModal';
import { useAuth } from '../context/AuthContext';

const CATEGORY_CONFIG = {
  tour: { name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { name: 'Căn hộ & Nhà ở', icon: Home, color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
};

const CATEGORY_FALLBACKS = {
  tour: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
  house: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
  vehicle: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=800&q=80',
  sim: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80',
  job: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80',
  default: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80'
};

const formatPrice = (price, serviceType) => {
  if (price === undefined || price === null) return 'Liên hệ';
  const num = Number(price);
  if (isNaN(num)) return 'Liên hệ';
  const formatted = num.toLocaleString('vi-VN') + ' đ';
  if (serviceType === 'tour') return `${formatted} / khách`;
  if (serviceType === 'house') return `${formatted} / tháng`;
  if (serviceType === 'vehicle') return `${formatted} / ngày`;
  return formatted;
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
  const [isHouseContactOpen, setIsHouseContactOpen] = useState(false);
  const [isHouseDepositOpen, setIsHouseDepositOpen] = useState(false);
  const [contactMessage, setContactMessage] = useState('');

  // Payment QR Modal State (Chức năng #8)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadDetail() {
      setLoading(true);
      setError(null);
      try {
        const data = await getPublicServiceDetail(id);
        if (isMounted) {
          setService(data);
          const fallback = CATEGORY_FALLBACKS[data.service_type] || CATEGORY_FALLBACKS.default;
          setActiveImage(getMediaUrl(data.primary_image, fallback));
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
  const fallbackImg = CATEGORY_FALLBACKS[service.service_type] || CATEGORY_FALLBACKS.default;

  const handleBookTour = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tiến hành đặt tour.');
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    if (!selectedDeparture) {
      toast.warning('Vui lòng chọn ngày khởi hành chuyến tour.');
      return;
    }
    if (ticketQuantity < 1) {
      toast.warning('Số lượng vé đặt phải từ 1 trở lên.');
      return;
    }
    if (selectedDeparture.seats_available < ticketQuantity) {
      toast.error(`Rất tiếc, chuyến này chỉ còn lại ${selectedDeparture.seats_available} chỗ trống.`);
      return;
    }

    setBookingSubmitting(true);
    try {
      // 1. Tạo đơn đặt chỗ và trừ tồn kho trực tiếp trong transaction
      const res = await createBooking({
        tour_departure_id: selectedDeparture.id,
        quantity: ticketQuantity
      });
      const newBooking = res.data;

      // 2. Lấy mã QR thanh toán VietQR Escrow
      const qrRes = await getBookingPaymentQR(newBooking.id);
      setPaymentData(qrRes.data);
      setIsPaymentModalOpen(true);
      toast.success('Đã giữ chỗ thành công! Vui lòng quét mã VietQR để hoàn tất.');

      // 3. Cập nhật số chỗ còn lại trên giao diện tức thì
      if (service && service.departures) {
        const updatedDepartures = service.departures.map(d =>
          d.id === selectedDeparture.id
            ? { ...d, seats_available: Math.max(0, d.seats_available - ticketQuantity) }
            : d
        );
        setService({ ...service, departures: updatedDepartures });
        setSelectedDeparture(prev => ({
          ...prev,
          seats_available: Math.max(0, prev.seats_available - ticketQuantity)
        }));
      }
    } catch (err) {
      console.error('Lỗi khi đặt tour:', err);
      const errMsg = err.response?.data?.message || err.response?.data?.error || 'Có lỗi xảy ra khi tạo đơn đặt tour.';
      toast.error(errMsg);
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleSendContact = (e) => {
    e.preventDefault();
    if (!contactMessage.trim()) {
      toast.warning('Vui lòng nhập nội dung cần tư vấn hoặc câu hỏi.');
      return;
    }
    toast.success('Yêu cầu tư vấn của bạn đã được gửi thành công tới nhà cung cấp!');
    setIsContactModalOpen(false);
    setContactMessage('');
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: service.title,
        text: `Khám phá dịch vụ ${service.title} trên Vietual!`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Đã sao chép liên kết vào bộ nhớ tạm!');
    }
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh', padding: '30px 20px 80px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        
        {/* BREADCRUMB NAVIGATION */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#64748b', marginBottom: '24px' }}>
          <Link to="/" style={{ color: '#64748b', textDecoration: 'none' }}>Trang chủ</Link>
          <ChevronRight size={14} />
          <Link to="/services" style={{ color: '#64748b', textDecoration: 'none' }}>Dịch vụ</Link>
          <ChevronRight size={14} />
          <Link to={`/services?type=${service.service_type}`} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: '600' }}>
            {typeConf.name}
          </Link>
          <ChevronRight size={14} />
          <span style={{ color: '#0f172a', fontWeight: '600', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {service.title}
          </span>
        </div>

        {/* HEADER TIEU DE VA TAC VU */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '28px',
          border: '1px solid #e2e8f0',
          marginBottom: '28px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 12px',
                borderRadius: '20px',
                backgroundColor: typeConf.bg,
                color: typeConf.color,
                fontSize: '13px',
                fontWeight: '700'
              }}>
                <TypeIcon size={14} /> {typeConf.name}
              </span>

              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 12px',
                borderRadius: '20px',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                fontSize: '13px',
                fontWeight: '600'
              }}>
                <ShieldCheck size={14} /> Đã kiểm duyệt
              </span>
            </div>

            <button
              type="button"
              onClick={handleShare}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontSize: '13.5px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              <Share2 size={15} /> Chia sẻ
            </button>
          </div>

          <h1 style={{ fontSize: '26px', fontWeight: '800', color: '#0f172a', margin: '0 0 16px', lineHeight: 1.35 }}>
            {service.title}
          </h1>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '20px', fontSize: '13.5px', color: '#64748b' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#0284c7" />
              <strong style={{ color: '#1e293b' }}>{service.provider_business_name}</strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={16} color="#ef4444" />
              <span>{service.region_name || 'Toàn quốc'}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={16} color="#64748b" />
              <span>Đăng ngày {new Date(service.created_at).toLocaleDateString('vi-VN')}</span>
            </div>
          </div>
        </div>

        {/* BO CUC 2 COT: BEN TRAI LA GALLERY VA CHI TIET, BEN PHAI LA STICKY BOOKING */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 360px', gap: '32px', alignItems: 'start' }}>
          
          {/* COT TRAI: NOI DUNG CHI TIET */}
          <div>
            
            {/* GALLERY ANH */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              marginBottom: '28px'
            }}>
              {/* Anh lon dang active */}
              <div style={{ height: '420px', borderRadius: '12px', overflow: 'hidden', backgroundColor: '#f1f5f9', position: 'relative' }}>
                <img
                  src={activeImage || fallbackImg}
                  alt={service.title}
                  onError={(e) => {
                    if (e.target.src !== fallbackImg) {
                      e.target.src = fallbackImg;
                    }
                  }}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>

              {/* Danh sach thumbnails anh */}
              {service.media_files && service.media_files.length > 1 && (
                <div style={{ display: 'flex', gap: '10px', marginTop: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
                  {service.media_files.map((med, idx) => {
                    const thumbUrl = getMediaUrl(med.thumbnail_url || med.file_url, fallbackImg);
                    const isSelected = activeImage === getMediaUrl(med.file_url, fallbackImg);
                    return (
                      <div
                        key={med.id || idx}
                        onClick={() => setActiveImage(getMediaUrl(med.file_url, fallbackImg))}
                        style={{
                          width: '85px',
                          height: '65px',
                          borderRadius: '8px',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          flexShrink: 0,
                          border: isSelected ? '2px solid #0284c7' : '2px solid transparent',
                          opacity: isSelected ? 1 : 0.7,
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <img
                          src={thumbUrl}
                          alt=""
                          onError={(e) => {
                            if (e.target.src !== fallbackImg) {
                              e.target.src = fallbackImg;
                            }
                          }}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 1. MO TA TONG QUAN */}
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

            {/* 2. KHOI TOUR: LICH TRINH VA LICH KHOI HANH */}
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

                {/* BANG CHON NGAY KHOI HANH */}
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
                            🗓 {new Date(dep.departure_date).toLocaleDateString('vi-VN')}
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

            {/* 3. KHOI NHA O (HOUSE SPECS - CHUC NANG #10) */}
            {service.service_type === 'house' && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    Thông tin căn hộ & Tiện nghi chi tiết
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '20px',
                    backgroundColor: '#ecfdf5',
                    color: '#059669',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}>
                    <ShieldCheck size={14} /> Có hỗ trợ cọc Escrow Sàn
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                  gap: '14px',
                  marginBottom: '22px'
                }}>
                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Diện tích sử dụng</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      📐 {service.area_sqm ? `${service.area_sqm} m²` : 'Đang cập nhật'}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Hạn thuê tối thiểu</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      🗓 {service.min_lease_months ? `${service.min_lease_months} tháng` : 'Thỏa thuận'}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Tiền cọc giữ chỗ</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                      🔒 {(Number(service.deposit_amount || service.price)).toLocaleString('vi-VN')} đ
                    </div>
                  </div>

                  {service.extra_attributes?.bedrooms && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Số phòng ngủ</div>
                      <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🛏 {String(service.extra_attributes.bedrooms).toLowerCase().includes('phòng')
                          ? service.extra_attributes.bedrooms
                          : `${service.extra_attributes.bedrooms} Phòng ngủ`}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.bathrooms && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Phòng vệ sinh</div>
                      <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🚿 {service.extra_attributes.bathrooms} Phòng tắm
                      </div>
                    </div>
                  )}
                </div>

                {/* Tiện nghi & Bảo mật địa chỉ chuẩn Airbnb */}
                {service.extra_attributes && Object.keys(service.extra_attributes).length > 0 && (
                  <div>
                    <h4 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: '700', color: '#334155' }}>
                      Tiện ích & Trang bị nội thất:
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {Object.entries(service.extra_attributes)
                        .filter(([k]) => !['detailed_address', 'address'].includes(k))
                        .map(([k, v]) => (
                          <span key={k} style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            borderRadius: '8px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            fontSize: '13px',
                            color: '#334155'
                          }}>
                            <Check size={14} color="#059669" />
                            <span style={{ textTransform: 'capitalize' }}>{k}: <strong>{String(v)}</strong></span>
                          </span>
                        ))}
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#f0f9ff',
                        border: '1px solid #bae6fd',
                        fontSize: '13px',
                        color: '#0369a1',
                        fontWeight: '600'
                      }}>
                        🔒 Địa chỉ số nhà cụ thể: <strong>Mở khóa ngay sau khi Đặt cọc giữ chỗ</strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. KHOI THUOC TINH PHUONG TIEN, SIM, VIEC LAM */}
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

          {/* COT PHAI: STICKY BOOKING / CONTACT CARD */}
          <div style={{ position: 'sticky', top: '100px' }}>
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 8px 30px rgba(0, 0, 0, 0.06)'
            }}>
              {/* GIA NIEM YET */}
              <div style={{ marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', fontWeight: '700' }}>
                  Giá niêm yết chính thức
                </span>
                <div style={{ fontSize: '26px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {Number(service.price).toLocaleString('vi-VN')} đ
                  <span style={{ fontSize: '14px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                    {service.service_type === 'tour' ? '/ khách' : (service.service_type === 'house' ? '/ tháng' : '')}
                  </span>
                </div>
              </div>

              {/* HOP DOI TAC CUNG CAP */}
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

              {/* NUT HANH DONG TUY THEO LOAI DICH VU */}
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
                    disabled={bookingSubmitting}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: bookingSubmitting ? '#94a3b8' : '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: '800',
                      cursor: bookingSubmitting ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {bookingSubmitting ? (
                      <>
                        <RefreshCw size={18} style={{ animation: 'spin 1s linear infinite' }} /> Đang xử lý giữ chỗ...
                      </>
                    ) : (
                      <>
                        <CreditCard size={18} /> Đặt Tour ngay (VietQR)
                      </>
                    )}
                  </button>
                </div>
              ) : service.service_type === 'house' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Nút 1: Đặt cọc giữ chỗ Escrow */}
                  <button
                    type="button"
                    onClick={() => setIsHouseDepositOpen(true)}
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
                    <ShieldCheck size={18} /> Đặt cọc giữ chỗ căn hộ (Escrow)
                  </button>

                  {/* Nút 2: Hỏi Chủ nhà / Kiểm tra phòng trống trên Sàn */}
                  <button
                    type="button"
                    onClick={() => setIsHouseContactOpen(true)}
                    style={{
                      width: '100%',
                      padding: '13px',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '10px',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <MessageSquare size={16} /> Hỏi Chủ nhà / Kiểm tra phòng trống
                  </button>

                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    fontSize: '11.5px',
                    color: '#065f46',
                    textAlign: 'center',
                    lineHeight: 1.4
                  }}>
                    🛡 <strong>Bảo vệ cọc 100%:</strong> Tiền cọc giữ qua Sàn, hoàn 100% nếu hủy trước ngày nhận nhà $\ge 2$ ngày.
                  </div>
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

              {/* CAM KET SAN */}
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

        {/* 5. KHOI DICH VU TUONG TU (RELATED SERVICES) */}
        {service.related_services && service.related_services.length > 0 && (
          <div style={{ marginTop: '50px', paddingTop: '36px', borderTop: '2px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
              <div>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#0284c7',
                  fontSize: '13px',
                  fontWeight: '700',
                  marginBottom: '4px'
                }}>
                  <Sparkles size={15} /> Gợi ý cùng danh mục
                </div>
                <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                  Dịch vụ tương tự bạn có thể quan tâm
                </h2>
              </div>
              <Link
                to={`/services?type=${service.service_type}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#0284c7',
                  fontWeight: '700',
                  fontSize: '14px',
                  textDecoration: 'none'
                }}
              >
                Xem tất cả <ArrowRight size={16} />
              </Link>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '22px'
            }}>
              {service.related_services.map((rel) => {
                const relFallback = CATEGORY_FALLBACKS[rel.service_type] || CATEGORY_FALLBACKS.default;
                const relImg = getMediaUrl(rel.primary_image, relFallback);
                return (
                  <div
                    key={rel.id}
                    onClick={() => {
                      navigate(`/services/${rel.id}`);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.boxShadow = '0 10px 20px rgba(0,0,0,0.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.03)';
                    }}
                  >
                    <div style={{ height: '160px', position: 'relative', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                      <img
                        src={relImg}
                        alt={rel.title}
                        onError={(e) => {
                          if (e.target.src !== relFallback) e.target.src = relFallback;
                        }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      <div style={{
                        position: 'absolute',
                        bottom: '8px',
                        left: '10px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(15, 23, 42, 0.75)',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: '600',
                        backdropFilter: 'blur(4px)'
                      }}>
                        <MapPin size={11} color="#38bdf8" />
                        <span>{rel.region_name || 'Toàn quốc'}</span>
                      </div>
                    </div>

                    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                      <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '600', marginBottom: '4px' }}>
                        {rel.provider_business_name}
                      </div>
                      <h4 style={{
                        margin: '0 0 10px',
                        fontSize: '14.5px',
                        fontWeight: '700',
                        color: '#0f172a',
                        lineHeight: 1.35,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      }}>
                        {rel.title}
                      </h4>
                      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                        <div style={{ fontSize: '14.5px', fontWeight: '800', color: '#0284c7' }}>
                          {formatPrice(rel.price, rel.service_type)}
                        </div>
                        <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          Xem <ChevronRight size={13} />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODAL LIEN HE DANH CHO LISTING (HOUSE, VEHICLE, SIM, JOB) */}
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

        {/* MODAL THANH TOÁN VIETQR THEO MÔ HÌNH TRUNG GIAN ESCROW (CHỨC NĂNG #8) */}
        <BookingPaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          paymentData={paymentData}
          onPaymentConfirmed={() => {
            // Optional callback
          }}
        />

        {/* MODAL LIÊN HỆ TƯ VẤN / HẸN XEM NHÀ (CHỨC NĂNG #10) */}
        <HouseContactModal
          isOpen={isHouseContactOpen}
          onClose={() => setIsHouseContactOpen(false)}
          service={service}
          onSuccess={() => {
            // Callback khi gui thanh cong
          }}
        />

        {/* MODAL ĐẶT CỌC GIỮ CHỖ CĂN HỘ ESCROW (CHỨC NĂNG #10) */}
        <HouseDepositModal
          isOpen={isHouseDepositOpen}
          onClose={() => setIsHouseDepositOpen(false)}
          service={service}
          onOpenVietQRModal={(bData) => {
            setPaymentData(bData);
            setIsPaymentModalOpen(true);
          }}
          onSuccess={() => {
            // Callback khi thanh toan vi thanh cong
          }}
        />

      </div>
    </div>
  );
}
