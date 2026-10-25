import React, { useEffect, useState } from 'react';
import { 
  Receipt, ShieldCheck, CheckCircle2, Clock, XCircle, 
  Search, RefreshCw, Filter, DollarSign, Wallet, Building2, 
  User, Calendar, Users, Eye, AlertCircle, ArrowUpRight, Check,
  Copy, RotateCcw, X, Zap, Sparkles 
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  getUserBookings, 
  confirmBookingPayment, 
  payoutBooking, 
  refundBooking,
  batchPayoutProvider,
  simulateBankTransfer 
} from '../api/bookings';
import BookingBillModal from './BookingBillModal';

export default function AdminBookingEscrowManagement() {
  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, awaiting_payment: 0, confirmed: 0, cancelled: 0, refunded: 0 });
  const [providersList, setProvidersList] = useState([]);
  const [providerDebtSummary, setProviderDebtSummary] = useState(null);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  
  // Action loading states
  const [confirmingId, setConfirmingId] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Bill modal preview
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  // Payout Modal State
  const [payoutTarget, setPayoutTarget] = useState(null);

  // Refund Modal State
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');

  // Batch Payout Modal State
  const [isBatchPayoutOpen, setIsBatchPayoutOpen] = useState(false);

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
      if (selectedProviderId) {
        params.provider_id = selectedProviderId;
      }

      const res = await getUserBookings(params);
      setBookings(res.results || []);
      if (res.counts) {
        setCounts(res.counts);
      }
      if (res.providers_list) {
        setProvidersList(res.providers_list);
      }
      if (res.provider_debt_summary) {
        setProviderDebtSummary(res.provider_debt_summary);
      } else {
        setProviderDebtSummary(null);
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
  }, [statusFilter, selectedProviderId]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBookings(1);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const handleCopy = (text, label) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}!`);
    }
  };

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

  const handleExecutePayout = async () => {
    if (!payoutTarget) return;
    try {
      setActionLoading(true);
      const res = await payoutBooking(payoutTarget.id);
      toast.success(res.message || `Đã hoàn tất giải ngân cho đối tác!`);
      setPayoutTarget(null);
      await fetchBookings(page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Giải ngân thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExecuteRefund = async () => {
    if (!refundTarget) return;
    if (!refundReason.trim()) {
      toast.error('Vui lòng nhập lý do hoàn tiền.');
      return;
    }
    try {
      setActionLoading(true);
      const res = await refundBooking(refundTarget.id, refundReason.trim());
      toast.success(res.message || `Đã ghi nhận hoàn tiền cho khách hàng thành công!`);
      setRefundTarget(null);
      setRefundReason('');
      await fetchBookings(page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Hoàn tiền thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmBatchPayout = async () => {
    if (!selectedProviderId) return;
    try {
      setActionLoading(true);
      const res = await batchPayoutProvider(selectedProviderId);
      toast.success(res.message || 'Đã giải ngân gộp thành công cho đối tác!');
      setIsBatchPayoutOpen(false);
      await fetchBookings(page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi khi giải ngân gộp.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSimulateTransfer = async (booking) => {
    try {
      setActionLoading(true);
      const res = await simulateBankTransfer(booking.id);
      toast.success(res.message || `Đã giả lập nhận tiền thành công cho đơn #${booking.id}!`);
      await fetchBookings(page);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Giả lập thanh toán thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const formatVND = (amount) => {
    return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
  };

  // Tính tổng tiền ước tính
  const confirmedBookings = bookings.filter(b => b.status === 'confirmed' || b.status === 'completed');
  const totalCommissionEarned = confirmedBookings.reduce((sum, b) => sum + Number(b.commission_amount || 0), 0);
  const totalEscrowPool = bookings.filter(b => b.status === 'confirmed' && b.payout_status === 'eligible')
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
            Đối soát biến động số dư ngân hàng, xác nhận nhận tiền từ du khách, quản lý công nợ và giải ngân cho Nhà cung cấp.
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

        {/* Card 2: Tiền tạm giữ (Escrow Pool) */}
        <div style={{
          backgroundColor: '#fff',
          borderRadius: '12px',
          padding: '16px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              Sàn đang giữ (Escrow)
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0284c7', marginTop: '6px' }}>
            {formatVND(totalEscrowPool)}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Tiền 90% chuẩn bị giải ngân sau tour</span>
        </div>

        {/* Card 3: Công nợ theo Provider được chọn */}
        <div style={{
          backgroundColor: selectedProviderId ? '#eff6ff' : '#fff',
          borderRadius: '12px',
          padding: '16px',
          border: selectedProviderId ? '2px solid #3b82f6' : '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: selectedProviderId ? '#1d4ed8' : '#64748b', textTransform: 'uppercase' }}>
              {selectedProviderId ? 'Còn nợ Provider này' : 'Tổng nợ chưa giải ngân'}
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#dbeafe', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Building2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#2563eb', marginTop: '6px' }}>
            {formatVND(providerDebtSummary ? providerDebtSummary.unpaid_amount : totalEscrowPool)}
          </div>
          <span style={{ fontSize: '0.75rem', color: selectedProviderId ? '#3b82f6' : '#94a3b8' }}>
            {selectedProviderId ? (providerDebtSummary?.provider_info?.business_name || 'Nhà cung cấp đã chọn') : 'Chọn Provider bên dưới để xem riêng'}
          </span>
        </div>

        {/* Card 4: Hoa hồng sàn 10% */}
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
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Doanh thu hoa hồng đã chốt</span>
        </div>
      </div>

      {/* PROVIDER BANK ACCOUNT DETAIL CARD (WHEN FILTERED) */}
      {selectedProviderId && providerDebtSummary?.provider_info && (
        <div style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '12px',
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div>
            <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
              🏢 {providerDebtSummary.provider_info.business_name}
            </strong>
            <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '2px' }}>
              STK nhận tiền giải ngân: <strong>{providerDebtSummary.provider_info.bank_code || 'Chưa có'} - {providerDebtSummary.provider_info.bank_account_no || 'Chưa cập nhật'}</strong> • Chủ thẻ: <strong>{providerDebtSummary.provider_info.bank_account_holder || providerDebtSummary.provider_info.business_name}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', fontSize: '0.85rem', flexWrap: 'wrap' }}>
            <span>Đã thanh toán: <strong style={{ color: '#16a34a' }}>{formatVND(providerDebtSummary.paid_amount)}</strong></span>
            <span>Chưa thanh toán: <strong style={{ color: '#dc2626' }}>{formatVND(providerDebtSummary.unpaid_amount)}</strong></span>
            {Number(providerDebtSummary.unpaid_amount) > 0 && (
              <button
                type="button"
                onClick={() => setIsBatchPayoutOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#7c3aed',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(124, 58, 237, 0.3)'
                }}
              >
                <Zap size={14} /> Giải ngân gộp ({formatVND(providerDebtSummary.unpaid_amount)})
              </button>
            )}
          </div>
        </div>
      )}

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
        gap: '14px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Tìm theo mã đơn #ID, tên tour hoặc email khách..."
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

        {/* Provider Filter Dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Building2 size={15} color="#64748b" />
          <select
            value={selectedProviderId}
            onChange={(e) => setSelectedProviderId(e.target.value)}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              outline: 'none',
              backgroundColor: '#fff',
              maxWidth: '220px'
            }}
          >
            <option value="">Tất cả Nhà cung cấp</option>
            {providersList.map(p => (
              <option key={p.id} value={p.id}>
                {p.business_name}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'awaiting_payment', label: 'Chờ thanh toán' },
            { id: 'confirmed', label: 'Đã nhận tiền' },
            { id: 'refunded', label: 'Đã hoàn tiền' },
            { id: 'cancelled', label: 'Đã hủy' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: statusFilter === tab.id ? '1px solid #0f172a' : '1px solid #e2e8f0',
                backgroundColor: statusFilter === tab.id ? '#0f172a' : '#fff',
                color: statusFilter === tab.id ? '#fff' : '#475569',
                fontSize: '0.82rem',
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
                  <th style={{ padding: '14px 18px' }}>Mã & Memo đối soát</th>
                  <th style={{ padding: '14px 16px' }}>Khách hàng</th>
                  <th style={{ padding: '14px 16px' }}>Tour & Khởi hành</th>
                  <th style={{ padding: '14px 16px' }}>Nhà cung cấp</th>
                  <th style={{ padding: '14px 16px' }}>Phân bổ tài chính</th>
                  <th style={{ padding: '14px 16px' }}>Trạng thái</th>
                  <th style={{ padding: '14px 18px', textAlign: 'right' }}>Thao tác Admin</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => {
                  const isConfirmed = booking.status === 'confirmed';
                  const isCompleted = booking.status === 'completed';
                  const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
                  const isRefunded = booking.status === 'refunded';
                  const isCancelled = booking.status === 'cancelled';
                  const memo = booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`;

                  return (
                    <tr key={booking.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      {/* ID & Memo */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong style={{ color: '#0f172a', fontSize: '0.92rem' }}>
                            #{booking.id}
                          </strong>
                          <button
                            onClick={() => handleCopy(memo, 'Nội dung đối soát')}
                            title="Sao chép nội dung chuyển khoản để tìm trên App ngân hàng"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#0284c7',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'inline-flex'
                            }}
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                        <span style={{ fontSize: '0.74rem', color: '#1d4ed8', fontWeight: 700, display: 'block', marginTop: '2px' }}>
                          {memo}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          {new Date(booking.booked_at).toLocaleDateString('vi-VN')}
                        </span>
                      </td>

                      {/* Customer */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <User size={13} color="#0284c7" />
                          <strong style={{ color: '#0f172a' }}>{booking.user_name || 'Du khách'}</strong>
                        </div>
                        <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'block', marginTop: '2px' }}>
                          {booking.user_email}
                        </span>
                        {booking.customer_transferred_at && isAwaiting && (
                          <span style={{ fontSize: '0.72rem', color: '#1d4ed8', backgroundColor: '#eff6ff', padding: '1px 6px', borderRadius: '4px', fontWeight: 600, display: 'inline-block', marginTop: '2px' }}>
                            ✓ Khách đã báo chuyển khoản
                          </span>
                        )}
                      </td>

                      {/* Tour Info */}
                      <td style={{ padding: '14px 16px', maxWidth: '220px' }}>
                        <strong style={{ color: '#0f172a', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={booking.tour_title}>
                          {booking.tour_title}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '2px' }}>
                          📅 {new Date(booking.departure_date).toLocaleDateString('vi-VN')} • 👥 {booking.quantity} vé
                        </div>
                      </td>

                      {/* Provider */}
                      <td style={{ padding: '14px 16px' }}>
                        <strong style={{ color: '#0f172a', display: 'block' }}>{booking.provider_business_name}</strong>
                        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          STK: {booking.provider_bank_code || '---'} {booking.provider_bank_account_no}
                        </span>
                      </td>

                      {/* Financial Split */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 800, color: '#e11d48', fontSize: '0.95rem' }}>
                          {formatVND(booking.total_amount)}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                          <span>Sàn 10%: <strong style={{ color: '#7c3aed' }}>{formatVND(booking.commission_amount)}</strong></span>
                          <span style={{ marginLeft: '6px' }}>Đối tác: <strong style={{ color: '#059669' }}>{formatVND(booking.provider_payout_amount)}</strong></span>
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
                          backgroundColor: (isConfirmed || isCompleted) ? '#ecfdf5' : (isRefunded ? '#f5f3ff' : (isCancelled ? '#fef2f2' : '#fefce8')),
                          color: (isConfirmed || isCompleted) ? '#059669' : (isRefunded ? '#7c3aed' : (isCancelled ? '#dc2626' : '#d97706'))
                        }}>
                          {(isConfirmed || isCompleted) ? '● Đã nhận tiền' : (isRefunded ? '● Đã hoàn tiền' : (isCancelled ? '● Đã hủy' : '● Chờ thanh toán'))}
                        </span>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px' }}>
                          {booking.payout_status === 'paid' ? (
                            <span style={{ color: '#16a34a', fontWeight: 600 }}>✓ Đã giải ngân đối tác</span>
                          ) : booking.payout_status === 'eligible' ? (
                            <span style={{ color: '#2563eb', fontWeight: 600 }}>⏳ Sẵn sàng giải ngân</span>
                          ) : booking.payout_status === 'refunded' ? (
                            <span style={{ color: '#7c3aed', fontWeight: 600 }}>✓ Đã hoàn cho khách</span>
                          ) : (
                            <span>Chưa đủ đ/k giải ngân</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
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

                          {/* Nút 1: Xác nhận nhận tiền từ khách */}
                          {isAwaiting && (
                            <button
                              onClick={() => handleConfirmPayment(booking)}
                              disabled={confirmingId === booking.id}
                              title="Xác nhận tiền đã vào tài khoản sàn"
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

                          {/* Nút Giả lập Webhook Ngân hàng cho Demo */}
                          {isAwaiting && (
                            <button
                              onClick={() => handleSimulateTransfer(booking)}
                              disabled={actionLoading}
                              title="[DEMO WEBHOOK] Giả lập Ngân hàng chuyển tiền thành công"
                              style={{
                                padding: '6px 10px',
                                borderRadius: '6px',
                                border: '1px solid #c7d2fe',
                                backgroundColor: '#eef2ff',
                                color: '#4f46e5',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 700
                              }}
                            >
                              <Sparkles size={13} /> Demo Webhook
                            </button>
                          )}

                          {/* Nút 2: Giải ngân cho Provider */}
                          {booking.payout_status === 'eligible' && (
                            <button
                              onClick={() => setPayoutTarget(booking)}
                              title="Giải ngân chuyển 90% số tiền cho Nhà cung cấp dịch vụ"
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: '#2563eb',
                                color: '#fff',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                boxShadow: '0 1px 3px rgba(37, 99, 235, 0.3)'
                              }}
                            >
                              <Wallet size={13} /> Giải ngân
                            </button>
                          )}

                          {/* Nút 3: Hoàn tiền cho khách */}
                          {(isConfirmed || isAwaiting) && booking.payout_status !== 'paid' && booking.status !== 'refunded' && (
                            <button
                              onClick={() => {
                                setRefundTarget(booking);
                                setRefundReason('');
                              }}
                              title="Hoàn tiền cho du khách khi có sự cố hoặc khiếu nại"
                              style={{
                                padding: '6px 10px',
                                borderRadius: '6px',
                                border: '1px solid #fecaca',
                                backgroundColor: '#fef2f2',
                                color: '#dc2626',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 600
                              }}
                            >
                              <RotateCcw size={13} /> Hoàn tiền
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

      {/* MODAL 1: GIẢI NGÂN CHO ĐỐI TÁC (PAYOUT) */}
      {payoutTarget && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 10000, padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%', maxWidth: '500px',
            padding: '24px',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Wallet size={20} color="#2563eb" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Xác nhận Giải ngân cho Đối tác</h3>
              </div>
              <button onClick={() => setPayoutTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.88rem', color: '#475569', margin: '0 0 16px' }}>
              Bạn đang thực hiện lệnh giải ngân tiền tour (đã trừ 10% hoa hồng sàn) cho Nhà cung cấp dịch vụ:
            </p>

            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '14px 16px',
              display: 'flex', flexDirection: 'column', gap: '8px',
              fontSize: '0.88rem', marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Đơn hàng:</span>
                <strong style={{ color: '#0f172a' }}>#{payoutTarget.id} ({payoutTarget.tour_title})</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Nhà cung cấp:</span>
                <strong style={{ color: '#0f172a' }}>{payoutTarget.provider_business_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Ngân hàng thụ hưởng:</span>
                <strong style={{ color: '#0284c7' }}>{payoutTarget.provider_bank_code || 'Chưa có'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Số tài khoản nhận tiền:</span>
                <strong style={{ color: '#0f172a', letterSpacing: '0.5px' }}>{payoutTarget.provider_bank_account_no || 'Chưa cập nhật'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                <strong style={{ color: '#0f172a' }}>{payoutTarget.provider_bank_account_holder || payoutTarget.provider_business_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #cbd5e1', paddingTop: '8px', marginTop: '4px' }}>
                <span style={{ color: '#0f172a', fontWeight: 700 }}>Số tiền giải ngân (90%):</span>
                <strong style={{ color: '#059669', fontSize: '1.15rem' }}>{formatVND(payoutTarget.provider_payout_amount)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setPayoutTarget(null)}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleExecutePayout}
                style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#2563eb', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}
              >
                {actionLoading ? 'Đang xử lý...' : 'Xác nhận đã chuyển tiền'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: HOÀN TIỀN CHO KHÁCH (REFUND) */}
      {refundTarget && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 10000, padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%', maxWidth: '480px',
            padding: '24px',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <RotateCcw size={20} color="#dc2626" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#dc2626' }}>Xác nhận Hoàn tiền cho Khách</h3>
              </div>
              <button onClick={() => setRefundTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.88rem', color: '#475569', margin: '0 0 14px' }}>
              Hoàn trả toàn bộ số tiền <strong>{formatVND(refundTarget.total_amount)}</strong> cho khách hàng <strong>{refundTarget.user_email}</strong>. Ghế trống sẽ được tự động cộng hoàn lại nếu chuyến đi chưa diễn ra.
            </p>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Lý do hoàn tiền (Bắt buộc):
              </label>
              <textarea
                rows={3}
                placeholder="VD: Nhà cung cấp hủy tour do mưa bão; Khách khiếu nại dịch vụ không đúng cam kết..."
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleExecuteRefund}
                style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#dc2626', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}
              >
                {actionLoading ? 'Đang hoàn...' : 'Xác nhận Hoàn tiền'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GIẢI NGÂN GỘP TOÀN BỘ CÔNG NỢ CHO PROVIDER */}
      {isBatchPayoutOpen && providerDebtSummary?.provider_info && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            maxWidth: '520px',
            width: '100%',
            padding: '24px 28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #f1f5f9', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#7c3aed' }}>
                <Zap size={22} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                  Giải ngân gộp toàn bộ công nợ
                </h3>
              </div>
              <button
                onClick={() => setIsBatchPayoutOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.88rem', color: '#475569', lineHeight: 1.5, margin: '0 0 16px' }}>
              Hệ thống sẽ cập nhật trạng thái <strong>ĐÃ GIẢI NGÂN (PAID)</strong> và hoàn tất cho tất cả các đơn đặt tour hợp lệ của đối tác này.
            </p>

            {/* Thông tin đối tác & tài khoản ngân hàng */}
            <div style={{
              backgroundColor: '#f5f3ff',
              border: '1px solid #ddd6fe',
              borderRadius: '12px',
              padding: '16px',
              marginBottom: '20px'
            }}>
              <div style={{ fontSize: '0.82rem', color: '#6d28d9', fontWeight: 700, marginBottom: '8px' }}>
                THÔNG TIN TÀI KHOẢN NHẬN TIỀN:
              </div>
              <div style={{ fontSize: '0.88rem', color: '#1e1b4b', marginBottom: '6px' }}>
                🏢 Đối tác: <strong>{providerDebtSummary.provider_info.business_name}</strong>
              </div>
              <div style={{ fontSize: '0.88rem', color: '#1e1b4b', marginBottom: '6px' }}>
                🏦 Ngân hàng: <strong>{providerDebtSummary.provider_info.bank_code || 'Chưa cập nhật'}</strong>
              </div>
              <div style={{ fontSize: '0.88rem', color: '#1e1b4b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                💳 Số tài khoản: <strong style={{ fontSize: '1.05rem', color: '#7c3aed' }}>{providerDebtSummary.provider_info.bank_account_no || 'Chưa cập nhật'}</strong>
                {providerDebtSummary.provider_info.bank_account_no && (
                  <button
                    type="button"
                    onClick={() => handleCopy(providerDebtSummary.provider_info.bank_account_no, 'Số tài khoản')}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#7c3aed' }}
                  >
                    <Copy size={14} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: '0.88rem', color: '#1e1b4b', marginBottom: '8px' }}>
                👤 Chủ tài khoản: <strong>{providerDebtSummary.provider_info.bank_account_holder || providerDebtSummary.provider_info.business_name}</strong>
              </div>
              <div style={{ borderTop: '1px dashed #c4b5fd', paddingTop: '8px', marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.9rem', color: '#4c1d95', fontWeight: 700 }}>Tổng tiền cần chuyển:</span>
                <strong style={{ fontSize: '1.25rem', color: '#7c3aed', fontWeight: 800 }}>
                  {formatVND(providerDebtSummary.unpaid_amount)}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setIsBatchPayoutOpen(false)}
                disabled={actionLoading}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchPayout}
                disabled={actionLoading}
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#7c3aed',
                  color: '#ffffff',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: actionLoading ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 8px rgba(124, 58, 237, 0.35)'
                }}
              >
                <Check size={16} /> {actionLoading ? 'Đang giải ngân...' : 'Xác nhận đã chuyển khoản'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bill Modal Preview */}
      <BookingBillModal
        isOpen={isBillModalOpen}
        booking={selectedBillBooking}
        onClose={() => setIsBillModalOpen(false)}
      />
    </div>
  );
}
