import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  Users, Wallet, CheckCircle2, Clock, XCircle, Search, RefreshCw, Eye, Building2, 
  AlertTriangle, User, MapPin, ArrowDownToLine, X, QrCode
} from 'lucide-react';
import { toast } from 'sonner';
import { getProviderBookings, providerCompleteService } from '../api/bookings';
import { getMyWalletBalance, createWithdrawal, getWithdrawalRequests } from '../api/wallet';
import { useDialog } from '../context/DialogContext';
import BookingBillModal from './BookingBillModal';
import ProviderQRCheckInModal from './ProviderQRCheckInModal';

export default function ProviderBookingManagement({ providerProfile, hasTour = false, hasHouse = false, hasVehicle = false, hasSim = false }) {
  const dialog = useDialog();
  const [bookings, setBookings] = useState([]);
  const [completingServiceId, setCompletingServiceId] = useState(null);
  const [viewingDisputeBooking, setViewingDisputeBooking] = useState(null);
  const isVehicleOnly = hasVehicle && !hasTour && !hasHouse && !hasSim;
  const isHouseOnly = hasHouse && !hasTour && !hasVehicle && !hasSim;
  const isSimOnly = hasSim && !hasTour && !hasHouse && !hasVehicle;
  const isMixed = (hasHouse ? 1 : 0) + (hasTour ? 1 : 0) + (hasVehicle ? 1 : 0) + (hasSim ? 1 : 0) > 1;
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

  const [activeTab, setActiveTab] = useState('bookings'); // 'bookings' | 'withdrawals'
  const [selectedBillBooking, setSelectedBillBooking] = useState(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Ví Doanh thu & Rút tiền
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletBalanceUSD, setWalletBalanceUSD] = useState(0);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawals, setWithdrawals] = useState([]);

  const fetchWallet = async () => {
    try {
      const res = await getMyWalletBalance();
      if (res?.data) {
        setWalletBalance(Number(res.data.wallet_balance));
        setWalletBalanceUSD(Number(res.data.wallet_balance_usd));
      }
      const wRes = await getWithdrawalRequests();
      setWithdrawals(wRes.data || []);
    } catch (err) {
      console.warn('Không thể tải ví provider:', err);
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    const amountNum = Number(withdrawAmount);
    if (!amountNum || amountNum < 50000) {
      toast.error('Số tiền rút tối thiểu là 50.000 ₫');
      return;
    }
    if (amountNum > walletBalance) {
      toast.error('Số dư ví không đủ để rút số tiền này.');
      return;
    }

    try {
      setWithdrawLoading(true);
      const res = await createWithdrawal({
        amount: amountNum,
        bank_code: providerProfile?.bank_code || 'MB',
        bank_account_no: providerProfile?.bank_account_no || '0358967246',
        bank_account_holder: providerProfile?.bank_account_holder || providerProfile?.business_name || 'LE DUC TRI'
      });
      toast.success(res.message || 'Tạo yêu cầu rút tiền thành công!');
      setIsWithdrawModalOpen(false);
      setWithdrawAmount('');
      fetchWallet();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra khi tạo yêu cầu rút tiền.');
    } finally {
      setWithdrawLoading(false);
    }
  };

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
    fetchWallet();
  }, [statusFilter, departureDateFilter]);

  const formatVND = (val) => {
    return Number(val || 0).toLocaleString('vi-VN') + ' ₫';
  };

  const handleProviderCompleteService = async (booking) => {
    const confirmed = await dialog.confirm({
      title: 'Xác nhận hoàn thành dịch vụ',
      message: `Bạn có chắc chắn xác nhận đã phục vụ hoàn tất cho đơn đặt chỗ #${booking.id} (${booking.tour_title || 'Dịch vụ'})?\n\nSau khi bạn xác nhận, khách hàng sẽ có 02 ngày (48 giờ) để bấm "Hoàn thành chuyến đi" hoặc báo cáo khiếu nại nếu dịch vụ có vấn đề. Qua 02 ngày không có khiếu nại, hệ thống sẽ tự động hoàn thành bên khách hàng để Quản trị viên giải ngân doanh thu cho bạn.`,
      confirmText: 'Xác nhận hoàn thành',
      cancelText: 'Đóng',
      variant: 'success'
    });
    if (!confirmed) return;

    try {
      setCompletingServiceId(booking.id);
      const res = await providerCompleteService(booking.id);
      toast.success(res.message || 'Đã xác nhận hoàn thành dịch vụ thành công!');
      await fetchBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xác nhận hoàn thành dịch vụ.');
    } finally {
      setCompletingServiceId(null);
    }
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
      {/* VÍ DOANH THU & RÚT TIỀN BANNER */}
      <div style={{
        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        borderRadius: '16px',
        padding: '20px 24px',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: '0 4px 15px rgba(15, 23, 42, 0.15)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #0284c7 0%, #059669 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff'
          }}>
            <Wallet size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.5px' }}>
              Số Dư Ví Doanh Thu Khả Dụng
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#38bdf8', lineHeight: 1.2 }}>
              {walletBalance.toLocaleString('vi-VN')} ₫
              <span style={{ fontSize: '0.9rem', color: '#94a3b8', fontWeight: 600, marginLeft: '8px' }}>
                (~${walletBalanceUSD.toFixed(2)} USD)
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setIsWithdrawModalOpen(true)}
            style={{
              padding: '10px 20px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.4)'
            }}
          >
            <ArrowDownToLine size={18} />
            <span>Rút tiền về tài khoản ngân hàng</span>
          </button>
        </div>
      </div>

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
              Tổng thu thực nhận (Net)
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#059669', marginTop: '8px' }}>
            {formatVND(Number(stats.unpaid_amount || 0) + Number(stats.paid_amount || 0))}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Sau khi khấu trừ hoa hồng Sàn ({formatVND(stats.total_commission_deducted)})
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
            {isHouseOnly
              ? 'Sẽ giải ngân sau khi khách nhận nhà'
              : isMixed
              ? 'Sẽ giải ngân sau khi hoàn tất dịch vụ'
              : 'Sẽ chuyển khoản sau khi tour hoàn thành'}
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
              {isHouseOnly ? 'Đơn đặt cọc căn hộ' : isMixed ? 'Tổng đơn đặt & Cọc nhà' : 'Lượt khách đặt tour'}
            </span>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#d97706', marginTop: '8px' }}>
            {stats.total_bookings} đơn
          </div>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {isHouseOnly
              ? 'Toàn bộ đơn giữ chỗ căn hộ của bạn'
              : isMixed
              ? 'Toàn bộ đơn đặt dịch vụ của bạn'
              : 'Toàn bộ các chuyến tour của bạn'}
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

      {/* NAVIGATION TABS: BOOKINGS VS WITHDRAWALS */}
      <div style={{
        display: 'flex',
        gap: '12px',
        borderBottom: '2px solid #e2e8f0',
        paddingBottom: '8px'
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          style={{
            padding: '9px 18px',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.88rem',
            backgroundColor: activeTab === 'bookings' ? '#0284c7' : '#f1f5f9',
            color: activeTab === 'bookings' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.15s',
            boxShadow: activeTab === 'bookings' ? '0 2px 6px rgba(2, 132, 199, 0.3)' : 'none'
          }}
        >
          <Users size={16} />
          <span>
            {isSimOnly
              ? `Danh sách Khách đặt mua SIM (${bookings.length})`
              : isVehicleOnly
              ? `Danh sách Khách thuê xe (${bookings.length})`
              : isHouseOnly
              ? `Danh sách Khách đặt cọc Căn hộ (${bookings.length})`
              : isMixed
              ? `Danh sách Đơn hàng & Đặt chỗ (${bookings.length})`
              : `Danh sách Khách đặt Tour (${bookings.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          style={{
            padding: '9px 18px',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.88rem',
            backgroundColor: activeTab === 'withdrawals' ? '#0284c7' : '#f1f5f9',
            color: activeTab === 'withdrawals' ? '#ffffff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.15s',
            boxShadow: activeTab === 'withdrawals' ? '0 2px 6px rgba(2, 132, 199, 0.3)' : 'none'
          }}
        >
          <ArrowDownToLine size={16} />
          <span>Lịch sử Rút tiền về Ngân hàng ({withdrawals.length})</span>
        </button>
      </div>

      {activeTab === 'bookings' ? (
        <>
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
            placeholder={
              isHouseOnly
                ? 'Tìm theo tên khách, email, tên căn hộ hoặc mã đơn #...'
                : 'Tìm theo tên khách, email, tên dịch vụ hoặc mã đơn #...'
            }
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
          <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
            {isHouseOnly ? 'Ngày nhận nhà:' : isMixed ? 'Ngày đi / nhận nhà:' : 'Khởi hành:'}
          </span>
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
          <option value="confirmed">
            {isHouseOnly ? 'Đã thanh toán cọc (Giữ chỗ căn hộ)' : 'Đã thanh toán (Đã xác nhận)'}
          </option>
          <option value="awaiting_payment">Chờ khách thanh toán VietQR</option>
          <option value="completed">
            {isHouseOnly ? 'Đã bàn giao nhà (Đã giải ngân)' : 'Hoàn tất dịch vụ (Đã giải ngân)'}
          </option>
          <option value="refunded">Đã hoàn tiền cho khách</option>
          <option value="cancelled">Đã hủy</option>
        </select>

        <button
          onClick={() => setIsQRModalOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            backgroundColor: '#0f172a',
            border: '1px solid #0f172a',
            borderRadius: '8px',
            color: '#ffffff',
            fontSize: '0.85rem',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(15, 23, 42, 0.18)'
          }}
          title="Quét hoặc nhập mã QR trên Vé điện tử PDF để xác thực và Check-in khách"
        >
          <QrCode size={15} /> Quét QR Check-in
        </button>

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
            {isHouseOnly ? 'Đang tải danh sách đơn đặt cọc căn hộ...' : 'Đang tải danh sách khách đặt chỗ...'}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <Users size={48} style={{ color: '#cbd5e1', margin: '0 auto 12px', display: 'block' }} />
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#334155' }}>
              {isHouseOnly ? 'Chưa có đơn đặt cọc căn hộ nào' : 'Chưa có lượt đặt chỗ nào'}
            </h3>
            <p style={{ margin: '6px 0 0', fontSize: '0.85rem' }}>
              {isHouseOnly
                ? 'Chưa có khách thuê nào đặt cọc giữ chỗ căn hộ khớp với bộ lọc hiện tại.'
                : 'Chưa có khách hàng nào đặt chỗ khớp với bộ lọc hiện tại.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 18px' }}>Mã & Ngày đặt</th>
                  <th style={{ padding: '14px 16px' }}>
                    {isHouseOnly ? 'Căn hộ & Ngày nhận nhà' : isMixed ? 'Dịch vụ & Ngày hẹn' : 'Tour & Khởi hành'}
                  </th>
                  <th style={{ padding: '14px 16px' }}>
                    {isHouseOnly ? 'Khách thuê (Người đặt cọc)' : 'Khách hàng (Người đặt)'}
                  </th>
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
                        <span style={{ fontSize: '0.76rem', color: '#64748b', display: 'block' }}>
                          {new Date(booking.booked_at).toLocaleDateString('vi-VN')}
                        </span>
                        {(booking.is_checked_in || booking.checked_in_at) && (
                          <span
                            style={{
                              marginTop: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              backgroundColor: '#ecfdf5',
                              border: '1px solid #a7f3d0',
                              color: '#047857',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                            }}
                            title={booking.checked_in_at ? `Đã Check-in lúc ${new Date(booking.checked_in_at).toLocaleString('vi-VN')}` : 'Đã Check-in'}
                          >
                            <CheckCircle2 size={11} /> Đã Check-in
                          </span>
                        )}
                      </td>

                      {/* Tour */}
                      <td style={{ padding: '14px 16px', maxWidth: '240px' }}>
                        <strong style={{ color: '#0f172a', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {booking.tour_title}
                        </strong>
                        {booking.booking_type === 'vehicle_rental' ? (
                          <div style={{ fontSize: '0.76rem', color: '#ea580c', fontWeight: 600, marginTop: '2px' }}>
                            🛵 Thuê xe • Nhận xe: {new Date(booking.departure_date).toLocaleDateString('vi-VN')} ({booking.lease_duration_months || 1} ngày)
                          </div>
                        ) : booking.booking_type === 'house_deposit' ? (
                          <div style={{ fontSize: '0.76rem', color: '#7c3aed', fontWeight: 600, marginTop: '2px' }}>
                            🏠 Cọc giữ chỗ • Nhận nhà: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                          </div>
                        ) : booking.booking_type === 'sim_purchase' ? (
                          <div style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 600, marginTop: '2px' }}>
                            📱 Mua SIM 4G • Dùng/kích hoạt: {new Date(booking.departure_date).toLocaleDateString('vi-VN')} ({booking.quantity} SIM)
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.76rem', color: '#2563eb', fontWeight: 600, marginTop: '2px' }}>
                            📅 Khởi hành: {new Date(booking.departure_date).toLocaleDateString('vi-VN')}
                            {booking.departure_time ? ` • ⏰ ${booking.departure_time}` : ''}
                          </div>
                        )}
                      </td>

                      {/* Passenger */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <User size={14} color="#0284c7" />
                          <strong style={{ color: '#0f172a' }}>{booking.user_name || 'Khách nước ngoài'}</strong>
                        </div>
                        <span style={{ fontSize: '0.76rem', color: '#64748b', display: 'block' }}>
                          {booking.user_email} • <strong>{booking.booking_type === 'vehicle_rental' ? `${booking.lease_duration_months || 1} ngày (${booking.quantity} xe)` : booking.booking_type === 'house_deposit' ? `${booking.lease_duration_months || 1} tháng thuê` : booking.booking_type === 'sim_purchase' ? `${booking.quantity} SIM 4G` : `${booking.quantity} khách`}</strong>
                        </span>
                        {booking.booking_type === 'tour' && (
                          <span style={{ fontSize: '0.74rem', color: booking.pickup_type === 'customer_location' ? '#047857' : '#1d4ed8', fontWeight: 700, display: 'block', marginTop: '3px' }}>
                            {booking.pickup_type === 'customer_location'
                              ? `🚕 Đón tận nơi: ${booking.customer_pickup_address || 'Theo địa chỉ khách'}`
                              : `🚌 Điểm tập kết: ${booking.meeting_point || booking.tour_region_name}`}
                          </span>
                        )}
                        {booking.review && (
                          <span style={{ display: 'inline-block', marginTop: '4px', padding: '1px 7px', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.72rem', fontWeight: 800 }}>
                            ⭐ Khách đánh giá {booking.review.rating}/5
                          </span>
                        )}
                      </td>

                      {/* Financial Split */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.95rem' }}>
                          Thực nhận: {formatVND(booking.provider_payout_amount)}
                        </div>
                        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {booking.booking_type === 'vehicle_rental' ? 'Tiền thuê xe' : booking.booking_type === 'house_deposit' ? 'Tiền cọc' : booking.booking_type === 'sim_purchase' ? 'Tiền SIM' : 'Giá vé'}: {formatVND(booking.total_amount)} (Phí sàn: -{formatVND(booking.commission_amount)})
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
                        {booking.is_disputed ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                            <button
                              onClick={() => setViewingDisputeBooking(booking)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px',
                                borderRadius: '4px',
                                backgroundColor: '#fef2f2',
                                border: '1px solid #fecaca',
                                color: '#dc2626',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                              title="Bấm để xem phản ánh khiếu nại của du khách"
                            >
                              <AlertTriangle size={12} /> Đang bị khiếu nại
                            </button>
                            <span style={{ color: '#991b1b', fontSize: '0.72rem' }}>
                              Tạm khóa giải ngân (Sàn đang thẩm định)
                            </span>
                          </div>
                        ) : booking.payout_status === 'paid' ? (
                          <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle2 size={13} /> Đã nhận tiền ({new Date(booking.payout_at).toLocaleDateString('vi-VN')})
                          </span>
                        ) : booking.provider_completed ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={13} /> Đã hoàn thành dịch vụ
                            </span>
                            <span style={{ color: booking.status === 'completed' ? '#2563eb' : '#d97706', fontSize: '0.73rem', fontWeight: 600 }}>
                              {booking.status === 'completed'
                                ? '✓ Khách đã hoàn tất • Chờ Admin giải ngân'
                                : (booking.admin_payout_lock_reason || '⏳ Chờ hạn khiếu nại 2 ngày của khách')}
                            </span>
                          </div>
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

                        {/* Nút xác nhận hoàn thành dịch vụ (Bắt buộc > ngày tour) */}
                        {(isConfirmed || isCompleted) && (
                          booking.provider_completed ? (
                            <span
                              style={{
                                marginLeft: '6px',
                                padding: '6px 10px',
                                borderRadius: '6px',
                                backgroundColor: '#ecfdf5',
                                border: '1px solid #a7f3d0',
                                color: '#059669',
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              title={`Đã bấm xác nhận hoàn thành vào ${booking.provider_completed_at ? new Date(booking.provider_completed_at).toLocaleDateString('vi-VN') : ''}`}
                            >
                              <CheckCircle2 size={13} /> Đã hoàn thành
                            </span>
                          ) : booking.can_provider_complete ? (
                            <button
                              onClick={() => handleProviderCompleteService(booking)}
                              disabled={completingServiceId === booking.id}
                              style={{
                                marginLeft: '6px',
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #86efac',
                                backgroundColor: '#16a34a',
                                color: '#fff',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 700
                              }}
                              title="Bấm để xác nhận hoàn tất dịch vụ sau khi tour kết thúc. Hệ thống sẽ mở nút Hoàn thành cho Khách và nút Giải ngân cho Admin."
                            >
                              <CheckCircle2 size={13} /> {completingServiceId === booking.id ? 'Đang lưu...' : 'Xác nhận hoàn thành'}
                            </button>
                          ) : (
                            <span
                              style={{
                                marginLeft: '6px',
                                padding: '6px 9px',
                                borderRadius: '6px',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                color: '#94a3b8',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'not-allowed'
                              }}
                              title="Chưa hết lịch tour: Bạn chỉ có thể xác nhận sau ngày diễn ra tour."
                            >
                              <Clock size={12} /> Chưa hết lịch tour
                            </span>
                          )
                        )}

                        {/* Nút chỉ đường đón khách / điểm tập kết / giao xe tận nơi cho Nhà cung cấp */}
                        {(isConfirmed || isCompleted) && (
                          <button
                            onClick={() => {
                              const targetAddr =
                                booking.pickup_location ||
                                booking.customer_pickup_address ||
                                booking.meeting_point ||
                                booking.delivery_address ||
                                booking.unlocked_address ||
                                booking.tour_region_name ||
                                'Việt Nam';
                              window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(targetAddr)}`, '_blank', 'noopener,noreferrer');
                            }}
                            style={{
                              marginLeft: '6px',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #bfdbfe',
                              backgroundColor: '#eff6ff',
                              color: '#1d4ed8',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.78rem',
                              fontWeight: 700
                            }}
                            title="Chỉ đường Google Maps tới địa chỉ khách cung cấp hoặc điểm tập kết"
                          >
                            <MapPin size={13} color="#2563eb" />{' '}
                            {booking.pickup_type === 'customer_location' ? 'Chỉ đường đón khách' : 'Chỉ đường điểm hẹn'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      ) : (
        /* WITHDRAWALS HISTORY TABLE */
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            padding: '18px 24px',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                Lịch sử Yêu cầu Rút tiền về Ngân hàng
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                Theo dõi tiến trình Admin chuyển khoản thanh toán doanh thu tour vào tài khoản ngân hàng của bạn.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={fetchWallet}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={13} /> Làm mới
              </button>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(true)}
                disabled={walletBalance <= 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: walletBalance > 0 ? '#0284c7' : '#94a3b8',
                  color: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: walletBalance > 0 ? 'pointer' : 'not-allowed'
                }}
              >
                <ArrowDownToLine size={14} /> Tạo yêu cầu rút mới
              </button>
            </div>
          </div>

          {withdrawals.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 20px', color: '#94a3b8' }}>
              <ArrowDownToLine size={40} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#64748b' }}>
                Chưa có yêu cầu rút tiền nào
              </div>
              <p style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                Khi bạn có số dư khả dụng trong ví, bạn có thể tạo yêu cầu rút tiền về ngân hàng bất kỳ lúc nào.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '12px 18px' }}>Mã lệnh</th>
                    <th style={{ padding: '12px 18px' }}>Thời gian tạo</th>
                    <th style={{ padding: '12px 18px' }}>Số tiền rút</th>
                    <th style={{ padding: '12px 18px' }}>Tài khoản nhận tiền</th>
                    <th style={{ padding: '12px 18px' }}>Trạng thái</th>
                    <th style={{ padding: '12px 18px' }}>Ghi chú đối soát</th>
                  </tr>
                </thead>
                <tbody>
                  {withdrawals.map((item) => {
                    const isPending = item.status === 'pending';
                    const isCompleted = item.status === 'completed';
                    const isRejected = item.status === 'rejected';

                    return (
                      <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 18px', fontWeight: 700, color: '#0f172a' }}>
                          #W{item.id}
                        </td>
                        <td style={{ padding: '14px 18px', color: '#64748b', fontSize: '0.82rem' }}>
                          {item.created_at ? new Date(item.created_at).toLocaleString('vi-VN') : '—'}
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: 800, color: '#0284c7', fontSize: '1rem' }}>
                          {Number(item.amount).toLocaleString('vi-VN')} ₫
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.bank_code} • {item.bank_account_no}</div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{item.bank_account_holder}</div>
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          {isPending && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, backgroundColor: '#fef3c7', color: '#d97706' }}>
                              <Clock size={13} /> Chờ Admin chuyển khoản
                            </span>
                          )}
                          {isCompleted && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, backgroundColor: '#dcfce7', color: '#16a34a' }}>
                              <CheckCircle2 size={13} /> Đã chuyển khoản thành công
                            </span>
                          )}
                          {isRejected && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 700, backgroundColor: '#fee2e2', color: '#dc2626' }}>
                              <XCircle size={13} /> Bị từ chối (Đã hoàn ví)
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '0.82rem', color: '#64748b' }}>
                          {item.admin_note || (isPending ? 'Đang được Admin xử lý chuyển khoản ngân hàng...' : '—')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Bill Preview Modal */}
      <BookingBillModal
        isOpen={isBillModalOpen}
        booking={selectedBillBooking}
        onClose={() => setIsBillModalOpen(false)}
      />

      {/* Withdrawal Modal */}
      {isWithdrawModalOpen && createPortal(
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '500px',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ArrowDownToLine size={20} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                  Yêu Cầu Rút Tiền Về Ngân Hàng
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleWithdraw} style={{ padding: '24px' }}>
              {/* Balance Box */}
              <div style={{
                backgroundColor: '#eff6ff',
                borderRadius: '12px',
                padding: '14px 18px',
                marginBottom: '20px',
                border: '1px solid #bfdbfe'
              }}>
                <div style={{ fontSize: '0.8rem', color: '#1e40af', fontWeight: 600 }}>SỐ DƯ KHẢ DỤNG CÓ THỂ RÚT</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0284c7', marginTop: '2px' }}>
                  {walletBalance.toLocaleString('vi-VN')} ₫
                  <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600, marginLeft: '8px' }}>
                    (~${walletBalanceUSD.toFixed(2)} USD)
                  </span>
                </div>
              </div>

              {/* Bank Account Info Box */}
              <div style={{
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                padding: '14px 16px',
                marginBottom: '20px',
                border: '1px solid #e2e8f0',
                fontSize: '0.85rem'
              }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Tài khoản nhận tiền thụ hưởng
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: '#64748b' }}>Ngân hàng:</span>
                  <strong style={{ color: '#0f172a' }}>{providerProfile?.bank_code || 'MB Bank'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: '#64748b' }}>Số tài khoản:</span>
                  <strong style={{ color: '#0284c7', fontFamily: 'monospace', fontSize: '0.95rem' }}>
                    {providerProfile?.bank_account_no || '0358967246'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Chủ tài khoản:</span>
                  <strong style={{ color: '#0f172a' }}>
                    {providerProfile?.bank_account_holder || providerProfile?.business_name || 'LE DUC TRI'}
                  </strong>
                </div>
              </div>

              {/* Amount Input */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Số tiền muốn rút (VNĐ):
                </label>
                <input
                  type="number"
                  placeholder="Nhập số tiền (tối thiểu 50.000 ₫)..."
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '1rem',
                    fontWeight: 700
                  }}
                />

                {/* Quick Presets */}
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                  {[200000, 500000, 1000000].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setWithdrawAmount(String(amt))}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#fff',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {amt.toLocaleString('vi-VN')} ₫
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(String(walletBalance))}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: '1px solid #bfdbfe',
                      backgroundColor: '#eff6ff',
                      color: '#0284c7',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Rút toàn bộ ({walletBalance.toLocaleString('vi-VN')} ₫)
                  </button>
                </div>
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    color: '#64748b',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={withdrawLoading || !withdrawAmount || Number(withdrawAmount) <= 0}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0284c7',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: withdrawLoading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)'
                  }}
                >
                  {withdrawLoading ? 'Đang gửi yêu cầu...' : 'Xác nhận tạo lệnh rút'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL XEM CHI TIẾT KHIẾU NẠI CHO PROVIDER */}
      {viewingDisputeBooking && createPortal(
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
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
            maxWidth: '560px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            border: '1px solid #fee2e2',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #fecaca',
              backgroundColor: '#fef2f2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={20} color="#dc2626" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#991b1b' }}>
                  Thông tin Khiếu nại Đơn #{viewingDisputeBooking.id}
                </h3>
              </div>
              <button
                onClick={() => setViewingDisputeBooking(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '75vh', overflowY: 'auto' }}>
              <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: '#fff7ed', border: '1px solid #fed7aa', fontSize: '0.82rem', color: '#9a3412', lineHeight: 1.5 }}>
                Đơn hàng đang trong trạng thái khiếu nại. Quản trị viên Sàn đang đối soát và thẩm định hồ sơ. Luồng giải ngân sẽ tạm đóng băng cho đến khi có phán quyết cuối cùng.
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Khách hàng gửi phản ánh</label>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                  {viewingDisputeBooking.user_name} ({viewingDisputeBooking.user_email})
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Phân loại vấn đề</label>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#dc2626', marginTop: '2px' }}>
                  {viewingDisputeBooking.latest_dispute?.reason_category_display || 'Dịch vụ không đúng mô tả'}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Nội dung mô tả của du khách</label>
                <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '0.88rem', color: '#334155', lineHeight: 1.6, marginTop: '4px', whiteSpace: 'pre-wrap' }}>
                  {viewingDisputeBooking.latest_dispute?.description || 'Chưa có mô tả chi tiết.'}
                </div>
              </div>

              {viewingDisputeBooking.latest_dispute?.evidence_images?.length > 0 && (
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>
                    Dẫn chứng hình ảnh ({viewingDisputeBooking.latest_dispute.evidence_images.length})
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '8px' }}>
                    {viewingDisputeBooking.latest_dispute.evidence_images.map((imgUrl, idx) => (
                      <a key={idx} href={imgUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'block', borderRadius: '6px', overflow: 'hidden', border: '1px solid #cbd5e1', height: '80px' }}>
                        <img src={imgUrl} alt="Evidence" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {viewingDisputeBooking.latest_dispute?.requested_refund_amount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>Yêu cầu bồi hoàn của khách:</span>
                  <strong style={{ fontSize: '0.95rem', color: '#dc2626' }}>
                    {formatVND(viewingDisputeBooking.latest_dispute.requested_refund_amount)}
                  </strong>
                </div>
              )}
            </div>

            <div style={{ padding: '14px 24px', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setViewingDisputeBooking(null)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#fff',
                  color: '#334155',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      <ProviderQRCheckInModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        onCheckedIn={() => fetchBookings()}
      />
    </div>
  );
}
