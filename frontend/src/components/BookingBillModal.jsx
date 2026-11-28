import React from 'react';
import { 
  X, CheckCircle2, Clock, XCircle, ShieldCheck, 
  Printer, Calendar, Users, MapPin, Building2, 
  Receipt, CreditCard, Unlock
} from 'lucide-react';
import { toast } from 'sonner';

export default function BookingBillModal({ booking, isOpen, onClose, onOpenPaymentQR }) {
  if (!isOpen || !booking) return null;

  const formatVND = (amount) => {
    return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
  };

  const isConfirmed = booking.status === 'confirmed' || booking.status === 'completed';
  const isAwaiting = booking.status === 'awaiting_payment' || booking.status === 'pending';
  const isCancelled = booking.status === 'cancelled';
  const isHouseDeposit = booking.booking_type === 'house_deposit';
  const isVehicleRental = booking.booking_type === 'vehicle_rental';
  const isSimPurchase = booking.booking_type === 'sim_purchase';

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = (text, label) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}!`);
    }
  };

  const eventDate = booking.departure_date || booking.move_in_date;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(5px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div 
        id="vietual-booking-bill"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '560px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}
      >
        {/* MODAL HEADER */}
        <div style={{
          padding: '18px 24px',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #1e293b'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: isVehicleRental ? '#ea580c' : (isHouseDeposit ? '#0284c7' : (isSimPurchase ? '#059669' : '#e11d48')),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontWeight: '800'
            }}>
              <Receipt size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>
                {isVehicleRental
                  ? 'VOUCHER & BIÊN LAI THUÊ PHƯƠNG TIỆN / RENTAL VOUCHER'
                  : isHouseDeposit
                  ? 'HÓA ĐƠN ĐẶT CỌC CĂN HỘ / ESCROW RECEIPT'
                  : isSimPurchase
                  ? 'VOUCHER & MÃ KÍCH HOẠT SIM 4G / SIM VOUCHER'
                  : 'HÓA ĐƠN ĐẶT TOUR / RECEIPT'}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
                Mã đơn: <strong style={{ color: '#f8fafc' }}>#{booking.id}</strong> • Vietual Escrow Certified
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* MODAL BODY */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
          {/* Status Banner */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: isConfirmed ? '#ecfdf5' : (isCancelled ? '#fef2f2' : (booking.status === 'refunded' ? '#f5f3ff' : '#fefce8')),
            border: isConfirmed ? '1px solid #a7f3d0' : (isCancelled ? '1px solid #fecaca' : (booking.status === 'refunded' ? '1px solid #ddd6fe' : '1px solid #fef08a')),
            marginBottom: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isConfirmed ? (
                <CheckCircle2 size={18} color="#059669" />
              ) : isCancelled ? (
                <XCircle size={18} color="#dc2626" />
              ) : booking.status === 'refunded' ? (
                <CheckCircle2 size={18} color="#7c3aed" />
              ) : (
                <Clock size={18} color="#d97706" />
              )}
              <span style={{
                fontSize: '0.88rem',
                fontWeight: 700,
                color: isConfirmed ? '#065f46' : (isCancelled ? '#991b1b' : (booking.status === 'refunded' ? '#5b21b6' : '#854d0e'))
              }}>
                {booking.status === 'refunded' ? 'Đã hoàn tiền cho khách' : (booking.status_display || (isConfirmed ? 'Đã xác nhận & Thanh toán' : (isCancelled ? 'Đã hủy' : 'Chờ thanh toán qua VietQR')))}
              </span>
            </div>

            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {booking.paid_at ? `Thanh toán: ${new Date(booking.paid_at).toLocaleDateString('vi-VN')}` : `Đặt lúc: ${new Date(booking.booked_at).toLocaleDateString('vi-VN')}`}
            </span>
          </div>

          {/* Refund reason if refunded */}
          {booking.status === 'refunded' && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '10px',
              padding: '12px 14px',
              marginBottom: '16px'
            }}>
              <strong style={{ color: '#991b1b', fontSize: '0.85rem' }}>Đã hoàn tiền do sự cố / khiếu nại:</strong>
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#b91c1c' }}>
                Lý do: {booking.refund_reason || 'Đã xử lý hoàn tiền theo thỏa thuận.'}
              </p>
            </div>
          )}

          {/* Transfer Memo Box for Easy Auditing */}
          <div style={{
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '12px',
            padding: '12px 16px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}>
            <div>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                NỘI DUNG CHUYỂN KHOẢN ĐỐI SOÁT (TRANSFER MEMO)
              </span>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1d4ed8', letterSpacing: '0.5px', marginTop: '2px' }}>
                {booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`}
              </div>
              <span style={{ fontSize: '0.72rem', color: '#60a5fa' }}>
                Mã định danh giao dịch bảo chứng trên hệ thống Vietual
              </span>
            </div>
            <button
              onClick={() => handleCopy(booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`, 'Nội dung chuyển khoản')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #93c5fd',
                backgroundColor: '#ffffff',
                color: '#1d4ed8',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Sao chép
            </button>
          </div>

          {/* Service Info Card */}
          <div style={{
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px',
            backgroundColor: '#f8fafc',
            marginBottom: '20px'
          }}>
            <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
              {booking.tour_image ? (
                <img
                  src={booking.tour_image}
                  alt={booking.tour_title}
                  style={{ width: '70px', height: '70px', borderRadius: '8px', objectFit: 'cover' }}
                />
              ) : (
                <div style={{
                  width: '70px',
                  height: '70px',
                  borderRadius: '8px',
                  backgroundColor: '#e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748b',
                  fontSize: '0.75rem',
                  fontWeight: 700
                }}>
                  {isVehicleRental ? 'VEHICLE' : (isHouseDeposit ? 'HOUSE' : (isSimPurchase ? 'SIM 4G' : 'TOUR'))}
                </div>
              )}
              <div style={{ flex: 1 }}>
                <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#0f172a' }}>
                  {booking.tour_title}
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px', fontSize: '0.8rem', color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <MapPin size={13} color="#e11d48" /> {booking.tour_region_name || 'Việt Nam'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Building2 size={13} color="#0284c7" /> {booking.provider_business_name}
                  </span>
                </div>
              </div>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px',
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: '1px solid #e2e8f0'
            }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>
                  {isVehicleRental ? 'Ngày nhận bàn giao xe:' : (isHouseDeposit ? 'Ngày nhận bàn giao nhà:' : (isSimPurchase ? 'Ngày kích hoạt / Nhận SIM:' : 'Ngày khởi hành:'))}
                </span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  <Calendar size={14} color="#0284c7" />
                  {eventDate ? new Date(eventDate).toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '---'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>
                  {isVehicleRental ? 'Thời gian & Số lượng xe:' : (isHouseDeposit ? 'Thời hạn thuê cam kết:' : (isSimPurchase ? 'Số lượng SIM / Gói:' : 'Số lượng khách:'))}
                </span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  {isVehicleRental ? (
                    <>
                      <Building2 size={14} color="#ea580c" />
                      {booking.lease_duration_months || 1} ngày ({booking.quantity} xe)
                    </>
                  ) : isHouseDeposit ? (
                    <>
                      <Building2 size={14} color="#059669" />
                      {booking.lease_duration_months || 1} tháng
                    </>
                  ) : isSimPurchase ? (
                    <>
                      <Building2 size={14} color="#059669" />
                      {booking.quantity} SIM Du lịch 4G
                    </>
                  ) : (
                    <>
                      <Users size={14} color="#059669" />
                      {booking.quantity} người lớn
                    </>
                  )}
                </strong>
              </div>
            </div>

            {/* Khung thông tin bàn giao nhà / xe đã mở khóa */}
            {(isHouseDeposit || isVehicleRental) && isConfirmed && (
              <div style={{
                marginTop: '14px',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: isVehicleRental ? '#fff7ed' : '#ecfdf5',
                border: isVehicleRental ? '1px solid #fed7aa' : '1px solid #a7f3d0',
                fontSize: '0.8rem',
                color: isVehicleRental ? '#9a3412' : '#065f46'
              }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <Unlock size={13} color={isVehicleRental ? '#ea580c' : '#059669'} /> Thông tin Bàn giao (Đã mở khóa):
                </div>
                <div>📍 <strong>Địa chỉ nhận {isVehicleRental ? 'xe / Cửa hàng' : 'nhà'}:</strong> {booking.unlocked_address || `Khu vực ${booking.tour_region_name}`}</div>
                {booking.unlocked_provider_email && (
                  <div style={{ marginTop: '2px' }}>✉️ <strong>Email Đối tác:</strong> {booking.unlocked_provider_email}</div>
                )}
                {/* Nút Google Maps chỉ đường thông minh tới điểm bàn giao */}
                <div style={{ marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const addr = booking.unlocked_address || booking.tour_region_name || 'Việt Nam';
                      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`, '_blank', 'noopener,noreferrer');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      backgroundColor: isVehicleRental ? '#ea580c' : '#059669',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <MapPin size={13} /> Mở Google Maps chỉ đường tới đây
                  </button>
                </div>
              </div>
            )}

            {/* Khung Google Maps chỉ đường cho Tour đã thanh toán (phân biệt Đón tập trung vs Đón tận nơi) */}
            {!isHouseDeposit && !isVehicleRental && !isSimPurchase && isConfirmed && (
              <div style={{
                marginTop: '14px',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                fontSize: '0.8rem',
                color: '#1e40af'
              }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <MapPin size={13} color="#2563eb" />{' '}
                  {booking.pickup_type === 'customer_location'
                    ? '🚕 Đón khách tận nơi (Theo địa chỉ của bạn):'
                    : '🚌 Điểm tập kết & Khởi hành Tour:'}
                </div>
                <div>
                  📍 <strong>{booking.pickup_type === 'customer_location' ? 'Địa chỉ đón bạn:' : 'Địa chỉ tập trung:'}</strong>{' '}
                  {booking.pickup_type === 'customer_location'
                    ? (booking.customer_pickup_address || booking.pickup_location || 'Theo địa chỉ khách đã cung cấp')
                    : (booking.meeting_point || booking.tour_meeting_point || `Điểm tập kết tại ${booking.tour_region_name}`)}
                </div>
                <div style={{ marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const addr =
                        booking.pickup_location ||
                        booking.customer_pickup_address ||
                        booking.meeting_point ||
                        booking.tour_meeting_point ||
                        booking.tour_region_name ||
                        'Việt Nam';
                      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`, '_blank', 'noopener,noreferrer');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <MapPin size={13} />{' '}
                    {booking.pickup_type === 'customer_location'
                      ? 'Xem vị trí đón của bạn trên Google Maps'
                      : 'Chỉ đường Google Maps tới Điểm tập kết'}
                  </button>
                </div>
              </div>
            )}

            {/* Khung thông tin eSIM QR Code & Mã kích hoạt hoặc Điểm nhận SIM */}
            {isSimPurchase && isConfirmed && (
              <div style={{
                marginTop: '14px',
                padding: '12px 14px',
                borderRadius: '10px',
                backgroundColor: '#ecfdf5',
                border: '1.5px solid #a7f3d0',
                fontSize: '0.82rem',
                color: '#065f46'
              }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px' }}>
                  <Unlock size={14} color="#059669" /> Thông tin Kích hoạt SIM / eSIM (Đã mở khóa):
                </div>

                {booking.unlocked_sim_data?.sim_type === 'esim' || booking.tour_title?.toLowerCase()?.includes('esim') ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {booking.unlocked_sim_data?.qr_code_url && (
                        <div style={{ padding: '6px', backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                          <img 
                            src={booking.unlocked_sim_data.qr_code_url} 
                            alt="eSIM QR Code" 
                            style={{ width: '80px', height: '80px', display: 'block' }}
                          />
                        </div>
                      )}
                      <div style={{ flex: 1, fontSize: '0.78rem' }}>
                        <div><strong>Mã kích hoạt (Activation):</strong> <code style={{ backgroundColor: '#fff', padding: '2px 5px', borderRadius: '4px' }}>{booking.unlocked_sim_data?.activation_code || `VM-ESIM-${booking.id}`}</code></div>
                        <div style={{ marginTop: '3px' }}><strong>SM-DP+ Address:</strong> {booking.unlocked_sim_data?.smdp_address || 'smdp.vietual.vn'}</div>
                        <div style={{ marginTop: '3px', color: '#047857' }}>📲 <em>Mở Cài đặt &gt; Di động &gt; Thêm eSIM &gt; Quét mã QR này.</em></div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div>📍 <strong>Điểm nhận SIM:</strong> {booking.unlocked_address || 'Quầy Vietual Cột 10 Ga đến Quốc tế Sân bay TSN'}</div>
                  </div>
                )}
                {booking.unlocked_sim_data?.hotline && (
                  <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #6ee7b7' }}>
                    📞 <strong>Hotline hỗ trợ kỹ thuật viễn thông:</strong> {booking.unlocked_sim_data.hotline}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pricing Table */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', marginBottom: '20px' }}>
            <div style={{ backgroundColor: '#f1f5f9', padding: '10px 16px', fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
              Chi tiết thanh toán
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#334155' }}>
                <span>
                  {isVehicleRental
                    ? `Giá thuê xe (${formatVND(booking.unit_price)}/ngày × ${booking.lease_duration_months || 1} ngày × ${booking.quantity} xe)`
                    : isHouseDeposit
                    ? `Tiền đặt cọc giữ chỗ căn hộ (Giá thuê: ${formatVND(booking.unit_price)}/tháng)`
                    : isSimPurchase
                    ? `Giá gói SIM (${formatVND(booking.unit_price)} × ${booking.quantity} SIM)`
                    : `Giá vé đơn vị (${formatVND(booking.unit_price)} × ${booking.quantity})`}
                </span>
                <span style={{ fontWeight: 600 }}>{formatVND(booking.total_amount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#334155' }}>
                <span>Phí dịch vụ & Bảo chứng Escrow</span>
                <span style={{ color: '#059669', fontWeight: 600 }}>Miễn phí (0 ₫)</span>
              </div>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '1.05rem',
                color: '#0f172a',
                paddingTop: '10px',
                borderTop: '1px dashed #cbd5e1',
                marginTop: '4px'
              }}>
                <strong style={{ fontWeight: 800 }}>
                  {isHouseDeposit ? 'TỔNG TIỀN CỌC GIỮ CHỖ:' : 'TỔNG TIỀN THANH TOÁN:'}
                </strong>
                <strong style={{ fontWeight: 800, color: isVehicleRental ? '#ea580c' : (isSimPurchase ? '#059669' : '#e11d48'), fontSize: '1.2rem' }}>
                  {formatVND(booking.total_amount)}
                </strong>
              </div>
            </div>
          </div>

          {/* Escrow Trust Seal */}
          <div style={{
            display: 'flex',
            gap: '12px',
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '10px',
            padding: '12px 14px'
          }}>
            <ShieldCheck size={24} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.78rem', color: '#166534', lineHeight: 1.45 }}>
              <strong>Chính sách Bảo chứng Escrow Vietual:</strong> Tiền của bạn được Sàn Vietual tạm giữ an toàn.{' '}
              {isVehicleRental
                ? 'Nhà xe chỉ nhận được tiền quyết toán sau khi đã bàn giao xe thành công cho bạn. Hoàn tiền 100% về Ví nếu bạn hủy trước ngày nhận xe tối thiểu 2 ngày.'
                : isHouseDeposit
                ? 'Chủ nhà chỉ nhận được tiền cọc sau khi bàn giao căn hộ đúng mô tả. Hoàn cọc 100% nếu bạn hủy trước ngày nhận nhà tối thiểu 2 ngày.'
                : isSimPurchase
                ? 'Nhà mạng / Đại lý chỉ nhận được tiền quyết toán sau khi SIM đã được kích hoạt thành công và có sóng 4G ổn định. Hoàn tiền 100% nếu thiết bị không tương thích hoặc SIM lỗi mạng.'
                : 'Nhà cung cấp dịch vụ chỉ nhận được khoản thanh toán sau khi chuyến tour kết thúc theo cam kết.'}
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div style={{
          padding: '14px 24px',
          backgroundColor: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <button
            onClick={handlePrint}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              color: '#334155',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Printer size={15} /> In / Lưu Hóa đơn
          </button>

          <div style={{ display: 'flex', gap: '10px' }}>
            {isAwaiting && onOpenPaymentQR && (
              <button
                onClick={() => {
                  onClose();
                  onOpenPaymentQR(booking);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#e11d48',
                  color: '#fff',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 4px rgba(225, 29, 72, 0.25)'
                }}
              >
                <CreditCard size={15} /> Thanh toán VietQR
              </button>
            )}

            <button
              onClick={onClose}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
