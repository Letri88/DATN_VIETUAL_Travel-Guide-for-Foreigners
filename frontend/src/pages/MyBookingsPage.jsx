import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  Calendar, Users, MapPin, Building2, Clock, CheckCircle2, 
  XCircle, Receipt, CreditCard, AlertCircle, AlertTriangle, Compass, 
  RefreshCw, Search, ArrowRight, ShieldCheck, Trash2,
  MessageSquare, Lock, Unlock, ExternalLink, Star, Download
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserBookings, cancelBooking, customerConfirmBookingComplete, getMyContactRequests, downloadBookingETicket } from '../api/bookings';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';
import BookingPaymentModal from '../components/BookingPaymentModal';
import BookingBillModal from '../components/BookingBillModal';
import BookingReviewModal from '../components/BookingReviewModal';
import HouseDepositModal from '../components/HouseDepositModal';
import CustomerDisputeModal from '../components/CustomerDisputeModal';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function MyBookingsPage() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const dialog = useDialog();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Chế độ hiển thị chính: 'bookings' (Đơn đặt & Đặt cọc) | 'inquiries' (Hộp thư Hỏi đáp Chủ nhà)
  const initialSection = searchParams.get('tab') === 'inquiries' ? 'inquiries' : 'bookings';
  const [activeSection, setActiveSection] = useState(initialSection);

  // State cho Bookings
  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, awaiting_payment: 0, confirmed: 0, completed: 0, cancelled: 0, refunded: 0 });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [reviewTargetBooking, setReviewTargetBooking] = useState(null);
  const [disputeTargetBooking, setDisputeTargetBooking] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);

  const handleDownloadETicket = async (booking) => {
    if (!booking?.id || downloadingPdfId === booking.id) return;
    setDownloadingPdfId(booking.id);
    try {
      await downloadBookingETicket(booking.id);
      toast.success(t('booking_modals.eticket_downloaded', 'Đã tải xuống Vé điện tử PDF (kèm mã QR)!'));
    } catch (err) {
      toast.error(err?.message || t('booking_modals.eticket_download_error', 'Không thể tải Vé điện tử PDF. Vui lòng thử lại.'));
    } finally {
      setDownloadingPdfId(null);
    }
  };

  // State cho Inquiries (ContactRequests)
  const [inquiries, setInquiries] = useState([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);

  // Modals state
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [activePaymentBooking, setActivePaymentBooking] = useState(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  // Modal Đặt cọc trực tiếp từ phiếu Hỏi đáp Chủ nhà
  const [depositTargetInquiry, setDepositTargetInquiry] = useState(null);

  const { tr } = useAutoTranslate(
    [
      ...bookings.flatMap((b) => [
        b.tour_title,
        b.meeting_point,
        b.customer_pickup_address,
        b.tour_region_name,
      ]),
      ...inquiries.flatMap((req) => [
        req.service_title,
        req.message,
        req.provider_note,
      ]),
    ],
    [
      ...bookings.map((b) => b.provider_business_name),
      ...inquiries.map((req) => req.provider_business_name),
    ]
  );

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'inquiries') {
      setActiveSection('inquiries');
    } else if (tabParam === 'bookings') {
      setActiveSection('bookings');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để xem danh sách đơn và hộp thư của bạn.');
      navigate('/login');
      return;
    }
    fetchBookings();
    fetchInquiries();
  }, [isAuthenticated, activeTab]);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const params = {};
      if (activeTab !== 'all') {
        params.status = activeTab;
      }
      if (search.trim()) {
        params.search = search.trim();
      }

      const res = await getUserBookings(params);
      setBookings(res.results || []);
      if (res.counts) {
        setCounts(res.counts);
      }
    } catch (err) {
      console.error('Fetch bookings error:', err);
      toast.error('Không thể tải danh sách đơn đặt chỗ. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const fetchInquiries = async () => {
    try {
      setInquiriesLoading(true);
      const res = await getMyContactRequests({ page_size: 50 });
      setInquiries(res.data || []);
    } catch (err) {
      console.error('Fetch inquiries error:', err);
    } finally {
      setInquiriesLoading(false);
    }
  };

  const handleSwitchSection = (sec) => {
    setActiveSection(sec);
    setSearchParams(sec === 'inquiries' ? { tab: 'inquiries' } : {});
    if (sec === 'inquiries') {
      fetchInquiries();
    } else {
      fetchBookings();
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchBookings();
  };

  const handleCancelBooking = async (booking) => {
    const isPaid = booking.status === 'confirmed';
    const preview = booking.refund_preview;

    if (isPaid && preview && !preview.can_cancel) {
      notify.warning('Không thể hủy đơn tự động', preview.reason);
      return;
    }

    const rate = preview?.refund_rate ?? 100;
    const expectedRefund = preview?.refund_amount ?? Number(booking.total_amount || 0);
    const tierNote = preview?.tier_label ? `\n• Chính sách áp dụng: ${preview.tier_label}` : '';

    const confirmMsg = isPaid
      ? `Bạn có chắc chắn muốn hủy đơn #${booking.id} (${booking.tour_title})?${tierNote}\n• Mức hoàn tiền hiện tại: ${rate}% (${formatVND(expectedRefund)}) sẽ được hoàn trực tiếp về thẻ thanh toán Visa/Mastercard của bạn qua cổng Stripe.`
      : `Bạn có chắc chắn muốn hủy đơn giữ chỗ #${booking.id}?`;

    const confirmed = await dialog.confirm({
      title: isPaid ? `Xác nhận hủy đơn & Hoàn ${rate}%` : 'Xác nhận hủy đơn giữ chỗ',
      message: confirmMsg,
      confirmText: isPaid ? `Hủy & Nhận ${formatVND(expectedRefund)}` : 'Xác nhận hủy đơn',
      cancelText: 'Giữ lại đơn',
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }

    try {
      setCancellingId(booking.id);
      const res = await cancelBooking(booking.id);
      notify.success('Đã hủy đơn thành công', res.message || `Đơn đặt chỗ #${booking.id} đã được hủy.`);
      await fetchBookings();
    } catch (err) {
      notify.error('Hủy đơn không thành công', err.response?.data?.message || 'Vui lòng thử lại sau.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCompleteBooking = async (booking) => {
    const confirmed = await dialog.confirm({
      title: 'Xác nhận đã hoàn thành trải nghiệm',
      message: `Xác nhận bạn đã hoàn thành chuyến đi / nhận bàn giao dịch vụ cho đơn #${booking.id} (${booking.tour_title})?\n\nSau khi xác nhận hoàn tất, bạn có thể chấm sao & viết đánh giá trải nghiệm.`,
      confirmText: 'Đã hoàn thành',
      cancelText: 'Chưa',
      variant: 'success',
    });
    if (!confirmed) return;

    try {
      setCompletingId(booking.id);
      const res = await customerConfirmBookingComplete(booking.id);
      notify.success('Hoàn thành chuyến đi!', res.message);
      await fetchBookings();
      setReviewTargetBooking({ ...booking, status: 'completed' });
    } catch (err) {
      notify.error('Không thể cập nhật trạng thái', err.response?.data?.message || 'Vui lòng thử lại.');
    } finally {
      setCompletingId(null);
    }
  };

  const handleOpenBill = (booking) => {
    setSelectedBillBooking(booking);
    setIsBillModalOpen(true);
  };

  const handleOpenPaymentQR = (booking) => {
    setActivePaymentBooking(booking);
    setIsPaymentModalOpen(true);
  };

  const formatVND = (amount) => {
    return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
  };

  const respondedInquiriesCount = inquiries.filter((i) => i.status === 'responded').length;

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '85vh', padding: '36px 16px', fontFamily: 'var(--font-body)' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        {/* PAGE HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '22px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 10px', borderRadius: '20px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
              <ShieldCheck size={14} /> {t('bookings.escrow_badge')}
            </div>
            <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, color: 'var(--heading-color)' }}>
              {t('bookings.page_title')}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {t('bookings.page_subtitle')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => {
                fetchBookings();
                fetchInquiries();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={15} className={loading || inquiriesLoading ? 'animate-spin' : ''} /> {t('common.refresh')}
            </button>
            <Link
              to="/services"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 18px',
                backgroundColor: '#e11d48',
                color: '#ffffff',
                borderRadius: '8px',
                textDecoration: 'none',
                fontSize: '0.88rem',
                fontWeight: 700
              }}
            >
              <Compass size={16} /> {t('home.view_all_services')}
            </Link>
          </div>
        </div>

        {/* THANH CHUYỂN ĐỔI 2 PHÂN KHU CHÍNH (BOOKINGS vs INQUIRIES) */}
        <div style={{
          display: 'flex',
          gap: '12px',
          marginBottom: '22px',
          borderBottom: '2px solid var(--border-color)',
          paddingBottom: '12px',
          flexWrap: 'wrap'
        }}>
          <button
            type="button"
            onClick={() => handleSwitchSection('bookings')}
            style={{
              padding: '11px 20px',
              borderRadius: '12px',
              border: activeSection === 'bookings' ? '2px solid var(--primary)' : '1px solid var(--border-color)',
              backgroundColor: activeSection === 'bookings' ? 'var(--primary-light)' : 'var(--bg-surface)',
              color: activeSection === 'bookings' ? 'var(--primary)' : 'var(--text-secondary)',
              fontSize: '0.92rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s'
            }}
          >
            <Receipt size={18} />
            <span>{t('bookings.section_bookings', { count: counts.all || 0 })}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchSection('inquiries')}
            style={{
              padding: '11px 20px',
              borderRadius: '12px',
              border: activeSection === 'inquiries' ? '2px solid var(--primary)' : '1px solid var(--border-color)',
              backgroundColor: activeSection === 'inquiries' ? 'var(--primary-light)' : 'var(--bg-surface)',
              color: activeSection === 'inquiries' ? 'var(--primary)' : 'var(--text-secondary)',
              fontSize: '0.92rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s'
            }}
          >
            <MessageSquare size={18} />
            <span>{t('bookings.section_inquiries', { count: inquiries.length })}</span>
            {respondedInquiriesCount > 0 && (
              <span style={{
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                fontSize: '0.74rem',
                fontWeight: 800
              }}>
                {respondedInquiriesCount} {t('my_bookings.replies', 'phản hồi')}
              </span>
            )}
          </button>
        </div>

        {activeSection === 'bookings' ? (
          <>
            {/* STATUS TABS & SEARCH BAR */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              marginBottom: '24px'
            }}>
              {/* Tabs */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: t('bookings.tab_all'), count: counts.all },
                  { id: 'awaiting_payment', label: t('bookings.tab_awaiting'), count: (counts.awaiting_payment || 0) + (counts.pending || 0) },
                  { id: 'confirmed', label: t('bookings.tab_confirmed'), count: counts.confirmed },
                  { id: 'completed', label: t('bookings.tab_completed'), count: counts.completed },
                  { id: 'refunded', label: t('bookings.tab_refunded'), count: counts.refunded },
                  { id: 'cancelled', label: t('bookings.tab_cancelled'), count: counts.cancelled },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '20px',
                      border: 'none',
                      backgroundColor: activeTab === tab.id ? '#0f172a' : '#f1f5f9',
                      color: activeTab === tab.id ? '#ffffff' : '#475569',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.15s'
                    }}
                  >
                    <span>{tab.label}</span>
                    <span style={{
                      backgroundColor: activeTab === tab.id ? '#334155' : '#e2e8f0',
                      color: activeTab === tab.id ? '#fff' : '#64748b',
                      fontSize: '0.72rem',
                      padding: '1px 6px',
                      borderRadius: '10px'
                    }}>
                      {tab.count || 0}
                    </span>
                  </button>
                ))}
              </div>

              {/* Search box */}
              <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px', minWidth: '260px' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Tìm theo tên dịch vụ hoặc mã #..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 12px 7px 32px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <button
                  type="submit"
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Tìm
                </button>
              </form>
            </div>

            {/* BOOKINGS LIST */}
            {loading ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#0284c7' }} />
                Đang tải danh sách đơn của bạn...
              </div>
            ) : bookings.length === 0 ? (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '60px 20px',
                textAlign: 'center',
                border: '1px dashed #cbd5e1'
              }}>
                <Receipt size={56} style={{ color: '#cbd5e1', margin: '0 auto 16px', display: 'block' }} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>Chưa có đơn đặt chỗ nào</h3>
                <p style={{ margin: '6px 0 20px', fontSize: '0.88rem', color: '#64748b', maxWidth: '400px', marginLeft: 'auto', marginRight: 'auto' }}>
                  Bạn chưa có đơn đặt tour hoặc đặt cọc căn hộ nào phù hợp với bộ lọc hiện tại.
                </p>
                <Link
                  to="/services"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    backgroundColor: '#e11d48',
                    color: '#fff',
                    textDecoration: 'none',
                    fontWeight: 700,
                    fontSize: '0.9rem'
                  }}
                >
                  Khám phá Dịch vụ ngay <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {bookings.map((booking) => {
                  const isConfirmed = booking.status === 'confirmed' || booking.status === 'completed';
                  const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
                  const isCancelled = booking.status === 'cancelled';
                  const isHouseDeposit = booking.booking_type === 'house_deposit';
                  const isVehicleRental = booking.booking_type === 'vehicle_rental';
                  const isSimPurchase = booking.booking_type === 'sim_purchase';

                  return (
                    <div
                      key={booking.id}
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        overflow: 'hidden',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                        display: 'flex',
                        flexDirection: 'column'
                      }}
                    >
                      {/* Top Bar: Booking ID & Status */}
                      <div style={{
                        padding: '12px 20px',
                        backgroundColor: '#f8fafc',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                            MÃ ĐƠN: #{booking.id}
                          </span>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            backgroundColor: isVehicleRental ? '#ffedd5' : (isHouseDeposit ? '#ede9fe' : (isSimPurchase ? '#d1fae5' : '#e0f2fe')),
                            color: isVehicleRental ? '#c2410c' : (isHouseDeposit ? '#6d28d9' : (isSimPurchase ? '#065f46' : '#0369a1'))
                          }}>
                            {isVehicleRental ? '🛵 Thuê Xe Tự Lái (Escrow)' : (isHouseDeposit ? '🏠 Đặt cọc Căn hộ (Escrow)' : (isSimPurchase ? '📱 Mua SIM Du lịch (Escrow)' : '🧭 Đặt Tour Du lịch'))}
                          </span>
                          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            • Đặt lúc: {new Date(booking.booked_at).toLocaleDateString('vi-VN')} {new Date(booking.booked_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            backgroundColor: isConfirmed 
                              ? '#ecfdf5' 
                              : (booking.status === 'refunded'
                                ? '#f5f3ff'
                                : (isCancelled 
                                  ? '#fef2f2' 
                                  : (booking.customer_transferred_at ? '#eff6ff' : '#fefce8'))),
                            color: isConfirmed 
                              ? '#059669' 
                              : (booking.status === 'refunded'
                                ? '#7c3aed'
                                : (isCancelled 
                                  ? '#dc2626' 
                                  : (booking.customer_transferred_at ? '#1d4ed8' : '#d97706'))),
                            border: isConfirmed 
                              ? '1px solid #a7f3d0' 
                              : (booking.status === 'refunded'
                                ? '1px solid #ddd6fe'
                                : (isCancelled 
                                  ? '1px solid #fecaca' 
                                  : (booking.customer_transferred_at ? '1px solid #bfdbfe' : '1px solid #fef08a')))
                          }}>
                            {isConfirmed && <CheckCircle2 size={12} />}
                            {booking.status === 'refunded' && <CheckCircle2 size={12} />}
                            {isAwaiting && <Clock size={12} />}
                            {isCancelled && <XCircle size={12} />}
                            {booking.status === 'refunded' 
                              ? 'Đã hoàn tiền' 
                              : (isAwaiting && booking.customer_transferred_at 
                                ? 'Đang chờ đối soát ngân hàng' 
                                : (booking.status_display || (isConfirmed ? 'Đã thanh toán' : (isCancelled ? 'Đã hủy' : 'Chờ thanh toán'))))}
                          </span>
                        </div>
                      </div>

                      {/* Body Content */}
                      <div style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center' }}>
                        {booking.tour_image ? (
                          <img
                            src={booking.tour_image}
                            alt={tr(booking.tour_title)}
                            style={{ width: '90px', height: '90px', borderRadius: '10px', objectFit: 'cover' }}
                          />
                        ) : (
                          <div style={{
                            width: '90px',
                            height: '90px',
                            borderRadius: '10px',
                            backgroundColor: '#f1f5f9',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#64748b',
                            fontWeight: 800,
                            fontSize: '0.8rem'
                          }}>
                            {isVehicleRental ? 'VEHICLE' : (isHouseDeposit ? 'HOUSE' : 'TOUR')}
                          </div>
                        )}

                        <div style={{ flex: 1, minWidth: '260px' }}>
                          <Link
                            to={`/services/${booking.tour_id}`}
                            style={{
                              textDecoration: 'none',
                              color: '#0f172a',
                              fontSize: '1.05rem',
                              fontWeight: 700,
                              lineHeight: 1.35
                            }}
                          >
                            {tr(booking.tour_title)}
                          </Link>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '8px', fontSize: '0.82rem', color: '#64748b' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <MapPin size={14} color="#e11d48" /> {tr(booking.tour_region_name || 'Việt Nam')}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Building2 size={14} color="#0284c7" /> {booking.provider_business_name}
                            </span>
                            {isVehicleRental ? (
                              <>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Calendar size={14} color="#ea580c" /> {t('my_bookings.pickup_vehicle', 'Nhận xe')}: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}{booking.departure_time ? ` • ${booking.departure_time}` : ''}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Building2 size={14} color="#059669" /> {t('my_bookings.rental', 'Thuê')}: {booking.lease_duration_months || 1} {t('booking_modals.days', 'ngày')} ({booking.quantity} {t('booking_modals.vehicles', 'xe')})
                                </span>
                              </>
                            ) : isHouseDeposit ? (
                              <>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Calendar size={14} color="#7c3aed" /> {t('my_bookings.move_in', 'Nhận nhà')}: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}{booking.departure_time ? ` • ${booking.departure_time}` : ''}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Building2 size={14} color="#059669" /> {t('my_bookings.rental', 'Thuê')}: {booking.lease_duration_months || 1} {t('booking_modals.months', 'tháng')}
                                </span>
                              </>
                            ) : isSimPurchase ? (
                              <>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Calendar size={14} color="#059669" /> {t('my_bookings.sim_date', 'Ngày dùng/kích hoạt')}: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Building2 size={14} color="#059669" /> {t('my_bookings.quantity', 'Số lượng')}: {booking.quantity} SIM 4G
                                </span>
                              </>
                            ) : (
                              <>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Calendar size={14} color="#2563eb" /> {t('my_bookings.departure', 'Khởi hành')}: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}{booking.departure_time ? ` • ${booking.departure_time}` : ''}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                                  <Users size={14} color="#059669" /> {booking.quantity} {t('booking_modals.guests', 'khách')}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Khung Mở khóa Địa chỉ & Liên hệ Chủ nhà / Nhà xe sau khi Đặt cọc / Thanh toán CONFIRMED */}
                          {(isHouseDeposit || isVehicleRental) && isConfirmed && (
                            <div style={{
                              marginTop: '10px',
                              padding: '10px 14px',
                              borderRadius: '8px',
                              backgroundColor: isVehicleRental ? '#fff7ed' : '#ecfdf5',
                              border: isVehicleRental ? '1px solid #fed7aa' : '1px solid #a7f3d0',
                              fontSize: '0.8rem',
                              color: isVehicleRental ? '#9a3412' : '#065f46'
                            }}>
                              <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                <Unlock size={14} color={isVehicleRental ? '#ea580c' : '#059669'} /> Thông tin Bàn giao (Đã mở khóa sau khi thanh toán):
                              </div>
                              <div>
                                📍 <strong>Địa chỉ nhận {isVehicleRental ? 'xe / Cửa hàng' : 'nhà'}:</strong> {booking.unlocked_address || `Khu vực ${booking.tour_region_name}`}
                              </div>
                              {booking.unlocked_provider_email && (
                                <div style={{ marginTop: '2px' }}>
                                  ✉️ <strong>Email Đối tác:</strong> {booking.unlocked_provider_email}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Khung Mở khóa Mã kích hoạt eSIM / SIM */}
                          {isSimPurchase && isConfirmed && (
                            <div style={{
                              marginTop: '10px',
                              padding: '10px 14px',
                              borderRadius: '8px',
                              backgroundColor: '#ecfdf5',
                              border: '1px solid #a7f3d0',
                              fontSize: '0.8rem',
                              color: '#065f46'
                            }}>
                              <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                <Unlock size={14} color="#059669" /> Thông tin Kích hoạt SIM (Đã mở khóa):
                              </div>
                              <div>
                                📲 <strong>Mã kích hoạt / Điểm nhận:</strong> {booking.unlocked_sim_data?.activation_code || booking.unlocked_address || 'Nhận mã QR kích hoạt trong Hóa đơn'}
                              </div>
                              {booking.unlocked_sim_data?.hotline && (
                                <div style={{ marginTop: '2px' }}>
                                  📞 <strong>Hotline hỗ trợ:</strong> {booking.unlocked_sim_data.hotline}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Khung Điểm đón Tour (phân biệt Đón tập trung vs Đón tận nơi của khách) */}
                          {!isHouseDeposit && !isVehicleRental && !isSimPurchase && (booking.meeting_point || booking.customer_pickup_address) && (
                            <div style={{
                              marginTop: '10px',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              backgroundColor: booking.pickup_type === 'customer_location' ? '#f0fdf4' : '#eff6ff',
                              border: booking.pickup_type === 'customer_location' ? '1px solid #bbf7d0' : '1px solid #bfdbfe',
                              fontSize: '0.79rem',
                              color: booking.pickup_type === 'customer_location' ? '#166534' : '#1e40af'
                            }}>
                              <strong>
                                {booking.pickup_type === 'customer_location' ? '🚕 Đón tận nơi tại:' : '🚌 Điểm tập trung:'}
                              </strong>{' '}
                              {booking.pickup_type === 'customer_location'
                                ? tr(booking.customer_pickup_address)
                                : tr(booking.meeting_point)}
                            </div>
                          )}

                          <div style={{ marginTop: '6px', fontSize: '0.78rem', color: '#1d4ed8', fontWeight: 600 }}>
                            {t('my_bookings.reference_code', 'Mã đối soát')}: <strong style={{ color: '#1e40af' }}>{booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`}</strong>
                          </div>

                          {/* Hộp nhắc hạn 2 ngày (48h) khiếu nại hoặc tự động hoàn thành sau khi NCC hoàn tất dịch vụ */}
                          {booking.status === 'confirmed' && booking.provider_completed && !booking.is_disputed && booking.dispute_deadline_at && (
                            <div style={{
                              marginTop: '8px',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              backgroundColor: '#fffbeb',
                              border: '1px solid #fde68a',
                              fontSize: '0.78rem',
                              color: '#92400e',
                              lineHeight: 1.45
                            }}>
                              ⏳ <strong>Nhà cung cấp đã báo hoàn thành dịch vụ:</strong> Bạn có <strong>02 ngày</strong> (đến{' '}
                              <strong>{new Date(booking.dispute_deadline_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}</strong>)
                              {' '}để bấm <em>"Hoàn thành chuyến đi"</em> hoặc <em>"Khiếu nại hoàn tiền"</em> nếu gặp sự cố. Qua thời hạn này, hệ thống sẽ tự động hoàn thành chuyến đi.
                            </div>
                          )}

                          {booking.status === 'completed' && booking.customer_auto_completed && (
                            <div style={{
                              marginTop: '8px',
                              padding: '7px 12px',
                              borderRadius: '8px',
                              backgroundColor: '#f0fdf4',
                              border: '1px solid #bbf7d0',
                              fontSize: '0.77rem',
                              color: '#166534',
                              fontWeight: 600
                            }}>
                              ✓ Hệ thống đã tự động hoàn thành chuyến đi sau 02 ngày kể từ khi dịch vụ kết thúc không phát sinh khiếu nại.
                            </div>
                          )}
                        </div>

                        {/* Price & Actions */}
                        <div style={{ textAlign: 'right', minWidth: '180px' }}>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{t('my_bookings.total_amount', 'Tổng tiền thanh toán')}:</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#e11d48', marginTop: '2px' }}>
                            {formatVND(booking.total_amount)}
                          </div>

                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => handleOpenBill(booking)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '7px 12px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#fff',
                                color: '#334155',
                                fontSize: '0.8rem',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              <Receipt size={14} /> {t('my_bookings.view_bill', 'Xem Bill')}
                            </button>

                            {/* Nút tải nhanh Vé điện tử PDF kèm mã QR cho đơn đã thanh toán */}
                            {isConfirmed && (
                              <button
                                onClick={() => handleDownloadETicket(booking)}
                                disabled={downloadingPdfId === booking.id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '7px 12px',
                                  borderRadius: '6px',
                                  border: '1px solid #0f172a',
                                  backgroundColor: downloadingPdfId === booking.id ? '#475569' : '#0f172a',
                                  color: '#ffffff',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: downloadingPdfId === booking.id ? 'not-allowed' : 'pointer'
                                }}
                                title={t('booking_modals.download_eticket_pdf', 'Tải Vé PDF (kèm QR)')}
                              >
                                <Download size={14} />{' '}
                                {downloadingPdfId === booking.id
                                  ? t('booking_modals.downloading_pdf', 'Đang xuất PDF...')
                                  : t('my_bookings.download_eticket', 'Vé PDF (QR)')}
                              </button>
                            )}

                            {/* Nút chỉ đường Google Maps khi đơn đã thanh toán thành công */}
                            {isConfirmed && (
                              <button
                                onClick={() => {
                                  const targetLoc =
                                    booking.pickup_location ||
                                    booking.customer_pickup_address ||
                                    booking.unlocked_address ||
                                    booking.meeting_point ||
                                    booking.tour_meeting_point ||
                                    booking.tour_region_name ||
                                    'Việt Nam';
                                  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(targetLoc)}`, '_blank', 'noopener,noreferrer');
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '7px 12px',
                                  borderRadius: '6px',
                                  border: '1px solid #bfdbfe',
                                  backgroundColor: '#eff6ff',
                                  color: '#1d4ed8',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer'
                                }}
                                title="Mở bản đồ Google Maps chỉ đường tới điểm đón/điểm hẹn"
                              >
                                <MapPin size={14} color="#2563eb" />{' '}
                                {booking.pickup_type === 'customer_location'
                                  ? t('my_bookings.pickup_maps', 'Vị trí đón Maps')
                                  : t('my_bookings.directions_maps', 'Chỉ đường Maps')}
                              </button>
                            )}

                            {isAwaiting && (
                              <>
                                {booking.payment_expires_at && (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    backgroundColor: '#fff7ed',
                                    border: '1px solid #fed7aa',
                                    color: '#c2410c',
                                    fontSize: '0.76rem',
                                    fontWeight: 700
                                  }}>
                                      <Clock size={13} /> {t('my_bookings.held_until', 'Giữ chỗ tới')} {new Date(booking.payment_expires_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  )}
                                <button
                                  onClick={() => handleOpenPaymentQR(booking)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '7px 14px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    backgroundColor: '#2563eb',
                                    color: '#fff',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 4px rgba(37, 99, 235, 0.25)'
                                  }}
                                >
                                  <CreditCard size={14} /> {t('my_bookings.pay_now', 'Thanh toán ngay')}
                                </button>

                                <button
                                  onClick={() => handleCancelBooking(booking)}
                                  disabled={cancellingId === booking.id}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '7px 12px',
                                    borderRadius: '6px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fef2f2',
                                    color: '#dc2626',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                  }}
                                >
                                  <Trash2 size={13} />
                                  {cancellingId === booking.id ? t('my_bookings.cancelling', 'Đang hủy...') : t('my_bookings.cancel_hold', 'Hủy giữ chỗ')}
                                </button>
                              </>
                            )}

                            {booking.status === 'confirmed' && (() => {
                              const preview = booking.refund_preview;
                              const canCancelNow = preview ? preview.can_cancel : false;
                              const rate = preview?.refund_rate ?? 0;

                              return (
                                <>
                                  {/* Nút Hoàn thành chuyến đi - CHỈ HIỂN THỊ KHI NCC ĐÃ BẤM HOÀN THÀNH */}
                                  {booking.provider_completed ? (
                                    <button
                                      onClick={() => handleCompleteBooking(booking)}
                                      disabled={completingId === booking.id}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '7px 12px',
                                        borderRadius: '6px',
                                        border: '1px solid #a7f3d0',
                                        backgroundColor: '#ecfdf5',
                                        color: '#059669',
                                        fontSize: '0.8rem',
                                        fontWeight: 700,
                                        cursor: 'pointer'
                                      }}
                                    >
                                      <CheckCircle2 size={13} />
                                      {completingId === booking.id ? t('common.saving', 'Đang lưu...') : t('my_bookings.complete_trip', 'Hoàn thành chuyến đi')}
                                    </button>
                                  ) : (
                                    <span
                                      title={
                                        isHouseDeposit
                                          ? 'Chủ nhà chưa xác nhận bàn giao nhà. Nút hoàn tất sẽ mở sau khi Nhà cung cấp xác nhận.'
                                          : isVehicleRental
                                          ? 'Chủ xe chưa xác nhận bàn giao xe. Nút hoàn tất sẽ mở sau khi Nhà cung cấp xác nhận.'
                                          : isSimPurchase
                                          ? 'Nhà cung cấp chưa xác nhận hoàn tất giao SIM. Bạn có thể xem mã kích hoạt eSIM ngay bên trên.'
                                          : 'Nhà cung cấp chưa bấm xác nhận hoàn tất dịch vụ. Nút hoàn thành chuyến đi sẽ mở sau khi Nhà cung cấp xác nhận.'
                                      }
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '6px 10px',
                                        borderRadius: '6px',
                                        backgroundColor: '#f8fafc',
                                        color: '#64748b',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        border: '1px solid #e2e8f0'
                                      }}
                                    >
                                      <Clock size={12} color="#94a3b8" />
                                      {isHouseDeposit
                                        ? t('my_bookings.wait_house_handover', 'Chờ Nhà cung cấp bàn giao nhà')
                                        : isVehicleRental
                                        ? t('my_bookings.wait_vehicle_handover', 'Chờ Nhà cung cấp bàn giao xe')
                                        : isSimPurchase
                                        ? t('my_bookings.wait_sim_handover', 'Chờ Nhà cung cấp xác nhận giao SIM')
                                        : t('my_bookings.wait_tour_complete', 'Chờ Nhà cung cấp hoàn tất tour')}
                                    </span>
                                  )}

                                  {canCancelNow ? (
                                    <button
                                      onClick={() => handleCancelBooking(booking)}
                                      disabled={cancellingId === booking.id}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '7px 12px',
                                        borderRadius: '6px',
                                        border: '1px solid #fed7aa',
                                        backgroundColor: '#fff7ed',
                                        color: '#ea580c',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        cursor: 'pointer'
                                      }}
                                    >
                                      <XCircle size={13} />
                                      {cancellingId === booking.id ? t('common.processing', 'Đang xử lý...') : `${t('my_bookings.cancel_refund', 'Hủy & Hoàn')} ${rate}%`}
                                    </button>
                                  ) : (
                                    <span
                                      title={preview?.reason || t('my_bookings.cancel_locked_tip', 'Đã qua thời hạn hủy hoàn tiền tự động')}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '6px 10px',
                                        borderRadius: '6px',
                                        backgroundColor: '#f1f5f9',
                                        color: '#64748b',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        border: '1px dashed #cbd5e1'
                                      }}
                                    >
                                      <AlertCircle size={12} color="#f59e0b" />
                                      {t('my_bookings.cancel_locked', 'Đã khóa hủy tự động')}
                                    </span>
                                  )}
                                </>
                              );
                            })()}

                            {/* Nút Báo cáo sự cố / Khiếu nại hoàn tiền (Mở sau giờ khởi hành & trong 2 ngày sau khi dịch vụ hoàn thành) */}
                            {(booking.status === 'confirmed' || booking.status === 'completed') && (
                              booking.is_disputed ? (
                                <button
                                  onClick={() => setDisputeTargetBooking(booking)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '7px 12px',
                                    borderRadius: '6px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fef2f2',
                                    color: '#dc2626',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                  title="Xem tiến độ xử lý khiếu nại của Sàn"
                                >
                                  <AlertTriangle size={13} /> {t('my_bookings.disputing', 'Đang khiếu nại')}
                                </button>
                              ) : booking.can_dispute === true ? (
                                <button
                                  onClick={() => setDisputeTargetBooking(booking)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '7px 12px',
                                    borderRadius: '6px',
                                    border: '1px solid #fed7aa',
                                    backgroundColor: '#fffaf5',
                                    color: '#ea580c',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                  title={t('my_bookings.dispute_tip', 'Gửi khiếu nại kèm dẫn chứng yêu cầu hoàn tiền nếu dịch vụ không đúng mô tả')}
                                >
                                  <AlertTriangle size={13} /> {t('my_bookings.dispute_btn', 'Khiếu nại / Hoàn tiền')}
                                </button>
                              ) : (booking.status === 'confirmed' && booking.service_start_at && new Date() < new Date(booking.service_start_at)) ? (
                                <span
                                  title={booking.can_dispute_reason || t('my_bookings.dispute_after_start_tip', 'Quyền bấm khiếu nại sẽ tự động mở sau giờ khởi hành')}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    backgroundColor: '#f8fafc',
                                    color: '#64748b',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                    border: '1px solid #e2e8f0'
                                  }}
                                >
                                  <Clock size={12} color="#94a3b8" />
                                  {t('my_bookings.dispute_after', 'Mở khiếu nại sau')} {booking.departure_time || ''}
                                </span>
                              ) : null
                            )}

                            {/* Nút Đánh giá 1-5 sao sau khi Booking COMPLETED (Chức năng #9) */}
                            {booking.status === 'completed' && (
                              booking.review ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '7px 12px',
                                    borderRadius: '6px',
                                    backgroundColor: '#fef3c7',
                                    border: '1px solid #fde68a',
                                    color: '#b45309',
                                    fontSize: '0.8rem',
                                    fontWeight: 800
                                  }}
                                >
                                  <Star size={13} fill="#f59e0b" color="#f59e0b" />
                                  {t('my_bookings.reviewed', 'Đã đánh giá')} {booking.review.rating}/5
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setReviewTargetBooking(booking)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '7px 14px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                    color: '#ffffff',
                                    fontSize: '0.8rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.35)'
                                  }}
                                >
                                  <Star size={14} fill="#ffffff" /> {t('my_bookings.review_btn', 'Đánh giá dịch vụ')}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* TAB 2: HỘP THƯ HỎI ĐÁP CHỦ NHÀ (INQUIRIES / CONTACT REQUESTS) */
          <div>
            <div style={{
              padding: '14px 18px',
              borderRadius: '12px',
              backgroundColor: '#f0f9ff',
              border: '1px solid #bae6fd',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.85rem',
              color: '#0c4a6e'
            }}>
              <Lock size={18} color="#0284c7" style={{ flexShrink: 0 }} />
              <span>
                <strong>Bảo vệ Giao dịch trên Sàn:</strong> Khi chủ nhà phản hồi xác nhận còn phòng, bạn có thể bấm <strong>&ldquo;Đặt cọc giữ chỗ ngay&rdquo;</strong> bên dưới để giữ căn hộ qua Ký quỹ Sàn (Escrow) và mở khóa địa chỉ chi tiết.
              </span>
            </div>

            {inquiriesLoading ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#0284c7' }} />
                Đang tải hộp thư hỏi đáp của bạn...
              </div>
            ) : inquiries.length === 0 ? (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '60px 20px',
                textAlign: 'center',
                border: '1px dashed #cbd5e1'
              }}>
                <MessageSquare size={52} style={{ color: '#cbd5e1', margin: '0 auto 14px', display: 'block' }} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>Chưa có câu hỏi tư vấn nào</h3>
                <p style={{ margin: '6px 0 20px', fontSize: '0.88rem', color: '#64748b', maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
                  Khi xem chi tiết căn hộ hoặc dịch vụ, bạn có thể bấm <strong>&ldquo;Hỏi Chủ nhà / Kiểm tra phòng trống&rdquo;</strong> để nhận tư vấn trực tiếp tại đây.
                </p>
                <Link
                  to="/services?service_type=house"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    backgroundColor: '#0284c7',
                    color: '#fff',
                    textDecoration: 'none',
                    fontWeight: 700,
                    fontSize: '0.9rem'
                  }}
                >
                  Tìm kiếm Căn hộ ngay <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {inquiries.map((req) => {
                  const isResponded = req.status === 'responded';
                  const isConverted = req.status === 'converted';

                  return (
                    <div
                      key={req.id}
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '14px',
                        border: isResponded ? '2px solid #0284c7' : '1px solid #e2e8f0',
                        overflow: 'hidden',
                        boxShadow: isResponded ? '0 8px 24px rgba(2, 132, 199, 0.08)' : '0 1px 3px rgba(0,0,0,0.02)'
                      }}
                    >
                      {/* Top Header */}
                      <div style={{
                        padding: '12px 20px',
                        backgroundColor: isResponded ? '#f0f9ff' : '#f8fafc',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                            YÊU CẦU #{req.id}
                          </span>
                          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            • Gửi lúc: {new Date(req.created_at).toLocaleString('vi-VN')}
                          </span>
                          <span style={{ fontSize: '0.78rem', color: '#0369a1', fontWeight: 700 }}>
                            • Đối tác: {req.provider_business_name}
                          </span>
                        </div>

                        <div>
                          {isConverted ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 12px',
                              borderRadius: '20px',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              backgroundColor: '#ecfdf5',
                              color: '#059669',
                              border: '1px solid #a7f3d0'
                            }}>
                              <CheckCircle2 size={13} /> 🎉 {req.service_type === 'tour' ? 'Đã đặt Tour trên Sàn' : 'Đã đặt cọc giữ chỗ trên Sàn'}
                            </span>
                          ) : isResponded ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 12px',
                              borderRadius: '20px',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              backgroundColor: '#e0f2fe',
                              color: '#0284c7',
                              border: '1px solid #7dd3fc'
                            }}>
                              <CheckCircle2 size={13} /> ✅ {req.service_type === 'house' ? 'Chủ nhà đã phản hồi & Xác nhận phòng' : 'Nhà cung cấp đã phản hồi tư vấn'}
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 12px',
                              borderRadius: '20px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              backgroundColor: '#fefce8',
                              color: '#d97706',
                              border: '1px solid #fef08a'
                            }}>
                              <Clock size={13} /> ⏳ Đang chờ nhà cung cấp phản hồi
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Main Content */}
                      <div style={{ padding: '20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                          <div>
                            <Link
                              to={`/services/${req.service_id}`}
                              style={{
                                fontSize: '1.08rem',
                                fontWeight: 800,
                                color: '#0f172a',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              {tr(req.service_title)} <ExternalLink size={14} color="#0284c7" />
                            </Link>
                            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '6px', fontSize: '0.82rem', color: '#475569' }}>
                              {req.move_in_date && (
                                <span>🗓 <strong>{req.service_type === 'tour' ? 'Ngày dự kiến khởi hành:' : 'Ngày dự kiến nhận nhà:'}</strong> {new Date(req.move_in_date).toLocaleDateString('vi-VN')}</span>
                              )}
                              {req.lease_months && req.service_type === 'house' && (
                                <span>⏳ <strong>Thời hạn thuê dự kiến:</strong> {req.lease_months} tháng</span>
                              )}
                              {req.deposit_amount && req.service_type === 'house' && (
                                <span>🔒 <strong>Tiền cọc giữ chỗ:</strong> {formatVND(req.deposit_amount)}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Câu hỏi của khách */}
                        <div style={{
                          padding: '12px 16px',
                          borderRadius: '10px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          fontSize: '0.88rem',
                          color: '#334155',
                          marginBottom: req.provider_note ? '14px' : '0'
                        }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>
                            Câu hỏi của bạn gửi Đối tác:
                          </div>
                          <div style={{ whiteSpace: 'pre-line', lineHeight: 1.5 }}>{tr(req.message)}</div>
                        </div>

                        {/* PHẢN HỒI TỪ CHỦ NHÀ / ĐỐI TÁC (PROVIDER NOTE) */}
                        {req.provider_note ? (
                          <div style={{
                            padding: '16px',
                            borderRadius: '12px',
                            backgroundColor: '#ecfdf5',
                            border: '1.5px solid #6ee7b7',
                            color: '#064e3b'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#047857', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <CheckCircle2 size={16} /> Phản hồi chính thức từ {req.provider_business_name}:
                              </span>
                              {req.updated_at && (
                                <span style={{ fontSize: '0.75rem', color: '#059669' }}>
                                  {new Date(req.updated_at).toLocaleString('vi-VN')}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.92rem', lineHeight: 1.55, whiteSpace: 'pre-line', fontWeight: 500 }}>
                              {tr(req.provider_note)}
                            </div>
                          </div>
                        ) : (
                          <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>
                            Nhà cung cấp đang kiểm tra yêu cầu của bạn và sẽ gửi phản hồi tại đây.
                          </div>
                        )}

                        {/* NÚT HÀNH ĐỘNG ĐẶT CỌC GIỮ CHỖ / ĐẶT TOUR NGAY TRÊN PHIẾU HỎI ĐÁP */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'flex-end',
                          alignItems: 'center',
                          gap: '10px',
                          marginTop: '16px',
                          paddingTop: '14px',
                          borderTop: '1px solid #f1f5f9',
                          flexWrap: 'wrap'
                        }}>
                          <Link
                            to={`/services/${req.service_id}`}
                            style={{
                              padding: '9px 14px',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#334155',
                              textDecoration: 'none',
                              fontSize: '0.83rem',
                              fontWeight: 700
                            }}
                          >
                            {req.service_type === 'tour' ? 'Xem chi tiết & Đặt Tour' : 'Xem chi tiết dịch vụ'}
                          </Link>

                          {req.service_type === 'house' && !isConverted && (
                            <button
                              type="button"
                              onClick={() =>
                                setDepositTargetInquiry({
                                  reqId: req.id,
                                  moveInDate: req.move_in_date || '',
                                  leaseMonths: req.lease_months || req.min_lease_months || 1,
                                  service: {
                                    id: req.service_id,
                                    title: req.service_title,
                                    price: req.service_price,
                                    deposit_amount: req.deposit_amount,
                                    min_lease_months: req.min_lease_months || 1,
                                    provider_business_name: req.provider_business_name,
                                    region_name: req.region_name
                                  }
                                })
                              }
                              style={{
                                padding: '9px 18px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: '#0284c7',
                                color: '#ffffff',
                                fontSize: '0.85rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
                              }}
                            >
                              <ShieldCheck size={16} /> Đặt cọc giữ chỗ ngay (Escrow)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bill Modal */}
      <BookingBillModal
        isOpen={isBillModalOpen}
        booking={selectedBillBooking}
        onClose={() => setIsBillModalOpen(false)}
        onOpenPaymentQR={handleOpenPaymentQR}
      />

      {/* Review Modal (Chức năng #9) */}
      <BookingReviewModal
        isOpen={!!reviewTargetBooking}
        booking={reviewTargetBooking}
        onClose={() => setReviewTargetBooking(null)}
        onSubmitted={() => fetchBookings()}
      />

      {/* VietQR Payment Modal */}
      <BookingPaymentModal
        isOpen={isPaymentModalOpen}
        booking={activePaymentBooking}
        onClose={() => {
          setIsPaymentModalOpen(false);
          fetchBookings();
          fetchInquiries();
        }}
      />

      {/* House Deposit Modal mở trực tiếp từ Phiếu hỏi đáp */}
      <HouseDepositModal
        isOpen={!!depositTargetInquiry}
        onClose={() => setDepositTargetInquiry(null)}
        service={depositTargetInquiry?.service}
        initialMoveInDate={depositTargetInquiry?.moveInDate}
        contactRequestId={depositTargetInquiry?.reqId}
        onOpenPaymentModal={(newBooking) => {
          setDepositTargetInquiry(null);
          fetchBookings();
          fetchInquiries();
          handleSwitchSection('bookings');
          handleOpenPaymentQR(newBooking);
        }}
        onSuccess={() => {
          setDepositTargetInquiry(null);
          fetchBookings();
          fetchInquiries();
          handleSwitchSection('bookings');
        }}
      />

      {/* Customer Dispute / Incident Report Modal */}
      <CustomerDisputeModal
        isOpen={!!disputeTargetBooking}
        booking={disputeTargetBooking}
        onClose={() => setDisputeTargetBooking(null)}
        onSuccess={() => fetchBookings()}
      />
    </div>
  );
}
