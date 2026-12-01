import React, { useState, useEffect } from 'react';
import { 
  X, ShieldCheck, CreditCard, Wallet, 
  AlertCircle, RefreshCw, Lock, Smartphone, Wifi, QrCode, MapPin, Check, Calendar, Info, PhoneCall,
  User, Mail, Phone, Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { createBooking, createSimPurchaseWithWallet } from '../api/bookings';
import { getMyWalletBalance } from '../api/wallet';
import { useAuth } from '../context/AuthContext';

// Các tùy chọn số ngày sử dụng phổ biến cho khách du lịch / công tác
const DURATION_OPTIONS = [
  { days: 3, label: '3 Ngày' },
  { days: 5, label: '5 Ngày', popular: true },
  { days: 7, label: '7 Ngày' },
  { days: 10, label: '10 Ngày' },
  { days: 15, label: '15 Ngày' },
  { days: 30, label: '30 Ngày' }
];

// Các mức dung lượng Data
const DATA_PLAN_OPTIONS = [
  { id: '1gb', label: '1 GB / ngày', sub: 'Tốc độ cao 4G', pricePerDay: 25000 },
  { id: '2gb', label: '2 GB / ngày', sub: 'Khuyên dùng (Tối ưu)', pricePerDay: 35000, recommended: true },
  { id: '3gb', label: '3 GB / ngày', sub: 'Lướt web & Xem video', pricePerDay: 48000 },
  { id: '5gb', label: '5 GB / ngày', sub: 'Làm việc & Họp online', pricePerDay: 65000 },
  { id: 'unlimited', label: 'Không giới hạn Data', sub: 'Max Speed 4G/5G', pricePerDay: 85000 }
];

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
  const defaultDays = Number(extra.validity_days) || 5;

  // State cấu hình gói SIM
  const [selectedDays, setSelectedDays] = useState(defaultDays);
  const [selectedDataPlan, setSelectedDataPlan] = useState('2gb');
  const [quantity, setQuantity] = useState(1);
  const [activationDate, setActivationDate] = useState(initialDate || '');

  // State thông tin khách hàng (Tự động điền từ thông tin đăng nhập)
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Phương thức nhận & thanh toán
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
      setSelectedDays(DURATION_OPTIONS.some(d => d.days === defaultDays) ? defaultDays : 5);
      setSelectedDataPlan('2gb');
      setQuantity(1);

      // Tự động điền thông tin đăng nhập của khách hàng
      const profile = user?.foreigner_profile;
      setCustomerName(profile?.full_name || user?.username || '');
      setCustomerEmail(user?.email || '');
      setCustomerPhone(profile?.phone_number || user?.phone || '');

      setDeliveryMethod(isEsim ? 'email_qr' : 'airport_pickup');
      if (extra.airport_counters && extra.airport_counters.length > 0) {
        setSelectedAirportCounter(extra.airport_counters[0]);
      } else {
        setSelectedAirportCounter('Quầy Sân bay Tân Sơn Nhất (Ga đến Quốc tế)');
      }
      setShippingAddress('');
    }
  }, [isOpen, initialDate, isEsim, user, defaultDays, extra.airport_counters]);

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

  // Tính toán mức giá tự động theo số ngày & gói data đã chọn
  const currentPlan = DATA_PLAN_OPTIONS.find(p => p.id === selectedDataPlan) || DATA_PLAN_OPTIONS[1];
  const safeQty = Math.max(1, parseInt(quantity, 10) || 1);
  const safeDays = Math.max(1, parseInt(selectedDays, 10) || 5);

  // Đơn giá 1 SIM tính theo công thức: Giá ngày * Số ngày (Chiết khấu giảm dần theo số ngày)
  const discountFactor = safeDays >= 30 ? 0.75 : safeDays >= 15 ? 0.82 : safeDays >= 10 ? 0.88 : safeDays >= 7 ? 0.92 : 1.0;
  const singleSimPrice = Math.round((currentPlan.pricePerDay * safeDays * discountFactor) / 1000) * 1000;
  const totalAmount = singleSimPrice * safeQty;
  const isWalletSufficient = walletBalance >= totalAmount;
  const todayStr = new Date().toISOString().split('T')[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để tiến hành mua SIM.');
      return;
    }

    if (!customerName.trim()) {
      toast.error('Vui lòng nhập họ và tên người nhận SIM / eSIM.');
      return;
    }

    if (!customerEmail.trim()) {
      toast.error('Vui lòng nhập Email để nhận thông tin kích hoạt và hóa đơn.');
      return;
    }

    if (!activationDate) {
      toast.error('Vui lòng chọn ngày kích hoạt hoặc ngày nhận SIM.');
      return;
    }

    if (!isEsim && deliveryMethod === 'hotel_delivery' && !shippingAddress.trim()) {
      toast.error('Vui lòng nhập địa chỉ khách sạn hoặc địa chỉ nhận thẻ SIM.');
      return;
    }

    setSubmitting(true);
    try {
      const deliveryDetail = isEsim
        ? `eSIM Kỹ thuật số - Gửi mã QR qua Email: ${customerEmail.trim()}`
        : deliveryMethod === 'airport_pickup'
        ? `SIM Vật lý - Nhận tại Quầy sân bay: ${selectedAirportCounter}`
        : `SIM Vật lý - Giao tận nơi: ${shippingAddress.trim()}`;

      const packageDetail = [
        `[ĐƠN ĐĂNG KÝ GÓI CƯỚC SIM 4G DU LỊCH]`,
        `• Khách hàng: ${customerName.trim()} | SĐT: ${customerPhone.trim() || 'Chưa cung cấp'} | Email: ${customerEmail.trim()}`,
        `• Gói cước: ${safeDays} Ngày - Mức Data: ${currentPlan.label}`,
        `• Số lượng: ${safeQty} SIM (Đơn giá gói: ${singleSimPrice.toLocaleString('vi-VN')} ₫/SIM)`,
        `• Ngày kích hoạt: ${activationDate}`,
        `• Hình thức nhận: ${deliveryDetail}`
      ].join('\n');

      const payload = {
        service_id: service.id,
        booking_type: 'sim_purchase',
        move_in_date: activationDate,
        quantity: safeQty,
        contact_request_id: contactRequestId,
        special_requests: packageDetail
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
      <div className="relative bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-md">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                {isEsim ? 'Đăng Ký eSIM Du Lịch 4G' : 'Đăng Ký Thẻ SIM Du Lịch 4G'}
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {isEsim ? 'Kỹ thuật số (QR)' : 'Thẻ vật lý'}
                </span>
              </h3>
              <p className="text-xs text-gray-500 line-clamp-1">{service.title} • Nhà mạng {telco}</p>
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
          {/* BƯỚC 1: CHỌN SỐ NGÀY SỬ DỤNG */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" /> 1. Chọn thời gian sử dụng (Số ngày) *
              </label>
              <span className="text-xs text-emerald-700 font-bold">{selectedDays} Ngày</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {DURATION_OPTIONS.map(opt => {
                const isSelected = selectedDays === opt.days;
                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setSelectedDays(opt.days)}
                    className={`relative py-2.5 px-2 rounded-xl border text-center transition-all ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-md font-bold'
                        : 'border-gray-200 hover:border-emerald-400 bg-white text-gray-700 font-semibold text-xs'
                    }`}
                  >
                    {opt.popular && !isSelected && (
                      <span className="absolute -top-1.5 right-1 px-1 py-0.2 bg-amber-500 text-white rounded text-[8px] font-extrabold uppercase">
                        Hot
                      </span>
                    )}
                    <div className="text-xs">{opt.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* BƯỚC 2: CHỌN MỨC DUNG LƯỢNG DATA */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-blue-600" /> 2. Chọn mức dung lượng Data 4G tốc độ cao *
              </label>
              <span className="text-xs text-blue-700 font-bold">{currentPlan.label}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DATA_PLAN_OPTIONS.map(plan => {
                const isSelected = selectedDataPlan === plan.id;
                return (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedDataPlan(plan.id)}
                    className={`cursor-pointer p-3 rounded-xl border transition-all flex items-center justify-between ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 shadow-sm'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        isSelected ? 'border-blue-600 bg-blue-600' : 'border-gray-300'
                      }`}>
                        {isSelected && <Check className="w-2.5 h-2.5 text-white" />}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                          {plan.label}
                          {plan.recommended && (
                            <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[9px] font-bold">
                              Khuyên dùng
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-500">{plan.sub}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-extrabold text-blue-600">
                        {Math.round((plan.pricePerDay * selectedDays * (selectedDays >= 30 ? 0.75 : selectedDays >= 15 ? 0.82 : 1)) / 1000) * 1000 >= 1000000 
                          ? `${(Math.round((plan.pricePerDay * selectedDays * (selectedDays >= 30 ? 0.75 : selectedDays >= 15 ? 0.82 : 1)) / 10000) / 100).toFixed(2)} tr ₫`
                          : `${(Math.round((plan.pricePerDay * selectedDays * (selectedDays >= 30 ? 0.75 : selectedDays >= 15 ? 0.82 : 1)) / 1000)).toLocaleString('vi-VN')}k ₫`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BƯỚC 3: SỐ LƯỢNG SIM VÀ NGÀY KÍCH HOẠT */}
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
              <p className="text-[11px] text-gray-500 mt-1">Đơn giá: {singleSimPrice.toLocaleString('vi-VN')} ₫/gói</p>
            </div>
          </div>

          {/* BƯỚC 4: THÔNG TIN KHÁCH HÀNG (TỰ ĐIỀN TỪ TÀI KHOẢN ĐĂNG NHẬP) */}
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-emerald-600" /> 3. Thông tin người nhận SIM (Tự động điền) *
              </span>
              <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Lấy từ tài khoản đăng nhập
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="vd: John Doe"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Email nhận thông tin *</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="john.doe@gmail.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">SĐT / WhatsApp *</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+84 901 234 567"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Phương thức nhận SIM */}
          {isEsim ? (
            <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <QrCode className="w-4 h-4 text-emerald-600" /> Nhận mã QR cài đặt eSIM qua Email
              </div>
              <p className="text-[11px] text-emerald-700 mt-1">
                Mã QR eSIM và chuỗi kích hoạt SM-DP+ sẽ tự động gửi đến <strong>{customerEmail || 'Email của bạn'}</strong> và mở khóa trực tiếp trên Hóa đơn Voucher sau khi thanh toán.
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
                        <option value="Sân bay Tân Sơn Nhất: Quầy Vietual Cột 10 Ga đến Quốc tế">Sân bay Tân Sơn Nhất: Quầy Cột 10 Ga đến Quốc tế</option>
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

              {/* Option 2: Thẻ quốc tế Visa / Mastercard */}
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
                    <span>Thẻ quốc tế Visa / Mastercard</span>
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Thanh toán trực tuyến an toàn qua cổng Stripe, xác nhận mở khóa mã eSIM tức thì.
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
              <span className="font-bold">Bảo lãnh Hoàn tiền 100% của Sàn Vietual:</span>
              <p className="text-blue-700 leading-relaxed">
                Tiền của bạn được giữ an toàn tại tài khoản Escrow. Tiền chỉ được quyết toán cho Nhà mạng khi SIM đã kích hoạt thành công và có sóng 4G ổn định. Hoàn tiền 100% nếu thiết bị không tương thích hoặc SIM lỗi mạng.
              </p>
            </div>
          </div>

          {/* Tóm tắt thanh toán tự động */}
          <div className="pt-2 border-t border-gray-200 space-y-2 text-sm bg-gray-50 p-3 rounded-xl">
            <div className="flex justify-between text-gray-600 text-xs">
              <span>Gói cước đã chọn:</span>
              <span className="font-bold text-gray-800">{safeDays} Ngày • {currentPlan.label}</span>
            </div>
            <div className="flex justify-between text-gray-600 text-xs">
              <span>Đơn giá gói / SIM:</span>
              <span>{singleSimPrice.toLocaleString('vi-VN')} ₫</span>
            </div>
            <div className="flex justify-between text-gray-600 text-xs">
              <span>Số lượng:</span>
              <span>x {safeQty} SIM</span>
            </div>
            <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-dashed border-gray-300">
              <span>Tổng thanh toán (Escrow):</span>
              <span className="text-xl text-emerald-600 font-extrabold">{totalAmount.toLocaleString('vi-VN')} ₫</span>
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
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || (paymentMethod === 'wallet' && !isWalletSufficient)}
              className={`px-6 py-2.5 rounded-xl font-bold text-sm text-white flex items-center gap-2 shadow-lg transition-all ${
                submitting || (paymentMethod === 'wallet' && !isWalletSufficient)
                  ? 'bg-gray-400 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700 hover:shadow-emerald-600/30 active:scale-95'
              }`}
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Đang xử lý...
                </>
              ) : paymentMethod === 'wallet' ? (
                <>
                  <Wallet className="w-4 h-4" /> Thanh toán 1-Click ({totalAmount.toLocaleString('vi-VN')} ₫)
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" /> Thanh toán Thẻ Visa/Mastercard ({totalAmount.toLocaleString('vi-VN')} ₫)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

