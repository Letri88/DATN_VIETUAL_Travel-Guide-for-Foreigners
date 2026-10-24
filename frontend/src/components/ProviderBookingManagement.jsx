import React, { useEffect, useState } from 'react';
import { 
  Users, Calendar, CreditCard, DollarSign, Wallet, ShieldCheck, 
  CheckCircle2, Clock, XCircle, Search, RefreshCw, Eye, Building2, 
  AlertCircle, ChevronRight, User, MapPin 
} from 'lucide-react';
import { toast } from 'sonner';
import { getProviderBookings } from '../api/bookings';
import BookingBillModal from './BookingBillModal';

export default function ProviderBookingManagement({ providerProfile }) {
  const [bookings, setBookings] = useState([]);
  const [stats, setStats] = useState({
    total_revenue_gross: 0,
    total_commission_deducted: 0,
    unpaid_amount: 0,
    paid_amount: 0,
    total_bookings: 0
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [departureDateFilter, setDepartureDateFilter] = useState('');
  const [search, setSearch] = useState('');

  // Bill preview modal
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (departureDateFilter) params.departure_date = departureDateFilter;

      const res = await getProviderBookings(params);
      setBookings(res.results || []);
      if (res.stats) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error('Fetch provider bookings error:', err);
      toast.error('Không thể tải danh sách khách đặt tour.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [statusFilter, departureDateFilter]);

  const formatVND = (val) => {
    return Number(val || 0).toLocaleString('vi-VN') + ' ₫';
  };

  const filteredBookings = bookings.filter(b => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (b.tour_title && b.tour_title.toLowerCase().includes(q)) ||
      (b.user_name && b.user_name.toLowerCase().includes(q)) ||
      (b.user_email && b.user_email.toLowerCase().includes(q)) ||
      String(b.id).includes(q)
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* FINANCIAL STATS CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
        {/* Card 1: Doanh thu thực nhận sau 10% hoa hồng */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Tổng thu thực nhận (90%)
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#059669', marginTop: '8px' }}>
            {formatVND(Number(stats.unpaid_amount || 0) + Number(stats.paid_amount || 0))}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Sau khi trừ 10% hoa hồng sàn ({formatVND(stats.total_commission_deducted)})
          </span>
        </div>

        {/* Card 2: Tiền chờ Sàn giải ngân */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Chờ sàn giải ngân
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#2563eb', marginTop: '8px' }}>
            {formatVND(stats.unpaid_amount)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Sẽ chuyển khoản sau khi tour hoàn thành
          </span>
        </div>

        {/* Card 3: Tiền đã nhận về tài khoản */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Đã nhận về tài khoản
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#16a34a', marginTop: '8px' }}>
            {formatVND(stats.paid_amount)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Sàn đã hoàn tất chuyển khoản
          </span>
        </div>

        {/* Card 4: Tổng đơn đặt chỗ */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Lượt khách đặt tour
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#d97706', marginTop: '8px' }}>
            {stats.total_bookings} đơn
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Toàn bộ các chuyến tour của bạn
          </span>
        </div>
      </div>

      {/* BANK ACCOUNT PAYOUT NOTICE */}
      <div style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#0284c7', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Building2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
              Tài khoản nhận tiền giải ngân: {providerProfile?.bank_code || 'Chưa cập nhật'} • {providerProfile?.bank_account_no || 'Chưa có STK'}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Chủ tài khoản: <strong>{providerProfile?.bank_account_holder || providerProfile?.business_name}</strong>
            </div>
          </div>
        </div>
        <span style={{ fontSize: '0.78rem', color: '#059669', backgroundColor: '#ecfdf5', padding: '4px 10px', borderRadius: '6px', fontWeight: 600 }}>
          ✓ Vietual Escrow bảo chứng thanh toán
        </span>
      </div>

      {/* TOOLBAR FILTER */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '16px 20px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Tìm theo tên khách, email, tên tour hoặc mã đơn #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px 8px 36px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Date Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Khởi hành:</span>
          <input
            type="date"
            value={departureDateFilter}
            onChange={(e) => setDepartureDateFilter(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              outline: 'none'
            }}
          />
          {departureDateFilter && (
            <button
              onClick={() => setDepartureDateFilter('')}
              style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.8rem', cursor: 'pointer' }}
            >
              Xóa lọc
            </button>
          )}
        </div>

        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            fontSize: '0.85rem',
            outline: 'none',
            backgroundColor: '#fff'
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="confirmed">Đã thanh toán (Sẵn sàng đi tour)</option>
          <option value="awaiting_payment">Chờ khách thanh toán VietQR</option>
          <option value="completed">Tour hoàn tất (Đã giải ngân)</option>
          <option value="refunded">Đã hoàn tiền cho khách</option>
          <option value="cancelled">Đã hủy</option>
        </select>

        <button
          onClick={fetchBookings}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            color: '#334155',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {/* PASSENGER ROSTER & BOOKINGS TABLE */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
      }}>
        {loading ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: '#2563eb' }} />
            Đang tải danh sách khách đặt tour...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <Users size={48} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#334155' }}>Chưa có lượt đặt tour nào</h3>
            <p style={{ margin: '6px 0 0', fontSize: '0.85rem' }}>Chưa có du khách nào đặt chỗ khớp với bộ lọc hiện tại.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 18px' }}>Mã & Ngày đặt</th>
                  <th style={{ padding: '14px 16px' }}>Tour & Khởi hành</th>
                  <th style={{ padding: '14px 16px' }}>Hành khách (Khách đặt)</th>
                  <th style={{ padding: '14px 16px' }}>Phân bổ tài chính</th>
                  <th style={{ padding: '14px 16px' }}>Thanh toán của khách</th>
                  <th style={{ padding: '14px 16px' }}>Giải ngân từ sàn</th>
                  <th style={{ padding: '14px 18px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((booking) => {
                  const isConfirmed = booking.status === 'confirmed';
                  const isCompleted = booking.status === 'completed';
                  const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
                  const isRefunded = booking.status === 'refunded';
                  const isCancelled = booking.status === 'cancelled';

                  return (
                    <tr key={booking.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      {/* ID & Date */}
                      <td style={{ padding: '14px 18px' }}>
                        <strong style={{ color: '#0f172a', fontSize: '0.92rem', display: 'block' }}>
                          #{booking.id}
                        </strong>
                        <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          {new Date(booking.booked_at).toLocaleDateString('vi-VN')}
                        </span>
                      </td>

                      {/* Tour */}
                      <td style={{ padding: '14px 16px', maxWidth: '240px' }}>
                        <strong style={{ color: '#0f172a', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {booking.tour_title}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#2563eb', fontWeight: 600, marginTop: '2px' }}>
                          📅 Khởi hành: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                        </div>
                      </td>

                      {/* Passenger */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <User size={14} color="#0284c7" />
                          <strong style={{ color: '#0f172a' }}>{booking.user_name || 'Khách nước ngoài'}</strong>
                        </div>
                        <span style={{ fontSize: '0.76rem', color: '#64748b', display: 'block' }}>
                          {booking.user_email} • <strong>{booking.quantity} khách</strong>
                        </span>
                      </td>

                      {/* Financial Split */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.95rem' }}>
                          Thực nhận: {formatVND(booking.provider_payout_amount)}
                        </div>
                        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          Giá vé: {formatVND(booking.total_amount)} (Phí sàn: -{formatVND(booking.commission_amount)})
                        </span>
                      </td>

                      {/* Customer Payment Status */}
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          backgroundColor: (isConfirmed || isCompleted) ? '#ecfdf5' : (isRefunded ? '#f5f3ff' : (isCancelled ? '#fef2f2' : '#fefce8')),
                          color: (isConfirmed || isCompleted) ? '#059669' : (isRefunded ? '#7c3aed' : (isCancelled ? '#dc2626' : '#d97706'))
                        }}>
                          {(isConfirmed || isCompleted) ? '● Đã thanh toán' : (isRefunded ? '● Đã hoàn tiền' : (isCancelled ? '● Đã hủy' : '● Chờ thanh toán'))}
                        </span>
                      </td>

                      {/* Payout Status */}
                      <td style={{ padding: '14px 16px' }}>
                        {booking.payout_status === 'paid' ? (
                          <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle2 size={13} /> Đã nhận tiền ({new Date(booking.payout_at).toLocaleDateString('vi-VN')})
                          </span>
                        ) : booking.payout_status === 'eligible' ? (
                          <span style={{ color: '#2563eb', fontWeight: 600, fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={13} /> Sàn giữ (Chờ giải ngân)
                          </span>
                        ) : booking.payout_status === 'refunded' ? (
                          <span style={{ color: '#991b1b', fontSize: '0.78rem' }}>
                            Đã hoàn tiền cho khách
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                            Chờ khách thanh toán
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <button
                          onClick={() => {
                            setSelectedBillBooking(booking);
                            setIsBillModalOpen(true);
                          }}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#fff',
                            color: '#334155',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.78rem',
                            fontWeight: 600
                          }}
                        >
                          <Eye size={13} /> Chi tiết Bill
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bill Preview Modal */}
      <BookingBillModal
        isOpen={isBillModalOpen}
        booking={selectedBillBooking}
        onClose={() => setIsBillModalOpen(false)}
      />
    </div>
  );
}
