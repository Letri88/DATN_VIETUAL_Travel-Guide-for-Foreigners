import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, MapPin, CheckCircle2, ShieldCheck,
  Clock, Share2, Compass, Home, Car, Smartphone, Briefcase,
  MessageSquare, CreditCard, ChevronRight, RefreshCw, AlertCircle,
  Sparkles, Check, ArrowRight, Heart
} from 'lucide-react';
import { toast } from 'sonner';
import notify from '../utils/notify';
import { getPublicServiceDetail, getMediaUrl } from '../api/publicServices';
import { createBooking, createContactRequest } from '../api/bookings';
import VoucherApplyBox from '../components/VoucherApplyBox';
import BookingPaymentModal from '../components/BookingPaymentModal';
import HouseContactModal from '../components/HouseContactModal';
import HouseDepositModal from '../components/HouseDepositModal';
import VehicleRentalModal from '../components/VehicleRentalModal';
import SimPurchaseModal from '../components/SimPurchaseModal';
import JobApplicationModal from '../components/JobApplicationModal';
import TourRouteMap from '../components/TourRouteMap';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { splitTextParagraphs, useAutoTranslate } from '../hooks/useAutoTranslate';

const CATEGORY_CONFIG = {
  tour: { nameKey: 'hero.chip_tour', name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { nameKey: 'nav.services_house', name: 'Căn hộ & Nhà ở', icon: Home, color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { nameKey: 'nav.services_vehicle', name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { nameKey: 'nav.services_sim', name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { nameKey: 'nav.services_job', name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
};

const CATEGORY_FALLBACKS = {
  tour: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
  house: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
  vehicle: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=800&q=80',
  sim: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80',
  job: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80',
  default: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80'
};

const formatPrice = (price, serviceType, t) => {
  if (price === undefined || price === null) return t ? t('common.contact_price', 'Liên hệ') : 'Liên hệ';
  const num = Number(price);
  if (isNaN(num)) return t ? t('common.contact_price', 'Liên hệ') : 'Liên hệ';
  const formatted = num.toLocaleString('vi-VN') + ' đ';
  if (serviceType === 'tour') return `${formatted} ${t ? t('common.per_guest', '/ khách') : '/ khách'}`;
  if (serviceType === 'house') return `${formatted} ${t ? t('common.per_month', '/ tháng') : '/ tháng'}`;
  if (serviceType === 'vehicle') return `${formatted} ${t ? t('common.per_day', '/ ngày') : '/ ngày'}`;
  if (serviceType === 'sim') return `${formatted} ${t ? t('service_detail.per_package', '/ gói') : '/ gói'}`;
  if (serviceType === 'job') return `${formatted} ${t ? t('common.per_month', '/ tháng') : '/ tháng'}`;
  return formatted;
};

export default function ServiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const { isServiceSaved, toggleWishlist } = useWishlist();
  const dateLocale = i18n.language === 'vi' ? 'vi-VN' : i18n.language === 'ja' ? 'ja-JP' : i18n.language === 'ko' ? 'ko-KR' : i18n.language === 'ru' ? 'ru-RU' : i18n.language === 'zh' ? 'zh-CN' : 'en-US';

  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const serviceDynamicTexts = service
    ? [
      service.title,
      ...splitTextParagraphs(service.description),
      service.refund_policy,
      service.meeting_point_address,
      service.tour_category,
      service.duration_display,
      ...(Array.isArray(service.itinerary)
        ? service.itinerary.flatMap((s) => [
          s.title,
          ...splitTextParagraphs(s.desc || s.description || s.content),
          s.location_name,
        ])
        : []),
      ...(Array.isArray(service.reviews)
        ? service.reviews.flatMap((r) => [r.comment, r.provider_reply])
        : []),
      ...(Array.isArray(service.related_services)
        ? service.related_services.flatMap((rel) => [rel.title, rel.region_name])
        : []),
      ...Object.values(service.extra_attributes || {}).flatMap((v) => {
        if (typeof v === 'string') return splitTextParagraphs(v);
        if (Array.isArray(v)) return v.filter((x) => typeof x === 'string');
        return [];
      }),
    ]
    : [];

  const { tr, trLong, isTranslating } = useAutoTranslate(
    serviceDynamicTexts,
    service ? [service.region_name, service.provider_business_name] : []
  );

  // Gallery Active Image
  const [activeImage, setActiveImage] = useState('');

  // Tour Booking State
  const [selectedDeparture, setSelectedDeparture] = useState(null);
  const [ticketQuantity, setTicketQuantity] = useState(1);
  const [adultQuantity, setAdultQuantity] = useState(1);
  const [childQuantity, setChildQuantity] = useState(0);
  const [freeChildQuantity, setFreeChildQuantity] = useState(0);
  const [customerPickupAddress, setCustomerPickupAddress] = useState('');
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isHouseContactOpen, setIsHouseContactOpen] = useState(false);
  const [isHouseDepositOpen, setIsHouseDepositOpen] = useState(false);
  const [isVehicleRentalOpen, setIsVehicleRentalOpen] = useState(false);
  const [isSimPurchaseOpen, setIsSimPurchaseOpen] = useState(false);
  const [isJobApplicationOpen, setIsJobApplicationOpen] = useState(false);
  const [contactMessage, setContactMessage] = useState('');
  const [contactPreferredDate, setContactPreferredDate] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);

  // Payment QR Modal State (Chức năng #8)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [appliedTourVoucher, setAppliedTourVoucher] = useState(null);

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
            const firstBookable =
              data.departures.find((d) => !d.is_past_cutoff && Number(d.seats_available) > 0) ||
              data.departures.find((d) => !d.is_past_cutoff) ||
              data.departures[0];
            setSelectedDeparture(firstBookable);
          } else {
            setSelectedDeparture(null);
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
        <h3 style={{ margin: 0, fontSize: '18px', color: '#334155' }}>{t('service_detail.loading', 'Đang tải thông tin chi tiết dịch vụ...')}</h3>
      </div>
    );
  }

  if (error || !service) {
    return (
      <div style={{ padding: '100px 20px', textAlign: 'center', backgroundColor: '#f8fafc', minHeight: '80vh' }}>
        <AlertCircle size={48} color="#dc2626" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ margin: '0 0 10px', fontSize: '20px', color: '#1e293b' }}>{t('service_detail.not_found_title', 'Không tìm thấy dịch vụ')}</h2>
        <p style={{ margin: '0 0 24px', fontSize: '14.5px', color: '#64748b' }}>{t('service_detail.not_found_desc', 'Dịch vụ không tồn tại hoặc chưa được xuất bản công khai.')}</p>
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
          <ArrowLeft size={16} /> {t('service_detail.back_to_list', 'Quay lại danh sách dịch vụ')}
        </button>
      </div>
    );
  }

  const typeConf = CATEGORY_CONFIG[service.service_type] || CATEGORY_CONFIG.tour;
  const typeLabel = t(typeConf.nameKey, typeConf.name);
  const TypeIcon = typeConf.icon;
  const fallbackImg = CATEGORY_FALLBACKS[service.service_type] || CATEGORY_FALLBACKS.default;

  const isDepPastCutoff = (dep) => {
    if (!dep) return false;
    if (dep.is_past_cutoff) return true;
    if (dep.cutoff_datetime) {
      return new Date() >= new Date(dep.cutoff_datetime);
    }
    return false;
  };

  const hasUpcomingDepartures =
    service.service_type === 'tour' &&
    Array.isArray(service.departures) &&
    service.departures.length > 0;
  const hasOpenDepartures =
    hasUpcomingDepartures &&
    service.departures.some((d) => !isDepPastCutoff(d));
  const hasAvailableTourSeats =
    hasUpcomingDepartures &&
    service.departures.some((d) => !isDepPastCutoff(d) && Number(d.seats_available) > 0);
  const isSelectedDepPastCutoff =
    Boolean(selectedDeparture) && isDepPastCutoff(selectedDeparture);
  const isSelectedDepSoldOut =
    Boolean(selectedDeparture) && Number(selectedDeparture.seats_available) <= 0;
  const isTourBookDisabled =
    bookingSubmitting || !hasUpcomingDepartures || !hasOpenDepartures || !hasAvailableTourSeats || isSelectedDepSoldOut || isSelectedDepPastCutoff;

  const handleBookTour = async () => {
    if (!hasUpcomingDepartures || !hasOpenDepartures || isSelectedDepPastCutoff) {
      notify.warning(
        'Đã qua giờ khóa đặt chỗ',
        `Hệ thống tự động khóa đặt chỗ trước ${selectedDeparture?.cutoff_hours || service.booking_cutoff_hours || 4} giờ so với giờ khởi hành để chuẩn bị xe & hướng dẫn viên. Vui lòng chọn ngày khởi hành tiếp theo.`
      );
      return;
    }
    if (!hasAvailableTourSeats) {
      notify.warning(
        'Tour hiện đã kín chỗ',
        'Tất cả các ngày khởi hành sắp tới đều đã hết chỗ trống. Vui lòng liên hệ đối tác để hỏi thêm lịch tăng cường.'
      );
      return;
    }
    if (!isAuthenticated) {
      notify.info('Vui lòng đăng nhập', 'Bạn cần đăng nhập tài khoản để tiến hành đặt giữ chỗ tour.');
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    if (!selectedDeparture) {
      notify.warning('Chưa chọn ngày khởi hành', 'Vui lòng chọn một ngày khởi hành trong mục Lịch khởi hành.');
      return;
    }
    const effectiveChildQty = service?.has_child_pricing ? childQuantity : 0;
    const totalSeats = adultQuantity + effectiveChildQty;
    if (totalSeats < 1) {
      notify.warning('Chưa chọn số lượng vé', 'Tổng số lượng vé tính phí phải từ 1 trở lên.');
      return;
    }
    if (selectedDeparture.seats_available < totalSeats) {
      notify.error(
        'Không đủ số chỗ trống',
        `Chuyến ngày ${new Date(selectedDeparture.departure_date).toLocaleDateString('vi-VN')} chỉ còn ${selectedDeparture.seats_available} chỗ (bạn đang chọn ${totalSeats} vé).`
      );
      return;
    }
    if (service.pickup_type === 'customer_location' && customerPickupAddress.trim().length < 5) {
      notify.warning(
        'Vui lòng nhập địa chỉ đón',
        'Tour này hỗ trợ đón khách tận nơi. Hãy nhập địa chỉ khách sạn / nhà riêng của bạn (tối thiểu 5 ký tự) để tài xế chỉ đường tới đón.'
      );
      return;
    }

    setBookingSubmitting(true);
    try {
      const res = await createBooking({
        tour_departure_id: selectedDeparture.id,
        quantity: totalSeats,
        adult_quantity: adultQuantity,
        child_quantity: effectiveChildQty,
        free_child_quantity: freeChildQuantity,
        customer_pickup_address: service.pickup_type === 'customer_location' ? customerPickupAddress.trim() : '',
        ...(appliedTourVoucher?.code ? { voucher_code: appliedTourVoucher.code } : {})
      });
      const newBooking = res.data;

      setPaymentData(newBooking);
      setIsPaymentModalOpen(true);
      toast.success('Đã giữ chỗ thành công (15 phút)! Vui lòng thanh toán qua Thẻ Visa / Mastercard.');

      // 3. Cập nhật số chỗ còn lại trên giao diện tức thì
      if (service && service.departures) {
        const updatedDepartures = service.departures.map(d =>
          d.id === selectedDeparture.id
            ? { ...d, seats_available: Math.max(0, d.seats_available - totalSeats) }
            : d
        );
        setService({ ...service, departures: updatedDepartures });
        setSelectedDeparture(prev => ({
          ...prev,
          seats_available: Math.max(0, prev.seats_available - totalSeats)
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

  const handleSendContact = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để gửi câu hỏi tư vấn trên Sàn.');
      navigate('/login', { state: { from: `/services/${id}` } });
      return;
    }
    if (!contactMessage.trim()) {
      toast.warning('Vui lòng nhập nội dung cần tư vấn hoặc câu hỏi.');
      return;
    }
    setContactSubmitting(true);
    try {
      await createContactRequest({
        service_id: service.id,
        request_type: 'inquiry',
        move_in_date: contactPreferredDate || null,
        message: contactMessage.trim()
      });
      toast.success('Đã gửi câu hỏi tới nhà cung cấp! Bạn sẽ nhận thông báo tại Chuông thông báo & Hộp thư Hỏi đáp.');
      setIsContactModalOpen(false);
      setContactMessage('');
      setContactPreferredDate('');
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.error || 'Không thể gửi câu hỏi lúc này. Vui lòng thử lại.';
      toast.error(errMsg);
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: service.title,
        text: `Khám phá dịch vụ ${service.title} trên Vietual!`,
        url: window.location.href,
      }).catch(() => { });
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
          <Link to="/" style={{ color: '#64748b', textDecoration: 'none' }}>{t('nav.home')}</Link>
          <ChevronRight size={14} />
          <Link to="/services" style={{ color: '#64748b', textDecoration: 'none' }}>{t('nav.services')}</Link>
          <ChevronRight size={14} />
          <Link to={`/services?type=${service.service_type}`} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: '600' }}>
            {typeLabel}
          </Link>
          <ChevronRight size={14} />
          <span style={{ color: '#0f172a', fontWeight: '600', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {tr(service.title)}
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
                <TypeIcon size={14} /> {typeLabel}
              </span>

              {service.service_type === 'tour' && service.tour_category && (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  fontSize: '13px',
                  fontWeight: '700',
                  border: '1px solid #bfdbfe'
                }}>
                  🏷️ {tr(service.tour_category)}
                </span>
              )}

              {service.service_type === 'tour' && service.duration_display && (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  backgroundColor: '#f0fdf4',
                  color: '#15803d',
                  fontSize: '13px',
                  fontWeight: '700',
                  border: '1px solid #bbf7d0'
                }}>
                  ⏱️ {tr(service.duration_display)}
                </span>
              )}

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
                <ShieldCheck size={14} /> {t('service_detail.verified_badge', 'Đã kiểm duyệt')}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => toggleWishlist('service', service.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: isServiceSaved(service.id) ? '1px solid #fecdd3' : '1px solid #cbd5e1',
                  backgroundColor: isServiceSaved(service.id) ? '#fff1f2' : '#ffffff',
                  color: isServiceSaved(service.id) ? '#e11d48' : '#475569',
                  fontSize: '13.5px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <Heart size={15} color="#e11d48" fill={isServiceSaved(service.id) ? '#e11d48' : 'none'} />
                {isServiceSaved(service.id) ? t('wishlist.saved_btn', 'Đã lưu') : t('wishlist.save_btn', 'Lưu')}
              </button>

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
                <Share2 size={15} /> {t('handbook.share', 'Chia sẻ')}
              </button>
            </div>
          </div>

          <h1 style={{ fontSize: '26px', fontWeight: '800', color: '#0f172a', margin: '0 0 16px', lineHeight: 1.35 }}>
            {tr(service.title)}
          </h1>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '20px', fontSize: '13.5px', color: '#64748b' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#0284c7" />
              <strong style={{ color: '#1e293b' }}>{service.provider_business_name}</strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={16} color="#ef4444" />
              <span>{service.region_name || t('service_detail.nationwide', 'Toàn quốc')}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={16} color="#64748b" />
              <span>{t('service_detail.posted_on', 'Đăng ngày')} {new Date(service.created_at).toLocaleDateString(dateLocale)}</span>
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
                {t('service_detail.overview_title', 'Giới thiệu dịch vụ')}
              </h2>
              <div style={{
                fontSize: '15px',
                lineHeight: 1.7,
                color: '#334155',
                whiteSpace: 'pre-line'
              }}>
                {trLong(service.description) || t('service_detail.no_description', 'Chưa có mô tả chi tiết cho dịch vụ này.')}
              </div>
              {isTranslating && (
                <div style={{ marginTop: '10px', fontSize: '12px', color: '#0284c7', fontWeight: 600 }}>
                  {t('common.translating', 'Đang chuyển ngữ...')}
                </div>
              )}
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
                  {t('service_detail.itinerary_title', 'Lịch trình chuyến đi (Itinerary)')}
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
                            {step.title ? tr(step.title) : `${t('service_detail.day_prefix', 'Ngày')} ${idx + 1}`}
                          </h4>
                          {step.location_name && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12.5px', fontWeight: 600, color: '#0284c7', marginBottom: '4px' }}>
                              <MapPin size={13} color="#e11d48" /> {tr(step.location_name)}
                            </div>
                          )}
                          <p style={{ margin: 0, fontSize: '14px', color: '#475569', lineHeight: 1.6 }}>
                            {trLong(step.desc || step.description || step.content)}
                          </p>
                        </div>
                      </div>
                    ))}

                    {/* BẢN ĐỒ LỘ TRÌNH TOUR TƯƠNG TÁC (GOOGLE MAPS HD) */}
                    <div style={{ marginTop: '8px' }}>
                      <TourRouteMap
                        itinerary={service.itinerary}
                        height="360px"
                        tr={tr}
                      />
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '14px', color: '#64748b', fontStyle: 'italic' }}>
                    {t('service_detail.itinerary_empty', 'Nhà cung cấp sẽ tư vấn chi tiết lịch trình linh hoạt khi liên hệ.')}
                  </p>
                )}

                {/* BANG CHON NGAY KHOI HANH */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', margin: '32px 0 14px' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                    {t('service_detail.departures_title', 'Lịch khởi hành sắp tới & Số chỗ còn trống')}
                  </h3>
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#b45309',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}>
                    🔒 {t('service_detail.cutoff_badge', { hours: service.booking_cutoff_hours || 4, defaultValue: `Tự động khóa đặt chỗ trước ${service.booking_cutoff_hours || 4} giờ trước giờ khởi hành` })}
                  </span>
                </div>

                {service.departures && service.departures.length > 0 ? (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: '12px'
                  }}>
                    {service.departures.map((dep) => {
                      const pastCutoff = isDepPastCutoff(dep);
                      const isSelected = selectedDeparture?.id === dep.id;
                      const depTimeStr = dep.departure_time ? String(dep.departure_time).slice(0, 5) : (service.default_departure_time || '08:00');
                      const cutoffLabel = dep.cutoff_datetime
                        ? new Date(dep.cutoff_datetime).toLocaleString(dateLocale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
                        : null;
                      return (
                        <div
                          key={dep.id}
                          onClick={() => {
                            if (pastCutoff) {
                              notify.warning(
                                t('service_detail.dep_closed_title', 'Chuyến này đã đóng đặt chỗ'),
                                t('service_detail.dep_closed_desc', { time: depTimeStr, date: new Date(dep.departure_date).toLocaleDateString(dateLocale), defaultValue: `Chuyến khởi hành ${depTimeStr} ngày ${new Date(dep.departure_date).toLocaleDateString(dateLocale)} đã qua giờ khóa đặt chỗ của hệ thống.` })
                              );
                              return;
                            }
                            setSelectedDeparture(dep);
                          }}
                          style={{
                            padding: '12px 16px',
                            borderRadius: '10px',
                            border: pastCutoff
                              ? '1px dashed #cbd5e1'
                              : (isSelected ? '2px solid #0284c7' : '1px solid #cbd5e1'),
                            backgroundColor: pastCutoff
                              ? '#f1f5f9'
                              : (isSelected ? '#f0f9ff' : '#ffffff'),
                            opacity: pastCutoff ? 0.72 : 1,
                            cursor: pastCutoff ? 'not-allowed' : 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ fontSize: '14px', fontWeight: '700', color: pastCutoff ? '#64748b' : '#0f172a', marginBottom: '4px' }}>
                            🗓 {new Date(dep.departure_date).toLocaleDateString(dateLocale)} • ⏰ {depTimeStr}
                          </div>
                          {pastCutoff ? (
                            <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: '700' }}>
                              🔒 {t('service_detail.dep_past_cutoff', 'Đã khóa đặt chỗ (Quá giờ chốt đoàn)')}
                            </div>
                          ) : (
                            <>
                              <div style={{ fontSize: '12.5px', color: dep.seats_available > 0 ? '#166534' : '#dc2626', fontWeight: '600' }}>
                                {dep.seats_available > 0
                                  ? t('service_detail.seats_left', { count: dep.seats_available, defaultValue: `Còn ${dep.seats_available} chỗ` })
                                  : t('service_detail.sold_out', 'Đã hết chỗ')}
                              </div>
                              {cutoffLabel && (
                                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                                  {t('service_detail.book_before', 'Hạn đặt vé: trước')} {cutoffLabel}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{
                    padding: '14px 16px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '10px',
                    color: '#92400e',
                    fontSize: '13.5px',
                    lineHeight: 1.55,
                    fontWeight: '600'
                  }}>
                    ⚠️ {t('service_detail.no_departures_notice', 'Các đợt khởi hành định kỳ của tour này đã qua ngày hoặc đối tác đang cập nhật lịch mới. Bạn có thể bấm "Yêu cầu ngày đi riêng" ở khung bên phải để đặt lịch theo nhu cầu.')}
                  </div>
                )}

                {/* CHÍNH SÁCH HỦY TOUR & HOÀN TIỀN MINH BẠCH */}
                <div style={{
                  marginTop: '28px',
                  padding: '20px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShieldCheck size={20} color="#059669" />
                      <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                        {t('service_detail.refund_policy_title', 'Chính sách hủy tour & Hoàn tiền minh bạch')}
                      </h4>
                    </div>
                    {service.cancellation_policy_tier && (
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        backgroundColor: service.cancellation_policy_tier === 'flexible' ? '#ecfdf5' : (service.cancellation_policy_tier === 'strict' ? '#fff7ed' : '#eff6ff'),
                        color: service.cancellation_policy_tier === 'flexible' ? '#059669' : (service.cancellation_policy_tier === 'strict' ? '#c2410c' : '#1d4ed8')
                      }}>
                        {service.cancellation_policy_tier === 'flexible'
                          ? t('service_detail.tier_flexible', 'Gói Linh hoạt (Hoàn 100% / 80%)')
                          : service.cancellation_policy_tier === 'strict'
                            ? t('service_detail.tier_strict', 'Gói Nghiêm ngặt (Hoàn 100% / 50%)')
                            : t('service_detail.tier_moderate', 'Gói Tiêu chuẩn (Hoàn 100% / 80%)')}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#475569', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                    {service.refund_policy
                      ? trLong(service.refund_policy)
                      : t('service_detail.default_refund_policy', 'Hoàn 100% nếu hủy trước 5 ngày khởi hành. Hoàn 80% nếu hủy trước 2-4 ngày. Không hoàn tiền nếu hủy dưới 48h trước giờ đi.')}
                  </p>
                </div>

                {/* KHỐI ĐÁNH GIÁ THỰC TẾ TỪ DU KHÁCH ĐÃ HOÀN TẤT CHUYẾN ĐI (CHỨC NĂNG #9) */}
                <div style={{
                  marginTop: '24px',
                  padding: '22px',
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                    <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                      ⭐ {t('service_detail.verified_reviews', 'Đánh giá xác thực từ du khách')} ({service.review_count || 0})
                    </h4>
                    {Number(service.review_count || 0) > 0 && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309', fontWeight: '800', fontSize: '13.5px' }}>
                        <span>★ {Number(service.avg_rating || 0).toFixed(1)} / 5.0</span>
                      </div>
                    )}
                  </div>

                  {Array.isArray(service.reviews) && service.reviews.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {service.reviews.map((rev) => (
                        <div key={rev.id} style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #f1f5f9' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                            <div>
                              <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{rev.user_name}</strong>
                              {rev.nationality && (
                                <span style={{ marginLeft: '8px', fontSize: '11.5px', color: '#64748b', fontWeight: '600' }}>
                                  ({rev.nationality})
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ color: '#f59e0b', fontWeight: '800', fontSize: '13px' }}>
                                {'★'.repeat(rev.rating)}{'☆'.repeat(Math.max(0, 5 - rev.rating))}
                              </span>
                              <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                                {rev.created_at ? new Date(rev.created_at).toLocaleDateString(dateLocale) : ''}
                              </span>
                            </div>
                          </div>
                          {rev.comment && (
                            <p style={{ margin: 0, fontSize: '13.2px', color: '#334155', lineHeight: 1.55 }}>
                              {trLong(rev.comment)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '13.5px', color: '#64748b' }}>
                      {t('service_detail.no_reviews', 'Chưa có đánh giá nào. Du khách sau khi hoàn thành chuyến đi sẽ có thể để lại đánh giá xác thực tại đây.')}
                    </p>
                  )}
                </div>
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
                    {t('service_detail.house_specs_title', 'Thông tin căn hộ & Tiện nghi chi tiết')}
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
                    <ShieldCheck size={14} /> {t('service_detail.house_escrow_badge', 'Có hỗ trợ cọc Escrow Sàn')}
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                  gap: '14px',
                  marginBottom: '22px'
                }}>
                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.house_area', 'Diện tích sử dụng')}</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      📐 {service.area_sqm ? `${service.area_sqm} m²` : t('service_detail.updating', 'Đang cập nhật')}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.house_min_lease', 'Hạn thuê tối thiểu')}</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      🗓 {service.min_lease_months ? `${service.min_lease_months} ${t('booking_modals.months', 'tháng')}` : t('service_detail.negotiable', 'Thỏa thuận')}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.house_deposit', 'Tiền cọc giữ chỗ')}</div>
                    <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                      🔒 {(Number(service.deposit_amount || service.price)).toLocaleString('vi-VN')} đ
                    </div>
                  </div>

                  {service.extra_attributes?.bedrooms !== undefined && service.extra_attributes?.bedrooms !== '' && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.house_bedrooms', 'Số phòng ngủ')}</div>
                      <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🛏 {String(service.extra_attributes.bedrooms).toLowerCase().includes('phòng') ||
                          String(service.extra_attributes.bedrooms).toLowerCase().includes('studio')
                          ? tr(String(service.extra_attributes.bedrooms))
                          : `${service.extra_attributes.bedrooms} ${t('service_detail.bedrooms_unit', 'Phòng ngủ')}`}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.bathrooms && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.house_bathrooms', 'Phòng vệ sinh')}</div>
                      <div style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🚿 {service.extra_attributes.bathrooms} {t('service_detail.bathrooms_unit', 'Phòng tắm')}
                      </div>
                    </div>
                  )}
                </div>

                {/* Tiện nghi & Bảo mật địa chỉ chuẩn Airbnb */}
                {service.extra_attributes && Object.keys(service.extra_attributes).length > 0 && (() => {
                  const ea = service.extra_attributes || {};
                  const hr = ea.house_rules || {};
                  const hasPet = !!(ea.pet_friendly || hr.pet_friendly);
                  const hasTRC = !!(ea.trc_support || ea.TRC_registration || hr.TRC_registration);
                  const hasStateUtility = !!(ea.state_utility || ea.state_utility_price || hr.state_utility_price);

                  const ignoredKeys = new Set([
                    'detailed_address',
                    'address',
                    'bedrooms',
                    'bathrooms',
                    'property_type',
                    'furnishing',
                    'pet_friendly',
                    'trc_support',
                    'TRC_registration',
                    'state_utility',
                    'state_utility_price',
                    'house_rules',
                    'amenities'
                  ]);

                  const amenityLabels = {
                    wifi: t('service_detail.amenity_wifi', 'Wifi tốc độ cao'),
                    washing_machine: t('service_detail.amenity_washing_machine', 'Máy giặt riêng'),
                    balcony: t('service_detail.amenity_balcony', 'Ban công thoáng mát'),
                    security_24_7: t('service_detail.amenity_security', 'An ninh bảo vệ 24/7'),
                    parking: t('service_detail.amenity_parking', 'Chỗ để xe miễn phí'),
                    elevator: t('service_detail.amenity_elevator', 'Thang máy tòa nhà'),
                    pool: t('service_detail.amenity_pool', 'Hồ bơi nội khu'),
                    gym: t('service_detail.amenity_gym', 'Phòng tập Gym')
                  };

                  return (
                    <div>
                      <h4 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: '700', color: '#334155' }}>
                        {t('service_detail.house_amenities_title', 'Tiện ích, Trang bị nội thất & Quy định Expat:')}
                      </h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {ea.property_type && (
                          <span style={{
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
                            <span>{t('service_detail.property_type', 'Loại hình')}: <strong>{tr(String(ea.property_type))}</strong></span>
                          </span>
                        )}

                        {ea.furnishing && (
                          <span style={{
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
                            <span>{t('service_detail.furnishing', 'Nội thất')}: <strong>{ea.furnishing === 'full' ? t('service_detail.furnishing_full', 'Đầy đủ nội thất (Full đồ)') : ea.furnishing === 'basic' ? t('service_detail.furnishing_basic', 'Nội thất cơ bản') : ea.furnishing === 'none' ? t('service_detail.furnishing_none', 'Nhà trống') : tr(String(ea.furnishing))}</strong></span>
                          </span>
                        )}

                        {hasPet && (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            borderRadius: '8px',
                            backgroundColor: '#f3e8ff',
                            border: '1px solid #ddd6fe',
                            fontSize: '13px',
                            color: '#6d28d9',
                            fontWeight: '700'
                          }}>
                            🐾 {t('service_detail.pet_friendly', 'Cho phép nuôi thú cưng (Pet-friendly)')}
                          </span>
                        )}

                        {hasTRC && (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            borderRadius: '8px',
                            backgroundColor: '#ecfdf5',
                            border: '1px solid #a7f3d0',
                            fontSize: '13px',
                            color: '#047857',
                            fontWeight: '700'
                          }}>
                            🛂 {t('service_detail.trc_support', 'Hỗ trợ khai báo tạm trú (TRC)')}
                          </span>
                        )}

                        {hasStateUtility && (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            borderRadius: '8px',
                            backgroundColor: '#fef3c7',
                            border: '1px solid #fde68a',
                            fontSize: '13px',
                            color: '#b45309',
                            fontWeight: '700'
                          }}>
                            ⚡ {t('service_detail.state_utility', 'Điện nước tính theo giá Nhà nước')}
                          </span>
                        )}

                        {Array.isArray(ea.amenities) &&
                          ea.amenities.map((amKey) => (
                            <span key={amKey} style={{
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
                              <strong>{amenityLabels[amKey] || tr(String(amKey))}</strong>
                            </span>
                          ))}

                        {Object.entries(ea)
                          .filter(([k, v]) => !ignoredKeys.has(k) && v !== false && v !== null && v !== '')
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
                              <span>{amenityLabels[k] || k}: <strong>{typeof v === 'boolean' ? t('service_detail.supported', 'Có hỗ trợ') : tr(String(v))}</strong></span>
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
                          🔒 {t('service_detail.house_address_locked', 'Địa chỉ số nhà cụ thể: Mở khóa ngay sau khi Đặt cọc giữ chỗ')}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 4. KHOI PHUONG TIEN (VEHICLE SPECS - CHUC NANG #12) */}
            {service.service_type === 'vehicle' && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    {t('service_detail.vehicle_specs_title', 'Thông số kỹ thuật & Chính sách bàn giao xe')}
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '20px',
                    backgroundColor: '#fff7ed',
                    color: '#c2410c',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}>
                    <ShieldCheck size={14} /> {t('service_detail.vehicle_escrow_badge', 'Thuê xe qua Sàn Escrow')}
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                  gap: '14px',
                  marginBottom: '22px'
                }}>
                  {service.extra_attributes?.vehicle_model && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_model', 'Dòng xe / Model')}</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🏍 {tr(String(service.extra_attributes.vehicle_model))}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.vehicle_transmission && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_transmission', 'Hộp số truyền động')}</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        ⚙️ {tr(String(service.extra_attributes.vehicle_transmission))}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.vehicle_seats && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_seats', 'Số chỗ ngồi')}</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        💺 {tr(String(service.extra_attributes.vehicle_seats))}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.vehicle_fuel && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_fuel', 'Nhiên liệu')}</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        ⛽ {tr(String(service.extra_attributes.vehicle_fuel))}
                      </div>
                    </div>
                  )}

                  {service.extra_attributes?.vehicle_engine && (
                    <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_engine', 'Phân khối / Động cơ')}</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                        🚀 {tr(String(service.extra_attributes.vehicle_engine))}
                      </div>
                    </div>
                  )}

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.vehicle_min_days', 'Thuê tối thiểu')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      🗓 {service.extra_attributes?.min_rental_days || 1} {t('booking_modals.days', 'ngày')}
                    </div>
                  </div>
                </div>

                {/* Tiện ích và Trang bị đi kèm */}
                <div>
                  <h4 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: '700', color: '#334155' }}>
                    {t('service_detail.vehicle_included_title', 'Trang bị đi kèm & Chính sách nhận xe:')}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {service.extra_attributes?.delivery_available && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                        fontSize: '13px',
                        color: '#15803d',
                        fontWeight: '700'
                      }}>
                        🚚 {t('service_detail.vehicle_delivery', 'Hỗ trợ giao xe tận nơi (Khách sạn / Sân bay)')}
                      </span>
                    )}

                    {service.extra_attributes?.included_helmets && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        fontSize: '13px',
                        color: '#1d4ed8',
                        fontWeight: '700'
                      }}>
                        ⛑️ {t('service_detail.vehicle_helmets', 'Kèm 2 mũ bảo hiểm đạt chuẩn')}
                      </span>
                    )}

                    {service.extra_attributes?.included_phone_mount && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '13px',
                        color: '#334155',
                        fontWeight: '600'
                      }}>
                        📱 {t('service_detail.vehicle_phone_mount', 'Kèm giá đỡ điện thoại xem Google Maps')}
                      </span>
                    )}

                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      backgroundColor: '#fff7ed',
                      border: '1px solid #ffedd5',
                      fontSize: '13px',
                      color: '#c2410c',
                      fontWeight: '600'
                    }}>
                      🔒 {t('service_detail.vehicle_address_locked', 'Địa chỉ cửa hàng & Hotline nhà xe: Mở khóa ngay sau khi đặt thuê xe')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 5. KHOI SIM & ESIM DU LICH (SIM SPECS - CHUC NANG #12) */}
            {service.service_type === 'sim' && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    {t('service_detail.sim_specs_title', 'Thông số kỹ thuật Viễn thông & Hướng dẫn kích hoạt')}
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
                    <ShieldCheck size={14} /> {t('service_detail.sim_escrow_badge', 'Mua SIM qua Sàn Escrow')}
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                  gap: '14px',
                  marginBottom: '22px'
                }}>
                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_type', 'Loại SIM')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      {service.extra_attributes?.sim_type === 'esim' || service.title?.toLowerCase()?.includes('esim')
                        ? '📲 eSIM (QR Code)'
                        : `💳 ${t('service_detail.sim_physical', 'Thẻ SIM Vật lý')}`}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_telco', 'Nhà mạng viễn thông')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      📶 {service.extra_attributes?.telco?.toUpperCase() || 'VIETTEL 4G'}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_data', 'Dung lượng Data')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                      ⚡ {service.extra_attributes?.data_plan ? tr(String(service.extra_attributes.data_plan)) : t('service_detail.high_speed', 'Tốc độ cao')}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_validity', 'Thời hạn sử dụng')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      🗓 {service.extra_attributes?.validity_days || 15} {t('booking_modals.days', 'ngày')}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_voice', 'Thoại & Tin nhắn SMS')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
                      📞 {service.extra_attributes?.voice_call_included
                        ? `${t('service_detail.included', 'Có kèm')} (${service.extra_attributes?.voice_minutes || 60}m)`
                        : t('service_detail.data_only', 'Chỉ dùng Data')}
                    </div>
                  </div>

                  <div style={{ padding: '14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{t('service_detail.sim_hotspot', 'Chia sẻ Hotspot')}</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                      {service.extra_attributes?.hotspot_sharing !== false
                        ? `✅ ${t('service_detail.hotspot_yes', 'Hỗ trợ phát WiFi')}`
                        : `❌ ${t('service_detail.hotspot_no', 'Không hỗ trợ')}`}
                    </div>
                  </div>
                </div>

                {/* Hình thức nhận & Thiết bị tương thích */}
                <div>
                  <h4 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: '700', color: '#334155' }}>
                    {t('service_detail.sim_delivery_title', 'Hình thức bàn giao & Khả năng tương thích:')}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(service.extra_attributes?.sim_type === 'esim' || service.title?.toLowerCase()?.includes('esim')) ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                        fontSize: '13px',
                        color: '#15803d',
                        fontWeight: '700'
                      }}>
                        ⚡ {t('service_detail.sim_esim_instant', 'Nhận mã QR cài đặt tức thì qua Email & Voucher sau khi thanh toán')}
                      </span>
                    ) : (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        fontSize: '13px',
                        color: '#1d4ed8',
                        fontWeight: '700'
                      }}>
                        ✈️ {t('service_detail.sim_airport_pickup', 'Nhận trực tiếp tại Quầy Sân bay TSN / Nội Bài hoặc Giao tận khách sạn')}
                      </span>
                    )}

                    {service.extra_attributes?.compatible_devices && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '13px',
                        color: '#334155',
                        fontWeight: '600'
                      }}>
                        📱 {t('service_detail.sim_devices', 'Dòng máy')}: {tr(String(service.extra_attributes.compatible_devices))}
                      </span>
                    )}

                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      backgroundColor: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      fontSize: '13px',
                      color: '#065f46',
                      fontWeight: '600'
                    }}>
                      🔒 {t('service_detail.sim_code_locked', 'Mã kích hoạt SM-DP+ & Hotline kỹ thuật: Mở khóa ngay trên Voucher')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 6. KHOI THUOC TINH VIEC LAM (JOB) */}
            {service.service_type === 'job' && service.extra_attributes && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '28px',
                border: '1px solid #e2e8f0',
                marginBottom: '28px'
              }}>
                <h2 style={{ margin: '0 0 18px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  {t('service_detail.job_specs_title', 'Thông tin việc làm & Yêu cầu ứng tuyển')}
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '14px' }}>
                  {Object.entries(service.extra_attributes).map(([k, v]) => (
                    <div key={k} style={{ padding: '12px 16px', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</div>
                      <div style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', marginTop: '4px' }}>
                        {typeof v === 'boolean' ? (v ? t('service_detail.supported', 'Có hỗ trợ') : '—') : tr(String(v))}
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
                  {t('service_detail.official_price', 'Giá niêm yết chính thức')}
                </span>
                <div style={{ fontSize: '26px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {Number(service.price).toLocaleString('vi-VN')} đ
                  <span style={{ fontSize: '14px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                    {service.service_type === 'tour'
                      ? t('common.per_guest', '/ khách')
                      : service.service_type === 'house'
                        ? t('common.per_month', '/ tháng')
                        : service.service_type === 'vehicle'
                          ? t('common.per_day', '/ ngày')
                          : service.service_type === 'sim'
                            ? t('service_detail.per_package', '/ gói')
                            : ''}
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
                  {t('service_detail.provider_unit', 'Đơn vị cung cấp')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={16} color="#0284c7" />
                  <strong style={{ fontSize: '14px', color: '#0f172a' }}>{service.provider_business_name}</strong>
                </div>
              </div>

              {/* NUT HANH DONG TUY THEO LOAI DICH VU */}
              {service.service_type === 'tour' ? (
                <div>
                  {/* BẢNG GIÁ PHÂN LOẠI NGƯỜI LỚN & TRẺ EM */}
                  <div style={{
                    backgroundColor: '#f0f9ff',
                    border: '1px solid #bae6fd',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    marginBottom: '16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', color: '#0369a1', fontWeight: '600' }}>
                        {t('service_detail.adult_ticket', 'Vé Người lớn')} ({t('service_detail.from_age', { age: service.has_child_pricing ? (service.child_max_age ?? 11) + 1 : (service.child_free_under_age ?? 5), defaultValue: `từ ${service.has_child_pricing ? (service.child_max_age ?? 11) + 1 : (service.child_free_under_age ?? 5)} tuổi` })}):
                      </span>
                      <strong style={{ fontSize: '14px', color: '#0284c7' }}>
                        {Number(service.price).toLocaleString('vi-VN')} đ / {t('service_detail.ticket_unit', 'vé')}
                      </strong>
                    </div>
                    {service.has_child_pricing ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '13px', color: '#0369a1', fontWeight: '600' }}>
                          {t('service_detail.child_ticket', 'Vé Trẻ em')} ({service.child_min_age ?? 5} – {service.child_max_age ?? 11}):
                        </span>
                        <strong style={{ fontSize: '14px', color: '#d97706' }}>
                          {Number(service.child_price || 0).toLocaleString('vi-VN')} đ / {t('service_detail.ticket_unit', 'vé')}
                        </strong>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '12.5px', color: '#64748b' }}>{t('service_detail.child_policy', 'Chính sách trẻ em')}:</span>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155' }}>{t('service_detail.no_separate_child_price', 'Không tách giá riêng trẻ em')}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '5px', borderTop: '1px dashed #bae6fd' }}>
                      <span style={{ fontSize: '12.5px', color: '#15803d', fontWeight: '700' }}>
                        👶 {t('service_detail.free_under_age', { age: service.child_free_under_age ?? 5, defaultValue: `Mức tuổi miễn phí (Dưới ${service.child_free_under_age ?? 5} tuổi)` })}:
                      </span>
                      <strong style={{ fontSize: '13px', color: '#059669' }}>{t('booking_modals.free_zero', 'Miễn phí (0 ₫)')}</strong>
                    </div>
                  </div>

                  {/* BỘ CHỌN SỐ LƯỢNG VÉ NGƯỜI LỚN, TRẺ EM & EM BÉ MIỄN PHÍ */}
                  <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <label style={{ fontSize: '13px', fontWeight: '700', color: '#334155', display: 'block' }}>
                          {t('service_detail.adults_label', 'Người lớn')}:
                        </label>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          {t('service_detail.from_age', { age: service.has_child_pricing ? (service.child_max_age ?? 11) + 1 : (service.child_free_under_age ?? 5), defaultValue: `Từ ${service.has_child_pricing ? (service.child_max_age ?? 11) + 1 : (service.child_free_under_age ?? 5)} tuổi trở lên` })}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => setAdultQuantity(prev => Math.max(0, prev - 1))}
                          style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          -
                        </button>
                        <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: '700', fontSize: '15px' }}>
                          {adultQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAdultQuantity(prev => Math.min(30, prev + 1))}
                          style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {service.has_child_pricing && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <label style={{ fontSize: '13px', fontWeight: '700', color: '#334155', display: 'block' }}>
                            {t('service_detail.children_label', 'Trẻ em (Tính vé trẻ em)')}:
                          </label>
                          <span style={{ fontSize: '11px', color: '#d97706', fontWeight: 600 }}>
                            {service.child_min_age ?? 5} – {service.child_max_age ?? 11}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setChildQuantity(prev => Math.max(0, prev - 1))}
                            style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                          >
                            -
                          </button>
                          <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: '700', fontSize: '15px' }}>
                            {childQuantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setChildQuantity(prev => Math.min(30, prev + 1))}
                            style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <label style={{ fontSize: '13px', fontWeight: '700', color: '#15803d', display: 'block' }}>
                          {t('service_detail.free_children_label', 'Trẻ nhỏ đi kèm (Miễn phí)')}:
                        </label>
                        <span style={{ fontSize: '11px', color: '#059669' }}>
                          &lt; {service.child_free_under_age ?? 5} • 0 đ
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => setFreeChildQuantity(prev => Math.max(0, prev - 1))}
                          style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          -
                        </button>
                        <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: '700', fontSize: '15px', color: '#059669' }}>
                          {freeChildQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFreeChildQuantity(prev => Math.min(10, prev + 1))}
                          style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '16px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* TỔNG TIỀN DỰ KIẾN THEO REAL-TIME */}
                  <div style={{
                    padding: '12px 14px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px dashed #cbd5e1',
                    marginBottom: '16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <span style={{ fontSize: '13px', color: '#475569', fontWeight: '600' }}>
                      {t('service_detail.total_paid_tickets', { count: adultQuantity + (service.has_child_pricing ? childQuantity : 0), defaultValue: `Tổng tiền (${adultQuantity + (service.has_child_pricing ? childQuantity : 0)} vé tính phí)` })}{freeChildQuantity > 0 ? ` + ${freeChildQuantity}` : ''}:
                    </span>
                    <strong style={{ fontSize: '18px', color: '#0284c7', fontWeight: '800' }}>
                      {((adultQuantity * (Number(service.price) || 0)) + ((service.has_child_pricing ? childQuantity : 0) * (Number(service.child_price) || 0))).toLocaleString('vi-VN')} đ
                    </strong>
                  </div>

                  {/* HÌNH THỨC ĐÓN KHÁCH (ĐÓN TẬP TRUNG VS ĐÓN TẬN NƠI CỦA KHÁCH) */}
                  {service.pickup_type === 'customer_location' ? (
                    <div style={{
                      marginBottom: '14px',
                      padding: '12px',
                      borderRadius: '10px',
                      backgroundColor: '#f0fdf4',
                      border: '1px solid #bbf7d0'
                    }}>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '800', color: '#166534', marginBottom: '6px' }}>
                        🚕 {t('service_detail.pickup_doorstep_label', 'Đón khách tận nơi — Nhập địa chỉ đón của bạn')} <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="text"
                        value={customerPickupAddress}
                        onChange={(e) => setCustomerPickupAddress(e.target.value)}
                        placeholder={t('service_detail.pickup_placeholder', 'VD: Khách sạn, số nhà, tên đường...')}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '9px 11px',
                          borderRadius: '8px',
                          border: '1px solid #86efac',
                          backgroundColor: '#ffffff',
                          fontSize: '13px',
                          color: '#0f172a'
                        }}
                      />
                      <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: '#15803d' }}>
                        {t('service_detail.pickup_driver_hint', 'Tài xế sẽ mở Google Maps chỉ đường trực tiếp tới địa chỉ này để đón bạn.')}
                      </span>
                    </div>
                  ) : (
                    <div style={{
                      marginBottom: '14px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      fontSize: '12.5px',
                      color: '#1e40af'
                    }}>
                      <div style={{ fontWeight: '800', marginBottom: '3px' }}>🚌 {t('service_detail.pickup_meeting_title', 'Hình thức: Đón tập trung tại điểm hẹn')}</div>
                      <div style={{ color: '#334155', lineHeight: 1.45 }}>
                        📍 {service.meeting_point_address ? tr(service.meeting_point_address) : `${t('service_detail.central_meeting_point', 'Điểm tập kết trung tâm')} ${service.region_name}`}
                      </div>
                    </div>
                  )}

                  {/* TRẠNG THÁI CHUYẾN KHỞI HÀNH ĐANG CHỌN HOẶC CẢNH BÁO QUÁ HẠN */}
                  {hasUpcomingDepartures && hasOpenDepartures ? (
                    <div style={{
                      padding: '10px 12px',
                      backgroundColor: (isSelectedDepSoldOut || isSelectedDepPastCutoff) ? '#fef2f2' : '#ecfdf5',
                      border: `1px solid ${(isSelectedDepSoldOut || isSelectedDepPastCutoff) ? '#fecaca' : '#a7f3d0'}`,
                      borderRadius: '8px',
                      marginBottom: '12px',
                      fontSize: '12.8px',
                      color: (isSelectedDepSoldOut || isSelectedDepPastCutoff) ? '#b91c1c' : '#065f46',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      fontWeight: '700'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>
                          🗓 {selectedDeparture ? new Date(selectedDeparture.departure_date).toLocaleDateString(dateLocale) : t('service_detail.not_selected', 'Chưa chọn')}
                          {selectedDeparture ? ` • ⏰ ${selectedDeparture.departure_time ? String(selectedDeparture.departure_time).slice(0, 5) : (service.default_departure_time || '08:00')}` : ''}
                        </span>
                        <span>
                          {selectedDeparture
                            ? (isSelectedDepPastCutoff
                              ? t('service_detail.dep_locked_short', 'Đã khóa đặt chỗ')
                              : (selectedDeparture.seats_available > 0
                                ? t('service_detail.seats_left', { count: selectedDeparture.seats_available, defaultValue: `Còn ${selectedDeparture.seats_available} chỗ` })
                                : t('service_detail.sold_out', 'Đã hết chỗ')))
                            : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: '11.2px', fontWeight: '600', color: '#475569' }}>
                        🔒 {t('service_detail.cutoff_badge', { hours: selectedDeparture?.cutoff_hours || service.booking_cutoff_hours || 4, defaultValue: `Tự động khóa đặt chỗ trước ${selectedDeparture?.cutoff_hours || service.booking_cutoff_hours || 4} giờ trước giờ khởi hành` })}
                      </div>
                    </div>
                  ) : (
                    <div style={{
                      padding: '11px 13px',
                      backgroundColor: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '8px',
                      marginBottom: '12px',
                      fontSize: '12.5px',
                      color: '#b45309',
                      lineHeight: 1.5,
                      fontWeight: '700'
                    }}>
                      ⏳ {hasUpcomingDepartures && !hasOpenDepartures
                        ? t('service_detail.all_past_cutoff', { hours: service.booking_cutoff_hours || 4, defaultValue: `Các chuyến hiện tại đã qua giờ khóa đặt chỗ (đóng trước ${service.booking_cutoff_hours || 4}h trước giờ khởi hành).` })
                        : t('service_detail.no_open_departures', 'Tour này hiện chưa mở lịch khởi hành mới. Tạm ngưng đặt vé trực tuyến.')}
                    </div>
                  )}

                  <VoucherApplyBox
                    serviceId={service.id}
                    bookingType="tour"
                    originalAmount={
                      (Number(service.price || 0) * adultQuantity) +
                      ((Number(service.child_price || 0) > 0 ? Number(service.child_price) : Number(service.price || 0)) *
                        (service.has_child_pricing || Number(service.child_price || 0) > 0 ? childQuantity : 0))
                    }
                    appliedVoucher={appliedTourVoucher}
                    onVoucherChange={setAppliedTourVoucher}
                  />

                  <button
                    type="button"
                    onClick={handleBookTour}
                    disabled={isTourBookDisabled}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: isTourBookDisabled ? '#94a3b8' : '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '14.5px',
                      fontWeight: '800',
                      cursor: isTourBookDisabled ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: isTourBookDisabled ? 'none' : '0 4px 14px rgba(2, 132, 199, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {bookingSubmitting ? (
                      <>
                        <RefreshCw size={18} style={{ animation: 'spin 1s linear infinite' }} /> {t('booking_modals.creating_hold', 'Đang xử lý giữ chỗ...')}
                      </>
                    ) : !hasUpcomingDepartures ? (
                      <>
                        <Clock size={18} /> {t('service_detail.btn_no_schedule', 'Chưa có lịch khởi hành mới')}
                      </>
                    ) : !hasOpenDepartures || isSelectedDepPastCutoff ? (
                      <>
                        <Clock size={18} /> {t('service_detail.dep_locked_short', 'Đã qua giờ khóa đặt chỗ')}
                      </>
                    ) : !hasAvailableTourSeats || isSelectedDepSoldOut ? (
                      <>
                        <AlertCircle size={18} /> {t('service_detail.sold_out', 'Đã hết chỗ trống')}
                      </>
                    ) : (
                      <>
                        <CreditCard size={18} /> {t('service_detail.btn_book_tour', 'Đặt Tour ngay (Thẻ Visa / Mastercard)')}
                      </>
                    )}
                  </button>

                  {/* Nút phụ: Hỏi thông tin Tour / Yêu cầu ngày đi riêng */}
                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(true)}
                    style={{
                      width: '100%',
                      marginTop: '10px',
                      padding: '12px',
                      backgroundColor: !hasUpcomingDepartures ? '#f0f9ff' : '#ffffff',
                      color: !hasUpcomingDepartures ? '#0369a1' : '#0f172a',
                      border: !hasUpcomingDepartures ? '1.5px solid #0284c7' : '1.5px solid #cbd5e1',
                      borderRadius: '10px',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <MessageSquare size={16} color="#0284c7" /> {t('service_detail.btn_ask_tour', 'Hỏi thông tin Tour / Yêu cầu ngày đi riêng')}
                  </button>
                </div>
              ) : service.service_type === 'house' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {service.allows_short_term && Number(service.daily_price) > 0 && (
                    <div style={{
                      padding: '10px 12px', borderRadius: '10px',
                      backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                      <div>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#166534' }}>⚡ {t('service_detail.short_term_badge', 'HỖ TRỢ THUÊ NGẮN NGÀY')}</div>
                        <div style={{ fontSize: '11px', color: '#15803d' }}>{t('service_detail.short_term_min', { days: service.min_lease_days || 1, defaultValue: `Từ ${service.min_lease_days || 1} ngày` })}</div>
                      </div>
                      <strong style={{ fontSize: '15px', color: '#15803d', fontWeight: 800 }}>
                        {Number(service.daily_price).toLocaleString('vi-VN')} đ{t('common.per_day', '/ngày')}
                      </strong>
                    </div>
                  )}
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
                    <ShieldCheck size={18} /> {service.allows_short_term ? t('service_detail.btn_book_house_short', 'Đặt thuê nhà (Ngắn ngày / Theo tháng)') : t('service_detail.btn_book_house', 'Đặt thuê / Giữ chỗ căn hộ (Escrow)')}
                  </button>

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
                    <MessageSquare size={16} /> {t('service_detail.btn_ask_house', 'Hỏi Chủ nhà / Kiểm tra phòng trống')}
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
                    🛡 {t('service_detail.house_protection_note', 'Bảo vệ cọc 100%: Tiền cọc giữ qua Sàn, hoàn 100% nếu hủy trước ngày nhận nhà ≥ 2 ngày.')}
                  </div>
                </div>
              ) : service.service_type === 'vehicle' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setIsVehicleRentalOpen(true)}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: '#ea580c',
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
                      boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <Car size={18} /> {t('service_detail.btn_book_vehicle', 'Đặt thuê xe ngay (Escrow)')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(true)}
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
                    <MessageSquare size={16} color="#ea580c" /> {t('service_detail.btn_ask_vehicle', 'Hỏi Chủ xe / Kiểm tra xe trống')}
                  </button>

                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#fff7ed',
                    border: '1px solid #fed7aa',
                    fontSize: '11.5px',
                    color: '#9a3412',
                    textAlign: 'center',
                    lineHeight: 1.4
                  }}>
                    🛡 {t('service_detail.vehicle_protection_note', 'Bảo vệ tiền thuê 100%: Giữ qua Sàn Escrow, hoàn 100% nếu hủy trước ngày nhận xe ≥ 2 ngày.')}
                  </div>
                </div>
              ) : service.service_type === 'sim' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setIsSimPurchaseOpen(true)}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: '#059669',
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
                      boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <Smartphone size={18} /> {t('service_detail.btn_book_sim', 'Đặt Mua SIM / eSIM ngay (Escrow)')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(true)}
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
                    <MessageSquare size={16} color="#059669" /> {t('service_detail.btn_ask_sim', 'Tư vấn Nhà mạng / Kiểm tra máy')}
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
                    🛡 {t('service_detail.sim_protection_note', 'Bảo vệ hoàn tiền 100%: Giữ tiền qua Escrow, hoàn 100% nếu thiết bị không tương thích hoặc SIM lỗi.')}
                  </div>
                </div>
              ) : service.service_type === 'job' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setIsJobApplicationOpen(true)}
                    style={{
                      width: '100%',
                      padding: '14px',
                      backgroundColor: '#d97706',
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
                      boxShadow: '0 4px 14px rgba(217, 119, 6, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <Briefcase size={18} /> {t('service_detail.btn_apply_job', 'Ứng tuyển ngay (Nộp CV)')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(true)}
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
                    <MessageSquare size={16} color="#d97706" /> {t('service_detail.btn_ask_job', 'Trao đổi với Nhà tuyển dụng')}
                  </button>

                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#fef3c7',
                    border: '1px solid #fde68a',
                    fontSize: '11.5px',
                    color: '#92400e',
                    textAlign: 'center',
                    lineHeight: 1.4
                  }}>
                    💼 {t('service_detail.job_privacy_note', 'Hồ sơ bảo mật: CV và thư giới thiệu được chuyển thẳng tới Bộ phận Tuyển dụng (HR).')}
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
                  <MessageSquare size={18} /> {t('service_detail.btn_contact_default', 'Gửi yêu cầu tư vấn / Liên hệ')}
                </button>
              )}

              {/* CAM KET SAN */}
              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: '#64748b' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="#059669" /> {t('service_detail.trust_verified', 'Đảm bảo nội dung đã kiểm duyệt chính xác')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CreditCard size={14} color="#0284c7" /> {t('service_detail.trust_stripe', 'Thanh toán trực tiếp Thẻ quốc tế Mastercard / Visa (Stripe)')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} color="#64748b" /> {t('service_detail.trust_response', 'Phản hồi yêu cầu trong vòng 24 giờ')}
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
                  <Sparkles size={15} /> {t('service_detail.related_badge', 'Gợi ý cùng danh mục')}
                </div>
                <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                  {t('service_detail.related_title', 'Dịch vụ tương tự bạn có thể quan tâm')}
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
                {t('home.view_all', 'Xem tất cả')} <ArrowRight size={16} />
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
                        alt={tr(rel.title)}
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
                        <span>{rel.region_name ? tr(rel.region_name) : t('service_detail.nationwide', 'Toàn quốc')}</span>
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
                        {tr(rel.title)}
                      </h4>
                      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                        <div style={{ fontSize: '14.5px', fontWeight: '800', color: '#0284c7' }}>
                          {formatPrice(rel.price, rel.service_type, t)}
                        </div>
                        <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          {t('common.view', 'Xem')} <ChevronRight size={13} />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODAL HỎI ĐÁP TRÊN SÀN DÀNH CHO TOUR & LISTING (TOUR, VEHICLE, SIM, JOB) */}
        {isContactModalOpen && createPortal(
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
            zIndex: 9999,
            padding: '20px',
            backdropFilter: 'blur(4px)'
          }}>
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '26px',
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)'
            }}>
              <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                {service.service_type === 'tour'
                  ? t('service_detail.contact_modal_tour_title', 'Hỏi thông tin Tour / Yêu cầu lịch riêng')
                  : `${t('service_detail.contact_modal_title', 'Gửi câu hỏi tư vấn tới')} ${service.provider_business_name}`}
              </h3>
              <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#64748b', lineHeight: 1.45 }}>
                {t('service_detail.contact_modal_desc', { provider: service.provider_business_name, defaultValue: `Đặt câu hỏi trực tiếp cho ${service.provider_business_name} trên Sàn. Bạn sẽ nhận được thông báo ngay khi đối tác trả lời.` })}
              </p>

              {/* Banner bảo vệ giao dịch trên Sàn */}
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: '12px',
                color: '#92400e',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                lineHeight: 1.45
              }}>
                <ShieldCheck size={16} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  {t('service_detail.contact_privacy_warning', 'Bảo mật Thông tin: Số điện thoại & Email của bạn được ẩn an toàn. Vui lòng không gửi SĐT/Zalo trong tin nhắn để được bảo vệ 100% quyền lợi trên Vietual.')}
                </span>
              </div>

              <form onSubmit={handleSendContact}>
                {(service.service_type === 'tour' || service.service_type === 'vehicle') && (
                  <div style={{ marginBottom: '12px' }}>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      {service.service_type === 'tour'
                        ? t('service_detail.contact_date_tour', 'Ngày dự kiến muốn khởi hành (nếu yêu cầu ngày riêng):')
                        : t('service_detail.contact_date_vehicle', 'Ngày dự kiến thuê xe:')}
                    </label>
                    <input
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      value={contactPreferredDate}
                      onChange={(e) => setContactPreferredDate(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13.5px',
                        boxSizing: 'border-box',
                        outline: 'none'
                      }}
                    />
                  </div>
                )}

                <div style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px' }}>
                    {t('service_detail.quick_questions_label', 'Gợi ý câu hỏi nhanh (Bấm để chọn):')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(service.service_type === 'tour'
                      ? [
                        t('service_detail.qq_tour_1', 'Tour có xe đón tận nơi tại khách sạn không?'),
                        t('service_detail.qq_tour_2', 'Có hỗ trợ thực đơn ăn chay (Vegetarian/Halal) không?'),
                        t('service_detail.qq_tour_3', 'Tôi muốn yêu cầu mở lịch khởi hành riêng cho nhóm.'),
                        t('service_detail.qq_tour_4', 'Hướng dẫn viên của tour sử dụng ngôn ngữ nào?')
                      ]
                      : service.service_type === 'vehicle'
                        ? [
                          t('service_detail.qq_vehicle_1', 'Xe hiện còn trống vào ngày tôi cần thuê không?'),
                          t('service_detail.qq_vehicle_2', 'Thủ tục thuê xe cho người nước ngoài cần giấy tờ gì?'),
                          t('service_detail.qq_vehicle_3', 'Có hỗ trợ giao xe tận nơi tại khách sạn/sân bay không?')
                        ]
                        : [
                          t('service_detail.qq_other_1', 'Dịch vụ hiện còn sẵn sàng cung cấp không?'),
                          t('service_detail.qq_other_2', 'Vui lòng tư vấn chi tiết thủ tục và chi phí trọn gói.')
                        ]
                    ).map((qText, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setContactMessage((prev) => (prev ? `${prev}\n- ${qText}` : `- ${qText}`))
                        }
                        style={{
                          padding: '5px 10px',
                          borderRadius: '999px',
                          border: '1px solid #bae6fd',
                          backgroundColor: '#f0f9ff',
                          color: '#0369a1',
                          fontSize: '11.5px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        + {qText}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows="4"
                  placeholder={
                    service.service_type === 'tour'
                      ? t('service_detail.contact_placeholder_tour', 'Nhập câu hỏi về lịch trình, điểm đón, suất ăn đặc biệt hoặc số lượng khách đoàn riêng...')
                      : t('service_detail.contact_placeholder_other', 'Nhập nội dung cần tư vấn chi tiết về dịch vụ...')
                  }
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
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
                    disabled={contactSubmitting}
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
                    {t('common.cancel', 'Hủy bỏ')}
                  </button>

                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    style={{
                      padding: '10px 20px',
                      backgroundColor: contactSubmitting ? '#94a3b8' : '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      cursor: contactSubmitting ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {contactSubmitting ? t('common.sending', 'Đang gửi...') : t('service_detail.contact_submit', 'Gửi câu hỏi trên Sàn')}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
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

        {/* MODAL ĐẶT THUÊ NHÀ / CĂN HỘ ESCROW */}
        <HouseDepositModal
          isOpen={isHouseDepositOpen}
          onClose={() => setIsHouseDepositOpen(false)}
          service={service}
          onOpenPaymentModal={(newBooking) => {
            setPaymentData(newBooking);
            setIsPaymentModalOpen(true);
          }}
          onSuccess={() => { }}
        />

        {/* MODAL ĐẶT THUÊ XE ESCROW */}
        <VehicleRentalModal
          isOpen={isVehicleRentalOpen}
          onClose={() => setIsVehicleRentalOpen(false)}
          service={service}
          onOpenPaymentModal={(newBooking) => {
            setPaymentData(newBooking);
            setIsPaymentModalOpen(true);
          }}
          onSuccess={() => { }}
        />

        {/* MODAL ĐẶT MUA SIM & ESIM DU LỊCH ESCROW */}
        <SimPurchaseModal
          isOpen={isSimPurchaseOpen}
          onClose={() => setIsSimPurchaseOpen(false)}
          service={service}
          onOpenPaymentModal={(newBooking) => {
            setPaymentData(newBooking);
            setIsPaymentModalOpen(true);
          }}
          onSuccess={() => { }}
        />

        {/* MODAL ỨNG TUYỂN VIỆC LÀM & TẢI CV TRỰC TIẾP (JOB APPLICATION) */}
        <JobApplicationModal
          isOpen={isJobApplicationOpen}
          onClose={() => setIsJobApplicationOpen(false)}
          service={service}
          onSuccess={() => {
            toast.success('Hồ sơ ứng tuyển của bạn đã được chuyển tới Nhà tuyển dụng.');
          }}
        />

      </div>
    </div>
  );
}
