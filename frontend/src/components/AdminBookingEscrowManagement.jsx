import React, { useEffect, useState } from 'react';
import { 
  Receipt, ShieldCheck, CheckCircle2, Clock, XCircle, 
  Search, RefreshCw, Filter, DollarSign, Wallet, Building2, 
  User, Calendar, Users, Eye, AlertCircle, ArrowUpRight, Check 
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserBookings, confirmBookingPayment } from '../api/bookings';
import BookingBillModal from './BookingBillModal';

export default function AdminBookingEscrowManagement() {
  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, awaiting_payment: 0, confirmed: 0, cancelled: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [confirmingId, setConfirmingId] = useState(null);

  // Bill modal preview
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchBookings = async (targetPage = page) => {
    try {
      setLoading(true);
      const params = {
        scope: 'all',
        page: targetPage,
        page_size: 15
      };
      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }
      if (search.trim()) {
        params.search = search.trim();
      }

      const res = await getUserBookings(params);
      setBookings(res.results || []);
      if (res.counts) {
        setCounts(res.counts);
      }
      if (res.total_pages) {
        setTotalPages(res.total_pages);
      }
    } catch (err) {
      console.error('Fetch admin bookings error:', err);
      toast.error('Không thể tải danh sách đơn đặt tour quản trị.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings(1);
    setPage(1);
  }, [statusFilter]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBookings(1);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const handleConfirmPayment = async (booking) => {
    if (!window.confirm(`Xác nhận đã nhận đủ số tiền ${Number(booking.total_amount).toLocaleString('vi-VN')} ₫ vào tài khoản ngân hàng của Sàn cho đơn #${booking.id}?`)) {
      return;
    }

    try {
      setConfirmingId(booking.id);
      const res = await confirmBookingPayment(booking.id);
      toast.success(res.message || `Đã xác nhận thanh toán thành công cho đơn #${booking.id}!`);
      await fetchBookings(page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xác nhận thanh toán thất bại.');
    } finally {
      setConfirmingId(null);
    }
  };

  const formatVND = (amount) => {
    return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
  };

  // Tính tổng tiền ước tính
  const confirmedBookings = bookings.filter(b => b.status === 'confirmed');
  const totalCommissionEarned = confirmedBookings.reduce((sum, b) => sum + Number(b.commission_amount || 0), 0);
  const totalEscrowPool = bookings.filter(b => b.status === 'confirmed' && b.payout_status !== 'paid')
                                  .reduce((sum, b) => sum + Number(b.provider_payout_amount || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* HEADER & TOP STATS */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
            Quản lý Đơn đặt tour & Thanh toán Escrow
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
            Đối soát biến động số dư ngân hàng, xác nhận nhận tiền từ du khách và bảo chứng giải ngân cho Nhà cung cấp.
          </p>
        </div>

        <button
          onClick={() => fetchBookings(page)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            backgroundColor: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            color: '#334155',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>

      {/* METRIC CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
        {/* Card 1: Chờ xác nhận */}
        <div 
          onClick={() => setStatusFilter('awaiting_payment')}
          style={{
            backgroundColor: '#fff',
            borderRadius: '12px',
            padding: '16px',
            border: statusFilter === 'awaiting_payment' ? '2px solid #f59e0b' : '1px solid #e2e8f0',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Chờ xác nhận tiền
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', marginTop: '6px' }}>
            {(counts.awaiting_payment || 0) + (counts.pending || 0)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Đơn khách đã/đang quét VietQR</span>
        </div>

        {/* Card 2: Đã thanh toán */}
        <div 
          onClick={() => setStatusFilter('confirmed')}
          style={{
            backgroundColor: '#fff',
            borderRadius: '12px',
            padding: '16px',
            border: statusFilter === 'confirmed' ? '2px solid #16a34a' : '1px solid #e2e8f0',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Đã xác nhận tiền
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#16a34a', marginTop: '6px' }}>
            {counts.confirmed || 0}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Đã xác nhận vào tài khoản sàn</span>
        </div>

        {/* Card 3: Escrow Pool đang giữ */}
        <div style={{
          backgroundColor: '#fff',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Tiền tạm giữ (Escrow)
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0284c7', marginTop: '6px' }}>
            {formatVND(totalEscrowPool)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Chờ giải ngân sau chuyến tour</span>
        </div>

        {/* Card 4: Hoa hồng sàn */}
        <div style={{
          backgroundColor: '#fff',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Hoa hồng sàn thu (10%)
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#f3e8ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#7c3aed', marginTop: '6px' }}>
            {formatVND(totalCommissionEarned)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Doanh thu thuần từ các đơn đã thu</span>
        </div>
      </div>

      {/* SEARCH & FILTERS TOOLBAR */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '16px 20px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: '300px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Tìm theo mã đơn #ID, tên tour hoặc email khách hàng..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'awaiting_payment', label: 'Chờ thanh toán' },
            { id: 'confirmed', label: 'Đã nhận tiền' },
            { id: 'cancelled', label: 'Đã hủy' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: statusFilter === tab.id ? '1px solid #0f172a' : '1px solid #e2e8f0',
                backgroundColor: statusFilter === tab.id ? '#0f172a' : '#fff',
                color: statusFilter === tab.id ? '#fff' : '#475569',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* BOOKINGS TABLE */}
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
            Đang tải dữ liệu đơn đặt tour...
          </div>
        ) : bookings.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <Receipt size={48} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#334155' }}>Không có đơn đặt tour nào</h3>
            <p style={{ margin: '6px 0 0', fontSize: '0.85rem' }}>Không tìm thấy đơn nào khớp với điều kiện lọc hiện tại.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 18px' }}>Mã & Thời gian</th>
                  <th style={{ padding: '14px 16px' }}>Khách hàng</th>
                  <th style={{ padding: '14px 16px' }}>Tour & Chuyến đi</th>
                  <th style={{ padding: '14px 16px' }}>Nhà cung cấp</th>
                  <th style={{ padding: '14px 16px' }}>Phân bổ tài chính (Escrow)</th>
                  <th style={{ padding: '14px 16px' }}>Trạng thái</th>
                  <th style={{ padding: '14px 18px', textAlign: 'right' }}>Thao tác Admin</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => {
                  const isConfirmed = booking.status === 'confirmed';
                  const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
                  const isCancelled = booking.status === 'cancelled';

                  return (
                    <tr key={booking.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                      {/* ID & Date */}
                      <td style={{ padding: '14px 18px' }}>
                        <strong style={{ color: '#0f172a', fontSize: '0.92rem', display: 'block' }}>
                          #{booking.id}
                        </strong>
                        <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          {new Date(booking.booked_at).toLocaleDateString('vi-VN')} {new Date(booking.booked_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>

                      {/* Customer */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <User size={14} color="#0284c7" />
                          <strong style={{ color: '#0f172a' }}>{booking.user_name || 'Du khách'}</strong>
                        </div>
                        <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'block', marginTop: '2px' }}>
                          {booking.user_email}
                        </span>
                      </td>

                      {/* Tour Info */}
                      <td style={{ padding: '14px 16px', maxWidth: '240px' }}>
                        <strong style={{ color: '#0f172a', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={booking.tour_title}>
                          {booking.tour_title}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '2px', display: 'flex', gap: '8px' }}>
                          <span>📅 {new Date(booking.departure_date).toLocaleDateString('vi-VN')}</span>
                          <span>👥 {booking.quantity} khách</span>
                        </div>
                      </td>

                      {/* Provider */}
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#334155', fontWeight: 600 }}>
                          <Building2 size={13} color="#64748b" /> {booking.provider_business_name}
                        </span>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>
                          Giải ngân: <strong style={{ color: booking.payout_status === 'eligible' ? '#059669' : '#64748b' }}>{booking.payout_status_display || booking.payout_status}</strong>
                        </div>
                      </td>

                      {/* Financial Split */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 800, color: '#e11d48', fontSize: '0.95rem' }}>
                          {formatVND(booking.total_amount)}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                          <span>Sàn 10%: <strong style={{ color: '#7c3aed' }}>{formatVND(booking.commission_amount)}</strong></span>
                          <span style={{ marginLeft: '8px' }}>Đối tác: <strong style={{ color: '#0284c7' }}>{formatVND(booking.provider_payout_amount)}</strong></span>
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          backgroundColor: isConfirmed ? '#ecfdf5' : (isCancelled ? '#fef2f2' : '#fefce8'),
                          color: isConfirmed ? '#059669' : (isCancelled ? '#dc2626' : '#d97706')
                        }}>
                          {isConfirmed ? '● Đã nhận tiền' : (isCancelled ? '● Đã hủy' : '● Chờ thanh toán')}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => {
                              setSelectedBillBooking(booking);
                              setIsBillModalOpen(true);
                            }}
                            title="Xem chi tiết hóa đơn"
                            style={{
                              padding: '6px 10px',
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
                            <Eye size={13} /> Bill
                          </button>

                          {isAwaiting && (
                            <button
                              onClick={() => handleConfirmPayment(booking)}
                              disabled={confirmingId === booking.id}
                              title="Xác nhận biến động số dư đã nhận tiền vào tài khoản sàn"
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: '#16a34a',
                                color: '#fff',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                boxShadow: '0 1px 3px rgba(22, 163, 74, 0.3)'
                              }}
                            >
                              <Check size={13} />
                              {confirmingId === booking.id ? 'Đang duyệt...' : 'Xác nhận tiền'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bill Modal Preview */}
      <BookingBillModal
        isOpen={isBillModalOpen}
        booking={selectedBillBooking}
        onClose={() => setIsBillModalOpen(false)}
      />
    </div>
  );
}
