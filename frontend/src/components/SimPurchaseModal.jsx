import React, { useState, useEffect } from 'react';
import { 
  X, ShieldCheck, CreditCard, Wallet, 
  AlertCircle, RefreshCw, Lock, Smartphone, Wifi, QrCode, MapPin, Check, Calendar, Info, PhoneCall
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking, createSimPurchaseWithWallet } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

export default function SimPurchaseModal({ 
  isOpen, 
  onClose, 
  service, 
  initialDate = '',
  contactRequestId = null,
  onOpenVietQRModal, 
  onOpenWalletDepositModal, 
  onSuccess 
}) {
  const { user, isAuthenticated } = useAuth();

  const extra = service?.extra_attributes || {};
  const isEsim = (extra.sim_type === 'esim') || (service?.title?.toLowerCase()?.includes('esim'));
  const telco = extra.telco || 'Viettel';
  const dataPlan = extra.data_plan || 'Tốc độ cao';
  const validityDays = extra.validity_days || 15;
  const unitPrice = Number(service?.price || 0);

  const [activationDate, setActivationDate] = useState(initialDate || '');
  const [quantity, setQuantity] = useState(1);
  const [receiveEmail, setReceiveEmail] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState(isEsim ? 'email_qr' : 'airport_pickup');
  const [selectedAirportCounter, setSelectedAirportCounter] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('wallet'); // 'wallet' | 'vietqr'
  const [submitting, setSubmitting] = useState(false);

  // Ví cá nhân
  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingBalance, setLoadingBalance] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialDate) setActivationDate(initialDate);
      else {
        const today = new Date().toISOString().split('T')[0];
        setActivationDate(today);
      }
      setQuantity(1);
      setReceiveEmail(user?.email || '');
      setDeliveryMethod(isEsim ? 'email_qr' : 'airport_pickup');
      if (extra.airport_counters && extra.airport_counters.length > 0) {
        setSelectedAirportCounter(extra.airport_counters[0]);
      } else {
        setSelectedAirportCounter('Quầy Sân bay Tân Sơn Nhất (Ga đến Quốc tế)');
      }
      setShippingAddress('');
    }
  }, [isOpen, initialDate, isEsim, user, extra.airport_counters]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      async function loadBal() {
        setLoadingBalance(true);
        try {
          const res = await getMyWalletBalance();
          const bal = res?.data?.wallet_balance ?? res?.wallet_balance ?? res?.balance ?? 0;
          setWalletBalance(Number(bal));
        } catch (err) {
          console.error('Lỗi lấy số dư ví:', err);
        } finally {
          setLoadingBalance(false);
        }
      }
      loadBal();
    }
  }, [isOpen, isAuthenticated]);

  if (!isOpen || !service) return null;

  const todayStr = new Date().toISOString().split('T')[0];
  const safeQty = Math.max(1, parseInt(quantity, 10) || 1);
  const totalAmount = unitPrice * safeQty;
  const isWalletSufficient = walletBalance >= totalAmount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để tiến hành mua SIM.');
      return;
    }

    if (!activationDate) {
      toast.error('Vui lòng chọn ngày kích hoạt hoặc ngày nhận SIM.');
      return;
    }

    if (isEsim && !receiveEmail.trim()) {
      toast.error('Vui lòng nhập Email để nhận mã QR kích hoạt eSIM.');
      return;
    }

    if (!isEsim && deliveryMethod === 'hotel_delivery' && !shippingAddress.trim()) {
      toast.error('Vui lòng nhập địa chỉ khách sạn hoặc địa chỉ nhận thẻ SIM.');
      return;
    }

    setSubmitting(true);
    try {
      let deliveryNote = '';
      if (isEsim) {
        deliveryNote = `eSIM Kỹ thuật số - Gửi mã QR qua Email: ${receiveEmail.trim()}`;
      } else if (deliveryMethod === 'airport_pickup') {
        deliveryNote = `SIM Vật lý - Nhận tại: ${selectedAirportCounter}`;
      } else {
        deliveryNote = `SIM Vật lý - Giao tận nơi: ${shippingAddress.trim()}`;
      }

      const payload = {
        service_id: service.id,
        booking_type: 'sim_purchase',
        move_in_date: activationDate,
        quantity: safeQty,
        contact_request_id: contactRequestId,
        special_requests: deliveryNote
      };

      if (paymentMethod === 'wallet') {
        if (!isWalletSufficient) {
          toast.error('Số dư Ví sàn không đủ để thanh toán. Vui lòng nạp thêm tiền hoặc chọn VietQR.');
          setSubmitting(false);
          return;
        }

        const res = await createSimPurchaseWithWallet(payload);
        toast.success(res?.message || 'Thanh toán mua SIM thành công qua Ví sàn!');
        onClose();
        if (onSuccess) onSuccess(res?.data);
      } else {
        // Thanh toán VietQR
        const res = await createBooking(payload);
        const bookingData = res?.data || res;
        toast.success('Tạo đơn mua SIM thành công! Vui lòng quét mã VietQR để thanh toán.');
        onClose();
        if (onOpenVietQRModal) {
          onOpenVietQRModal(bookingData);
        }
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tạo đơn mua SIM. Vui lòng thử lại.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-md">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                {isEsim ? 'Đặt Mua eSIM Du Lịch 4G' : 'Đặt Mua Thẻ SIM Du Lịch 4G'}
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {isEsim ? 'Kỹ thuật số (QR)' : 'Thẻ vật lý'}
                </span>
              </h3>
              <p className="text-xs text-gray-500 line-clamp-1">{service.title}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 flex-1">
          {/* Thông tin gói cước */}
          <div className="p-4 bg-gradient-to-br from-gray-50 to-emerald-50/30 rounded-xl border border-gray-200/80">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Gói cước đã chọn</span>
                <h4 className="font-semibold text-gray-900 text-base mt-0.5">{service.title}</h4>
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-200 text-xs font-medium text-gray-700 rounded-lg shadow-sm">
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" /> Nhà mạng: <b className="capitalize">{telco}</b>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-200 text-xs font-medium text-gray-700 rounded-lg shadow-sm">
                    <Wifi className="w-3.5 h-3.5 text-blue-600" /> Data: <b className="text-blue-700">{dataPlan}</b>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-200 text-xs font-medium text-gray-700 rounded-lg shadow-sm">
                    <Calendar className="w-3.5 h-3.5 text-purple-600" /> Thời hạn: <b>{validityDays} ngày</b>
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs text-gray-400 block">Đơn giá</span>
                <span className="text-lg font-bold text-emerald-600">{unitPrice.toLocaleString('vi-VN')} ₫</span>
                <span className="text-xs text-gray-400 block">/ SIM</span>
              </div>
            </div>
          </div>

          {/* Chọn số lượng & Ngày kích hoạt */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" /> Ngày kích hoạt / Đến VN *
              </label>
              <input 
                type="date"
                min={todayStr}
                value={activationDate}
                onChange={(e) => setActivationDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium"
              />
              <p className="text-[11px] text-gray-500 mt-1">Gói cước tính ngày kể từ ngày kích hoạt này.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600" /> Số lượng SIM *
              </label>
              <div className="flex items-center border border-gray-300 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity(Math.max(1, safeQty - 1))}
                  className="px-4 py-2.5 bg-gray-50 text-gray-700 hover:bg-gray-100 font-bold text-base transition-colors"
                >
                  -
                </button>
                <input 
                  type="number"
                  min="1"
                  max="50"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                  className="w-full text-center py-2.5 text-sm font-semibold border-x border-gray-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantity(safeQty + 1)}
                  className="px-4 py-2.5 bg-gray-50 text-gray-700 hover:bg-gray-100 font-bold text-base transition-colors"
                >
                  +
                </button>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">Có thể mua cho cả nhóm bạn hoặc gia đình.</p>
            </div>
          </div>

          {/* Phương thức nhận SIM */}
          {isEsim ? (
            <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200/80 space-y-2">
              <label className="block text-xs font-semibold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-emerald-600" /> Email nhận mã QR kích hoạt eSIM *
              </label>
              <input 
                type="email"
                value={receiveEmail}
                onChange={(e) => setReceiveEmail(e.target.value)}
                placeholder="vd: expat.traveler@gmail.com"
                required
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
              />
              <p className="text-[11px] text-emerald-700 flex items-center gap-1">
                <Info className="w-3.5 h-3.5" /> Mã QR và thông số SM-DP+ sẽ mở khóa trực tiếp trên Voucher & gửi về Email này sau khi thanh toán.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Hình thức nhận Thẻ SIM Vật lý
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('airport_pickup')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    deliveryMethod === 'airport_pickup'
                      ? 'border-emerald-600 bg-emerald-50/50 text-emerald-900 ring-2 ring-emerald-500/20'
                      : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <MapPin className="w-4 h-4 text-emerald-600" /> Nhận tại Sân bay
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">Quầy dịch vụ ga đến TSN / Nội Bài</p>
                </button>

                <button
                  type="button"
                  onClick={() => setDeliveryMethod('hotel_delivery')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    deliveryMethod === 'hotel_delivery'
                      ? 'border-emerald-600 bg-emerald-50/50 text-emerald-900 ring-2 ring-emerald-500/20'
                      : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <MapPin className="w-4 h-4 text-blue-600" /> Giao tận nơi / Khách sạn
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">Ship đến sảnh khách sạn</p>
                </button>
              </div>

              {deliveryMethod === 'airport_pickup' ? (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Chọn quầy sân bay nhận SIM:</label>
                  <select
                    value={selectedAirportCounter}
                    onChange={(e) => setSelectedAirportCounter(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {extra.airport_counters && extra.airport_counters.length > 0 ? (
                      extra.airport_counters.map((c, idx) => (
                        <option key={idx} value={c}>{c}</option>
                      ))
                    ) : (
                      <>
                        <option value="Sân bay Tân Sơn Nhất: Quầy VietMate Cột 10 Ga đến Quốc tế">Sân bay Tân Sơn Nhất: Quầy Cột 10 Ga đến Quốc tế</option>
                        <option value="Sân bay Nội Bài: Quầy Dịch vụ Viễn thông Tầng 1 Ga đến T2">Sân bay Nội Bài: Quầy Viễn thông Tầng 1 Ga T2</option>
                        <option value="Sân bay Đà Nẵng: Quầy Tourist Information Ga Quốc tế">Sân bay Đà Nẵng: Quầy Ga Quốc tế</option>
                      </>
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Địa chỉ khách sạn / Nơi nhận:</label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="vd: Khách sạn Rex Hotel, 141 Nguyễn Huệ, Quận 1, TP.HCM"
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Phương thức thanh toán Escrow */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
              Phương thức thanh toán (Bảo lãnh Escrow)
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option 1: Ví sàn Vietual Wallet */}
              <div 
                onClick={() => setPaymentMethod('wallet')}
                className={`cursor-pointer p-4 rounded-xl border transition-all ${
                  paymentMethod === 'wallet' 
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20' 
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-gray-900">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span>Ví Vietual Wallet</span>
                  </div>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase">
                    1-Click Khuyên dùng
                  </span>
                </div>
                <div className="text-xs text-gray-500">
                  Số dư: <span className="font-bold text-gray-800">{walletBalance.toLocaleString('vi-VN')} ₫</span>
                  {!isWalletSufficient && (
                    <span className="text-red-500 ml-1 block font-medium">Thiếu {(totalAmount - walletBalance).toLocaleString('vi-VN')} ₫</span>
                  )}
                </div>
              </div>

              {/* Option 2: VietQR Ngân hàng */}
              <div 
                onClick={() => setPaymentMethod('vietqr')}
                className={`cursor-pointer p-4 rounded-xl border transition-all ${
                  paymentMethod === 'vietqr' 
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20' 
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-gray-900">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <span>Mã VietQR Ngân hàng</span>
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Quét QR chuyển khoản từ mọi App Ngân hàng Việt Nam (MB, VCB, Techcombank...).
                </p>
              </div>
            </div>

            {paymentMethod === 'wallet' && !isWalletSufficient && (
              <div className="flex items-center justify-between p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Số dư ví chưa đủ để thanh toán {totalAmount.toLocaleString('vi-VN')} ₫.</span>
                </div>
                {onOpenWalletDepositModal && (
                  <button
                    type="button"
                    onClick={onOpenWalletDepositModal}
                    className="px-3 py-1 bg-amber-600 text-white rounded-lg font-semibold hover:bg-amber-700 transition-colors shadow-sm"
                  >
                    Nạp ví ngay
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Cam kết Escrow */}
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-900 space-y-0.5">
              <span className="font-bold">Bảo lãnh Hoàn tiền 100% của Sàn VietMate:</span>
              <p className="text-blue-700 leading-relaxed">
                Tiền của bạn được giữ an toàn tại tài khoản Escrow. Tiền chỉ được quyết toán cho Nhà mạng khi SIM đã kích hoạt thành công và có sóng 4G ổn định. Hoàn tiền 100% nếu thiết bị không tương thích hoặc SIM lỗi mạng.
              </p>
            </div>
          </div>

          {/* Tóm tắt thanh toán */}
          <div className="pt-2 border-t border-gray-200 space-y-2 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Đơn giá gói SIM:</span>
              <span>{unitPrice.toLocaleString('vi-VN')} ₫</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Số lượng:</span>
              <span>x {safeQty} SIM</span>
            </div>
            <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-dashed border-gray-200">
              <span>Tổng thanh toán (Escrow):</span>
              <span className="text-xl text-emerald-600">{totalAmount.toLocaleString('vi-VN')} ₫</span>
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting || (paymentMethod === 'wallet' && !isWalletSufficient)}
              className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-600/30 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Đang xử lý...
                </>
              ) : paymentMethod === 'wallet' ? (
                <>
                  <Lock className="w-4 h-4" />
                  Thanh toán ngay ({totalAmount.toLocaleString('vi-VN')} ₫)
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  Lấy mã VietQR ({totalAmount.toLocaleString('vi-VN')} ₫)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

