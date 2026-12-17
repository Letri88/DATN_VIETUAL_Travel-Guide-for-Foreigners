import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { 
  X, CheckCircle2, Clock, XCircle, ShieldCheck, 
  Printer, Calendar, Users, MapPin, Building2, 
  Receipt, CreditCard, Unlock, Download
} from 'lucide-react';
import { toast } from 'sonner';
import { downloadBookingETicket } from '../api/bookings';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function BookingBillModal({ booking, isOpen, onClose, onOpenPaymentQR }) {
  const { t, i18n } = useTranslation();
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const dynamicTexts = useMemo(() => {
    if (!booking) return [];
    return [
      booking.tour_title,
      booking.tour_region_name,
      booking.refund_reason,
      booking.unlocked_address,
      booking.customer_pickup_address,
      booking.pickup_location,
      booking.meeting_point,
      booking.tour_meeting_point,
      booking.status_display,
    ].filter(Boolean);
  }, [booking]);

  const { tr } = useAutoTranslate(dynamicTexts);

  if (!isOpen || !booking) return null;

  const dateLocale = i18n.language === 'vi' ? 'vi-VN' : i18n.language === 'ja' ? 'ja-JP' : i18n.language === 'ko' ? 'ko-KR' : i18n.language === 'ru' ? 'ru-RU' : i18n.language === 'zh' ? 'zh-CN' : 'en-US';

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

  const handleDownloadPdf = async () => {
    if (!booking?.id || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadBookingETicket(booking.id);
      toast.success(t('booking_modals.eticket_downloaded', 'Đã tải Vé điện tử PDF (kèm mã QR)!'));
    } catch (err) {
      toast.error(err?.response?.data?.message || t('booking_modals.eticket_download_error', 'Không thể tải Vé PDF lúc này.'));
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopy = (text, label) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      toast.success(t('booking_modals.copied_label', { label, defaultValue: `Đã sao chép ${label}!` }));
    }
  };

  const eventDate = booking.departure_date || booking.move_in_date;

  return createPortal(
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
          fontFamily: 'var(--font-body)'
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
                  ? t('booking_modals.bill_vehicle_title', 'VOUCHER & BIÊN LAI THUÊ PHƯƠNG TIỆN')
                  : isHouseDeposit
                  ? t('booking_modals.bill_house_title', 'HÓA ĐƠN ĐẶT CỌC CĂN HỘ (ESCROW)')
                  : isSimPurchase
                  ? t('booking_modals.bill_sim_title', 'VOUCHER & MÃ KÍCH HOẠT SIM 4G / eSIM')
                  : t('booking_modals.bill_tour_title', 'HÓA ĐƠN ĐẶT DỊCH VỤ (ESCROW)')}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
                {t('booking_modals.order_code', 'Mã đơn')}: <strong style={{ color: '#f8fafc' }}>#{booking.id}</strong> • Vietual Escrow Certified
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
                {booking.status === 'refunded'
                  ? t('booking_modals.status_refunded', 'Đã hoàn tiền về thẻ thanh toán')
                  : (booking.status_display
                    ? tr(booking.status_display)
                    : (isConfirmed
                      ? t('booking_modals.status_confirmed', 'Đã xác nhận & Thanh toán')
                      : (isCancelled
                        ? t('booking_modals.status_cancelled', 'Đã hủy')
                        : t('booking_modals.status_awaiting', 'Chờ thanh toán qua Thẻ (Stripe)'))))}
              </span>
            </div>

            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {booking.paid_at
                ? `${t('booking_modals.paid_at', 'Thanh toán')}: ${new Date(booking.paid_at).toLocaleDateString(dateLocale)}`
                : `${t('booking_modals.booked_at', 'Đặt lúc')}: ${new Date(booking.booked_at).toLocaleDateString(dateLocale)}`}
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
              <strong style={{ color: '#991b1b', fontSize: '0.85rem' }}>{t('booking_modals.refunded_box_title', 'Đã hoàn tiền do sự cố / khiếu nại:')}</strong>
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#b91c1c' }}>
                {t('booking_modals.reason_label', 'Lý do')}: {booking.refund_reason ? tr(booking.refund_reason) : t('booking_modals.refund_default_reason', 'Đã xử lý hoàn tiền theo thỏa thuận.')}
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
                {t('booking_modals.reference_code_title', 'MÃ ĐỐI SOÁT GIAO DỊCH (REFERENCE CODE)')}
              </span>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1d4ed8', letterSpacing: '0.5px', marginTop: '2px' }}>
                {booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`}
              </div>
              <span style={{ fontSize: '0.72rem', color: '#60a5fa' }}>
                {t('booking_modals.reference_code_desc', 'Mã định danh giao dịch bảo chứng trên hệ thống Vietual')}
              </span>
            </div>
            <button
              onClick={() => handleCopy(booking.transfer_memo || `VIETUAL BOOKING ${booking.id}`, t('booking_modals.reference_code_short', 'Mã đối soát'))}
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
              {t('common.copy', 'Sao chép')}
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
                  {tr(booking.tour_title)}
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px', fontSize: '0.8rem', color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <MapPin size={13} color="#e11d48" /> {booking.tour_region_name ? tr(booking.tour_region_name) : 'Vietnam'}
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
                  {isVehicleRental
                    ? t('booking_modals.handover_vehicle_date', 'Ngày nhận bàn giao xe:')
                    : isHouseDeposit
                    ? t('booking_modals.handover_house_date', 'Ngày nhận bàn giao nhà:')
                    : isSimPurchase
                    ? t('booking_modals.sim_activation_date', 'Ngày kích hoạt / Nhận SIM:')
                    : t('booking_modals.departure_date', 'Ngày khởi hành:')}
                </span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  <Calendar size={14} color="#0284c7" />
                  {eventDate ? new Date(eventDate).toLocaleDateString(dateLocale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '---'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>
                  {isVehicleRental
                    ? t('booking_modals.vehicle_duration_qty', 'Thời gian & Số lượng xe:')
                    : isHouseDeposit
                    ? t('booking_modals.house_lease_term', 'Thời hạn thuê cam kết:')
                    : isSimPurchase
                    ? t('booking_modals.sim_qty_label', 'Số lượng SIM / Gói:')
                    : t('booking_modals.guest_qty_label', 'Số lượng khách:')}
                </span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  {isVehicleRental ? (
                    <>
                      <Building2 size={14} color="#ea580c" />
                      {booking.lease_duration_months || 1} {t('booking_modals.days', 'ngày')} ({booking.quantity} {t('booking_modals.vehicles', 'xe')})
                    </>
                  ) : isHouseDeposit ? (
                    <>
                      <Building2 size={14} color="#059669" />
                      {booking.lease_duration_months || 1} {t('booking_modals.months', 'tháng')}
                    </>
                  ) : isSimPurchase ? (
                    <>
                      <Building2 size={14} color="#059669" />
                      {booking.quantity} SIM 4G
                    </>
                  ) : (
                    <>
                      <Users size={14} color="#059669" />
                      {booking.quantity} {t('booking_modals.guests', 'khách')}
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
                  <Unlock size={13} color={isVehicleRental ? '#ea580c' : '#059669'} /> {t('booking_modals.unlocked_handover_title', 'Thông tin Bàn giao (Đã mở khóa):')}
                </div>
                <div>📍 <strong>{isVehicleRental ? t('booking_modals.pickup_vehicle_addr', 'Địa chỉ nhận xe / Cửa hàng:') : t('booking_modals.pickup_house_addr', 'Địa chỉ nhận nhà:')}</strong> {booking.unlocked_address ? tr(booking.unlocked_address) : tr(booking.tour_region_name || 'Vietnam')}</div>
                {booking.unlocked_provider_email && (
                  <div style={{ marginTop: '2px' }}>✉️ <strong>{t('booking_modals.provider_email', 'Email Đối tác:')}</strong> {booking.unlocked_provider_email}</div>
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
                    <MapPin size={13} /> {t('booking_modals.open_google_maps', 'Mở Google Maps chỉ đường tới đây')}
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
                    ? t('booking_modals.pickup_customer_title', 'Đón khách tận nơi (Theo địa chỉ của bạn):')
                    : t('booking_modals.meeting_point_title', 'Điểm tập kết & Khởi hành Tour:')}
                </div>
                <div>
                  📍 <strong>{booking.pickup_type === 'customer_location' ? t('booking_modals.your_pickup_addr', 'Địa chỉ đón bạn:') : t('booking_modals.meeting_addr', 'Địa chỉ tập trung:')}</strong>{' '}
                  {booking.pickup_type === 'customer_location'
                    ? tr(booking.customer_pickup_address || booking.pickup_location || t('booking_modals.as_provided', 'Theo địa chỉ khách đã cung cấp'))
                    : tr(booking.meeting_point || booking.tour_meeting_point || booking.tour_region_name || 'Vietnam')}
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
                      ? t('booking_modals.view_pickup_maps', 'Xem vị trí đón của bạn trên Google Maps')
                      : t('booking_modals.directions_meeting_maps', 'Chỉ đường Google Maps tới Điểm tập kết')}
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
              {t('booking_modals.payment_details', 'Chi tiết thanh toán')}
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#334155' }}>
                <span>
                  {isVehicleRental
                    ? `${t('booking_modals.unit_vehicle', 'Giá thuê xe')} (${formatVND(booking.unit_price)} × ${booking.lease_duration_months || 1} × ${booking.quantity})`
                    : isHouseDeposit
                    ? `${t('booking_modals.unit_house', 'Tiền đặt cọc căn hộ')} (${formatVND(booking.unit_price)})`
                    : isSimPurchase
                    ? `${t('booking_modals.unit_sim', 'Giá gói SIM')} (${formatVND(booking.unit_price)} × ${booking.quantity})`
                    : `${t('booking_modals.unit_tour', 'Giá vé đơn vị')} (${formatVND(booking.unit_price)} × ${booking.quantity})`}
                </span>
                <span style={{ fontWeight: 600 }}>
                  {formatVND(
                    Number(booking.discount_amount) > 0 && Number(booking.original_amount) > 0
                      ? booking.original_amount
                      : booking.total_amount
                  )}
                </span>
              </div>
              {Number(booking.discount_amount) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#059669', fontWeight: 700 }}>
                  <span>
                    {t('vouchers.bill_discount_label', 'Giảm giá Voucher')}
                    {booking.voucher_code ? ` (${booking.voucher_code})` : ''}
                  </span>
                  <span>-{formatVND(booking.discount_amount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#334155' }}>
                <span>{t('booking_modals.escrow_fee_label', 'Phí dịch vụ & Bảo chứng Escrow')}</span>
                <span style={{ color: '#059669', fontWeight: 600 }}>{t('booking_modals.free_zero', 'Miễn phí (0 ₫)')}</span>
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
                  {isHouseDeposit ? t('booking_modals.total_deposit', 'TỔNG TIỀN CỌC GIỮ CHỖ:') : t('booking_modals.total_payment', 'TỔNG TIỀN THANH TOÁN:')}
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
              <strong>{t('booking_modals.escrow_policy_title', 'Chính sách Bảo chứng Escrow Vietual:')}</strong>{' '}
              {t('booking_modals.escrow_policy_desc', 'Tiền của bạn được Sàn Vietual tạm giữ an toàn. Nhà cung cấp chỉ nhận được quyết toán sau khi dịch vụ hoàn tất đúng cam kết. Hoàn tiền trực tiếp về thẻ Visa/Mastercard nếu hủy đúng hạn hoặc khiếu nại hợp lệ.')}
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
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {isConfirmed && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: downloadingPdf ? '#94a3b8' : '#0284c7',
                  color: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: downloadingPdf ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 6px rgba(2, 132, 199, 0.28)',
                }}
              >
                <Download size={15} />
                {downloadingPdf
                  ? t('booking_modals.downloading_pdf', 'Đang tạo PDF...')
                  : t('booking_modals.download_eticket_pdf', 'Tải Vé PDF (kèm QR)')}
              </button>
            )}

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
              <Printer size={15} /> {t('booking_modals.print_bill', 'In / Lưu Hóa đơn')}
            </button>
          </div>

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
                <CreditCard size={15} /> {t('booking_modals.pay_now_card', 'Thanh toán Thẻ (Stripe)')}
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
              {t('common.close', 'Đóng')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
