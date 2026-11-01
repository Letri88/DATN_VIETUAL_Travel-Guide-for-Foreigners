import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Calendar, Users, MapPin, Building2, Home, Clock, CheckCircle2, 
  XCircle, Receipt, CreditCard, AlertCircle, Compass, 
  RefreshCw, Search, ArrowRight, ShieldCheck, Trash2 
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserBookings, cancelBooking } from '../api/bookings';
import { useAuth } from '../context/AuthContext';
import BookingPaymentModal from '../components/BookingPaymentModal';
import BookingBillModal from '../components/BookingBillModal';

export default function MyBookingsPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, awaiting_payment: 0, confirmed: 0, cancelled: 0 });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  // Modals state
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [activePaymentBooking, setActivePaymentBooking] = useState(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để xem danh sách đơn đặt tour của bạn.');
      navigate('/login');
      return;
    }
    fetchBookings();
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

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchBookings();
  };

  const handleCancelBooking = async (booking) => {
    const isPaid = booking.status === 'confirmed';

    if (isPaid) {
      const todayZero = new Date();
      todayZero.setHours(0, 0, 0, 0);
      const depZero = new Date(booking.departure_date);
      depZero.setHours(0, 0, 0, 0);
      const daysUntilDep = Math.round((depZero - todayZero) / (1000 * 60 * 60 * 24));

      if (daysUntilDep < 2) {
        toast.error(`Chính sách hủy tour: Khách hàng chỉ được hoàn tiền trước ngày khởi hành tối thiểu 2 ngày. Tour này khởi hành ngày ${new Date(booking.departure_date).toLocaleDateString('vi-VN')} (còn ${daysUntilDep < 0 ? 0 : daysUntilDep} ngày). Vui lòng liên hệ Hỗ trợ khách hàng nếu có sự cố khẩn cấp.`);
        return;
      }
    }

    const confirmMsg = isPaid
      ? `Bạn có chắc chắn muốn hủy đơn tour #${booking.id} (${booking.tour_title})?\n\nChuyến đi khởi hành ngày ${new Date(booking.departure_date).toLocaleDateString('vi-VN')} (Đủ điều kiện hoàn tiền trước tối thiểu 2 ngày).\nSố tiền ${formatVND(booking.total_amount)} sẽ được HOÀN TRẢ 100% NGAY LẬP TỨC vào Ví Vietual của bạn.`
      : `Bạn có chắc chắn muốn hủy đơn giữ chỗ #${booking.id}? Chỗ ngồi sẽ được hoàn trả cho những du khách khác.`;

    if (!window.confirm(confirmMsg)) {
      return;
    }

    try {
      setCancellingId(booking.id);
      const res = await cancelBooking(booking.id);
      toast.success(res.message || 'Đã hủy đơn đặt tour thành công.');
      await fetchBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Hủy đơn thất bại. Vui lòng thử lại.');
    } finally {
      setCancellingId(null);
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

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '85vh', padding: '36px 16px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        {/* PAGE HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 10px', borderRadius: '20px', backgroundColor: '#e0f2fe', color: '#0284c7', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
              <ShieldCheck size={14} /> GIAO DỊCH BẢO HỘ TRUNG GIAN ESCROW
            </div>
            <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
              Đơn đặt tour & Hóa đơn của tôi
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: '#64748b' }}>
              Theo dõi tình trạng giữ chỗ, xem lại hóa đơn điện tử hoặc thanh toán qua mã VietQR an toàn.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={fetchBookings}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Làm mới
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
              <Compass size={16} /> Đặt thêm Tour
            </Link>
          </div>
        </div>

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
              { id: 'all', label: 'Tất cả đơn', count: counts.all },
              { id: 'awaiting_payment', label: 'Chờ thanh toán', count: (counts.awaiting_payment || 0) + (counts.pending || 0) },
              { id: 'confirmed', label: 'Đã xác nhận', count: counts.confirmed },
              { id: 'refunded', label: 'Đã hoàn tiền', count: counts.refunded },
              { id: 'cancelled', label: 'Đã hủy', count: counts.cancelled },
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
                placeholder="Tìm theo tên tour hoặc mã #..."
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
            Đang tải danh sách đơn đặt tour của bạn...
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
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>Chưa có đơn đặt tour nào</h3>
            <p style={{ margin: '6px 0 20px', fontSize: '0.88rem', color: '#64748b', maxWidth: '400px', marginLeft: 'auto', marginRight: 'auto' }}>
              Bạn chưa có đơn đặt tour nào phù hợp với bộ lọc hiện tại. Hãy khám phá và đặt tour để trải nghiệm văn hóa Việt Nam!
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
              Khám phá các Tour hấp dẫn <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {bookings.map((booking) => {
              const isConfirmed = booking.status === 'confirmed';
              const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
              const isCancelled = booking.status === 'cancelled';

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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                        MÃ ĐƠN: #{booking.id}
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
                    {/* Image */}
                    {booking.tour_image ? (
                      <img
                        src={booking.tour_image}
                        alt={booking.tour_title}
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
                        TOUR
                      </div>
                    )}

                    {/* Info */}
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
                        {booking.tour_title}
                      </Link>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '8px', fontSize: '0.82rem', color: '#64748b' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <MapPin size={14} color="#e11d48" /> {booking.tour_region_name || 'Việt Nam'}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Building2 size={14} color="#0284c7" /> {booking.provider_business_name}
                        </span>
                        {booking.booking_type === 'house_deposit' ? (
                          <>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                              <Calendar size={14} color="#7c3aed" /> Nhận nhà: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                              <Building2 size={14} color="#059669" /> Thuê: {booking.lease_duration_months || 1} tháng
                            </span>
                          </>
                        ) : (
                          <>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                              <Calendar size={14} color="#2563eb" /> Khởi hành: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0f172a', fontWeight: 600 }}>
                              <Users size={14} color="#059669" /> {booking.quantity} khách
                            </span>
                          </>
                        )}
                      </div>

                      <div style={{ marginTop: '6px', fontSize: '0.78rem', color: '#1d4ed8', fontWeight: 600 }}>
                        Nội dung chuyển khoản: <strong style={{ color: '#1e40af' }}>{booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`}</strong>
                      </div>
                    </div>

                    {/* Price & Actions */}
                    <div style={{ textAlign: 'right', minWidth: '180px' }}>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Tổng tiền thanh toán:</div>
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
                          <Receipt size={14} /> Xem Bill
                        </button>

                        {isAwaiting && (
                          <>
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
                              <CreditCard size={14} /> Thanh toán ngay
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
                              title="Hủy đơn giữ chỗ này"
                            >
                              <Trash2 size={13} />
                              {cancellingId === booking.id ? 'Đang hủy...' : 'Hủy giữ chỗ'}
                            </button>
                          </>
                        )}

                        {booking.status === 'confirmed' && (() => {
                          const todayZero = new Date();
                          todayZero.setHours(0, 0, 0, 0);
                          const depZero = new Date(booking.departure_date);
                          depZero.setHours(0, 0, 0, 0);
                          const daysDiff = Math.round((depZero - todayZero) / (1000 * 60 * 60 * 24));

                          if (daysDiff >= 2) {
                            return (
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
                                title={`Hủy chuyến trước ${daysDiff} ngày & hoàn 100% tiền vào Ví Vietual`}
                              >
                                <XCircle size={13} />
                                {cancellingId === booking.id ? 'Đang xử lý...' : `Hủy tour & Hoàn tiền (Còn ${daysDiff} ngày)`}
                              </button>
                            );
                          } else if (daysDiff >= 0) {
                            return (
                              <span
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
                                title="Theo chính sách, tour khởi hành trong vòng dưới 2 ngày không hỗ trợ hủy tự động"
                              >
                                <AlertCircle size={12} color="#f59e0b" />
                                Hết hạn hoàn tiền (&lt;2 ngày)
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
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

      {/* VietQR Payment Modal */}
      <BookingPaymentModal
        isOpen={isPaymentModalOpen}
        booking={activePaymentBooking}
        onClose={() => {
          setIsPaymentModalOpen(false);
          fetchBookings();
        }}
      />
    </div>
  );
}
