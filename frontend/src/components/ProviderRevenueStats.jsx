import React, { useState, useEffect } from 'react';
import { 
  DollarSign, TrendingUp, Clock, CheckCircle2, AlertCircle, 
  Calendar, RefreshCw, FileText, ArrowUpRight, ShieldCheck, 
  CreditCard, PieChart, Download, Building2
} from 'lucide-react';
import { toast } from 'sonner';
import { getProviderBookings } from '../api/bookings';

export default function ProviderRevenueStats({ providerProfile }) {
  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');

  const fetchRevenueData = async () => {
    try {
      setLoading(true);
      const res = await getProviderBookings();
      if (res && res.stats) {
        setStatsData(res.stats);
        setBookings(res.results || []);
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu doanh thu:', err);
      toast.error('Không thể tải dữ liệu thống kê doanh thu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRevenueData();
  }, []);

  // Lọc danh sách giao dịch
  const filteredBookings = bookings.filter(b => {
    if (filterStatus === 'all') return true;
    if (filterStatus === 'eligible') return b.payout_status === 'eligible';
    if (filterStatus === 'paid') return b.payout_status === 'paid';
    if (filterStatus === 'pending') return b.payout_status === 'pending';
    return true;
  });

  // Tính toán chỉ số tổng hợp
  const grossTotal = Number(statsData?.total_revenue_gross || 0);
  const commissionTotal = Number(statsData?.total_commission_deducted || 0);
  const netEarnings = grossTotal - commissionTotal;
  const eligibleAmount = Number(statsData?.unpaid_amount || 0);
  const paidAmount = Number(statsData?.paid_amount || 0);
  const totalBookingsCount = statsData?.total_bookings || bookings.length;

  // Gom nhóm doanh thu theo từng dịch vụ
  const revenueByService = {};
  bookings.forEach(b => {
    const key = b.tour_title || `Dịch vụ #${b.service_id || b.id}`;
    if (!revenueByService[key]) {
      revenueByService[key] = {
        title: key,
        count: 0,
        gross: 0,
        net: 0,
        type: b.service_type || b.booking_type
      };
    }
    revenueByService[key].count += 1;
    revenueByService[key].gross += Number(b.total_amount || 0);
    revenueByService[key].net += Number(b.provider_payout_amount || 0);
  });

  const serviceRanking = Object.values(revenueByService).sort((a, b) => b.gross - a.gross);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '320px', gap: '12px' }}>
        <RefreshCw className="animate-spin text-blue-600" size={32} />
        <span style={{ fontSize: '14px', color: '#64748b', fontWeight: '500' }}>Đang tổng hợp báo cáo tài chính & doanh thu...</span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* HEADER SECTION */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '24px 28px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
              Báo cáo & Thống kê Doanh thu Đối tác
            </h2>
            <span style={{
              backgroundColor: '#ecfdf5',
              color: '#059669',
              fontSize: '12px',
              fontWeight: '700',
              padding: '3px 10px',
              borderRadius: '20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <ShieldCheck size={14} /> Cơ chế Escrow Sàn bảo lãnh
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: '#64748b' }}>
            Theo dõi dòng tiền bán hàng, hoa hồng nền tảng (10%) và tình trạng quyết toán tài khoản ngân hàng của đại lý.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={fetchRevenueData}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>
      </div>

      {/* 4 CARDS KPI TỔNG QUAN TÀI CHÍNH */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '16px'
      }}>
        {/* Card 1: Tổng doanh thu gộp */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          borderLeft: '4px solid #0284c7',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Tổng tiền khách đặt (Gross)
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={18} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: '#0f172a' }}>
            {grossTotal.toLocaleString('vi-VN')} đ
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', display: 'block' }}>
            Tổng số tiền khách thanh toán qua VietQR
          </span>
        </div>

        {/* Card 2: Doanh thu thực nhận sau trừ phí */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          borderLeft: '4px solid #10b981',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Thực nhận sau phí (Net 90%)
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: '#059669' }}>
            {netEarnings.toLocaleString('vi-VN')} đ
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', display: 'block' }}>
            Đã trừ hoa hồng sàn ({commissionTotal.toLocaleString('vi-VN')} đ - 10%)
          </span>
        </div>

        {/* Card 3: Đã thanh toán vào STK */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          borderLeft: '4px solid #6366f1',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Đã quyết toán về STK
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#e0e7ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: '#4338ca' }}>
            {paidAmount.toLocaleString('vi-VN')} đ
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', display: 'block' }}>
            Tiền sàn đã chuyển khoản thành công cho bạn
          </span>
        </div>

        {/* Card 4: Chờ thanh toán / Đủ điều kiện */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          borderLeft: '4px solid #f59e0b',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Đang chờ giải ngân
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={18} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: '#d97706' }}>
            {eligibleAmount.toLocaleString('vi-VN')} đ
          </div>
          <span style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', display: 'block' }}>
            {totalBookingsCount} đơn đặt chỗ được ghi nhận
          </span>
        </div>
      </div>

      {/* 2 BẢNG PHÂN TÍCH: XẾP HẠNG DOANH THU THEO DỊCH VỤ & THÔNG TIN TÀI KHOẢN NHẬN TIỀN */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '24px', alignItems: 'start' }}>
        
        {/* CỘT TRÁI: DANH SÁCH LỊCH SỬ GIAO DỊCH QUYẾT TOÁN */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
              Bảng kê chi tiết đơn hàng & Dòng tiền quyết toán ({filteredBookings.length})
            </h3>

            {/* Filter Payout Status */}
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'eligible', label: 'Chờ giải ngân' },
                { key: 'paid', label: 'Đã thanh toán' }
              ].map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilterStatus(f.key)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: filterStatus === f.key ? '1px solid #2563eb' : '1px solid #e2e8f0',
                    backgroundColor: filterStatus === f.key ? '#eff6ff' : '#ffffff',
                    color: filterStatus === f.key ? '#1d4ed8' : '#64748b',
                    fontSize: '12.5px',
                    fontWeight: filterStatus === f.key ? '700' : '500',
                    cursor: 'pointer'
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 20px', color: '#94a3b8' }}>
              <FileText size={40} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
              <p style={{ margin: 0, fontSize: '14px', fontWeight: '500' }}>Chưa có giao dịch thanh toán nào phù hợp.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '10px 12px', fontWeight: '700' }}>Mã đơn</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700' }}>Dịch vụ / Tour</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700' }}>Khách hàng</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700', textAlign: 'right' }}>Tổng tiền (VND)</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700', textAlign: 'right' }}>Hoa hồng sàn (10%)</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700', textAlign: 'right' }}>Thực nhận (90%)</th>
                    <th style={{ padding: '10px 12px', fontWeight: '700', textAlign: 'center' }}>Trạng thái giải ngân</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map(b => (
                    <tr key={b.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px', fontWeight: '700', color: '#0f172a' }}>
                        #{b.id}
                      </td>
                      <td style={{ padding: '12px', maxWidth: '200px' }}>
                        <div style={{ fontWeight: '700', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {b.tour_title || 'Dịch vụ'}
                        </div>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          Ngày đặt: {new Date(b.booked_at).toLocaleDateString('vi-VN')}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontWeight: '600', color: '#334155' }}>{b.user_name || b.user_email}</div>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          {b.adult_quantity ? `${b.adult_quantity} lớn, ${b.child_quantity || 0} trẻ` : `${b.quantity} khách`}
                        </span>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                        {Number(b.total_amount).toLocaleString('vi-VN')} đ
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', color: '#ef4444' }}>
                        -{Number(b.commission_amount).toLocaleString('vi-VN')} đ
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontWeight: '800', color: '#059669' }}>
                        {Number(b.provider_payout_amount).toLocaleString('vi-VN')} đ
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        {b.payout_status === 'paid' ? (
                          <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700' }}>
                            ✓ Đã thanh toán
                          </span>
                        ) : b.payout_status === 'eligible' ? (
                          <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700' }}>
                            ⏳ Đủ điều kiện giải ngân
                          </span>
                        ) : (
                          <span style={{ backgroundColor: '#f1f5f9', color: '#64748b', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '600' }}>
                            Chờ hoàn tất tour
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CỘT PHẢI: THÔNG TIN TÀI KHOẢN NHẬN TIỀN & XẾP HẠNG DOANH THU */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Hộp tài khoản quyết toán */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <CreditCard size={18} className="text-blue-600" />
              <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                Tài khoản nhận tiền (Napas)
              </h4>
            </div>

            {providerProfile?.bank_account_no ? (
              <div style={{ backgroundColor: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Ngân hàng:</div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', marginBottom: '8px' }}>
                  {providerProfile.bank_code || 'MB'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Số tài khoản:</div>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#0284c7', letterSpacing: '1px', marginBottom: '8px' }}>
                  {providerProfile.bank_account_no}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Chủ tài khoản:</div>
                <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a' }}>
                  {providerProfile.bank_account_holder || providerProfile.business_name}
                </div>
              </div>
            ) : (
              <div style={{ padding: '14px', backgroundColor: '#fffbeb', borderRadius: '10px', border: '1px solid #fef3c7', fontSize: '13px', color: '#b45309' }}>
                ⚠️ Bạn chưa cập nhật tài khoản ngân hàng nhận tiền. Vui lòng vào mục <strong>Hồ sơ đại lý</strong> để bổ sung.
              </div>
            )}
          </div>

          {/* Hộp Top dịch vụ doanh thu cao nhất */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '20px'
          }}>
            <h4 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <PieChart size={18} className="text-emerald-600" /> Top dịch vụ doanh thu
            </h4>

            {serviceRanking.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8', fontStyle: 'italic' }}>Chưa có dữ liệu giao dịch.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {serviceRanking.slice(0, 5).map((s, idx) => (
                  <div key={idx} style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {idx + 1}. {s.title}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', fontSize: '12px' }}>
                      <span style={{ color: '#64748b' }}>{s.count} lượt đặt</span>
                      <strong style={{ color: '#059669' }}>{s.gross.toLocaleString('vi-VN')} đ</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
}
