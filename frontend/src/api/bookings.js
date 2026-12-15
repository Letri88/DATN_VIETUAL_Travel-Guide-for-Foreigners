import apiClient from './client';

/**
 * API Đặt chỗ Tour (Kiểm tra tồn kho & trừ số chỗ trong transaction)
 * @param {Object} data { tour_departure_id, quantity }
 */
export async function createBooking(data) {
  const res = await apiClient.post('/api/bookings/', data);
  return res.data;
}

/**
 * API Lấy mã thanh toán VietQR động theo mô hình Escrow (Trung gian giữ tiền)
 * Tự động chuyển trạng thái đơn sang awaiting_payment ở lần gọi đầu tiên
 * @param {number|string} bookingId
 */
export async function getBookingPaymentQR(bookingId) {
  const res = await apiClient.get(`/api/bookings/${bookingId}/payment-qr/`);
  return res.data;
}

/**
 * API Lấy danh sách đơn đặt tour của người dùng hiện tại
 * @param {Object} params { status, page, page_size }
 */
export async function getUserBookings(params = {}) {
  const res = await apiClient.get('/api/bookings/', { params });
  return res.data;
}

/**
 * API Hủy đơn đặt tour (hoàn lại chỗ cho chuyến khởi hành & hoàn tiền bậc thang vào Ví)
 * @param {number|string} bookingId
 */
export async function cancelBooking(bookingId, reason = '') {
  const res = await apiClient.patch(`/api/bookings/${bookingId}/cancel/`, { reason });
  return res.data;
}

/**
 * API Xác nhận đã hoàn thành trải nghiệm dịch vụ (chuyển CONFIRMED -> COMPLETED)
 * @param {number|string} bookingId
 */
export async function completeBooking(bookingId) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/complete/`);
  return res.data;
}

/**
 * API Gửi đánh giá 1-5 sao + nhận xét sau khi Booking đã COMPLETED (Chức năng #9)
 * @param {number|string} bookingId
 * @param {Object} data { rating, comment }
 */
export async function submitBookingReview(bookingId, data) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/review/`, data);
  return res.data;
}

/**
 * API Lấy danh sách đánh giá công khai của 1 dịch vụ
 * @param {number|string} serviceId
 */
export async function getServiceReviews(serviceId) {
  const res = await apiClient.get(`/api/public/services/${serviceId}/reviews/`);
  return res.data;
}

/**
 * API Lấy chi tiết đơn đặt tour
 * @param {number|string} bookingId
 */
export async function getBookingDetail(bookingId) {
  const res = await apiClient.get(`/api/bookings/${bookingId}/`);
  return res.data;
}

/**
 * Tải file Vé điện tử / Hóa đơn PDF kèm mã QR cho đơn đã thanh toán (Tour / eSIM / Dịch vụ)
 * @param {number|string} bookingId
 */
export async function downloadBookingETicket(bookingId) {
  const res = await apiClient.get(`/api/bookings/${bookingId}/e-ticket/`, {
    responseType: 'blob',
  });
  const blob = new Blob([res.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `Vietual_ETicket_${bookingId}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

/**
 * API Quản trị viên Sàn xác nhận đã nhận tiền chuyển khoản (Admin Confirm)
 * Chuyển trạng thái sang confirmed và payout sang eligible
 * @param {number|string} bookingId
 */
export async function confirmBookingPayment(bookingId) {
  const res = await apiClient.post(`/api/admin/bookings/${bookingId}/confirm-payment/`);
  return res.data;
}

/**
 * API Khách hàng bấm 'Tôi đã chuyển khoản xong' trên popup VietQR
 * @param {number|string} bookingId
 */
export async function markBookingTransferred(bookingId) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/mark-transferred/`);
  return res.data;
}

/**
 * API Quản trị viên Sàn giải ngân chuyển tiền (90%) cho Provider
 * @param {number|string} bookingId
 */
export async function payoutBooking(bookingId) {
  const res = await apiClient.post(`/api/admin/bookings/${bookingId}/payout/`);
  return res.data;
}

/**
 * API Quản trị viên Sàn hoàn tiền cho Khách hàng khi có khiếu nại / hủy tour
 * @param {number|string} bookingId
 * @param {string} reason
 */
export async function refundBooking(bookingId, reason) {
  const res = await apiClient.post(`/api/admin/bookings/${bookingId}/refund/`, { reason });
  return res.data;
}

/**
 * API Nhà cung cấp (Provider) xem danh sách khách đặt tour và doanh thu thực nhận
 * @param {Object} params { status, tour_id, departure_date }
 */
export async function getProviderBookings(params = {}) {
  const res = await apiClient.get('/api/provider/bookings/', { params });
  return res.data;
}

/**
 * API Nhà cung cấp (Provider) quét/nhập mã QR trên Vé điện tử PDF để xác thực và đánh dấu Check-in
 * @param {string} qrPayload Chuỗi mã QR (VD: VIETUAL-ETICKET|ID:...|SIG:... hoặc LPA:1$...)
 */
export async function providerQRCheckIn(qrPayload) {
  const res = await apiClient.post('/api/provider/bookings/qr-checkin/', { qr_payload: qrPayload });
  return res;
}

/**
 * API Quản trị viên Sàn giải ngân gộp toàn bộ công nợ cho 1 Nhà cung cấp (Provider)
 * @param {number|string} providerId
 */
export async function batchPayoutProvider(providerId) {
  const res = await apiClient.post(`/api/admin/providers/${providerId}/batch-payout/`);
  return res.data;
}

/**
 * API Khách hàng chủ động bấm 'Kiểm tra kết quả thanh toán' (chuẩn phong cách MoMo)
 * Backend kiểm tra tiền thực tế đã vào tài khoản ngân hàng của Sàn chưa.
 * @param {number|string} bookingId
 */
export async function verifyBookingPayment(bookingId) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/verify-payment/`);
  return res.data;
}





/**
 * API Gửi yêu cầu tư vấn / Hẹn xem nhà (Chức năng #10)
 * @param {Object} data { service_id, request_type, phone, email, move_in_date, lease_months, message }
 */
export async function createContactRequest(data) {
  const res = await apiClient.post('/api/contact-requests/', data);
  return res.data;
}

/**
 * API Khách xem lịch sử các yêu cầu liên hệ / tư vấn của mình
 */
export async function getMyContactRequests(params = {}) {
  const res = await apiClient.get('/api/contact-requests/', { params });
  return res.data;
}

/**
 * API Chủ nhà (Provider) xem danh sách khách hỏi thuê / hẹn xem nhà
 */
export async function getProviderContactRequests(params = {}) {
  const res = await apiClient.get('/api/provider/contact-requests/', { params });
  return res.data;
}

/**
 * API Chủ nhà cập nhật trạng thái phản hồi / ghi chú
 */
export async function updateProviderContactRequest(id, data) {
  const res = await apiClient.patch(`/api/provider/contact-requests/${id}/`, data);
  return res.data;
}

/**
 * API Tạo đơn đặt dịch vụ và thanh toán tức thì bằng Thẻ quốc tế Mastercard / Visa (Stripe)
 */
export async function createBookingWithStripe(data) {
  const res = await apiClient.post('/api/bookings/create-with-stripe/', data);
  return res.data;
}

/**
 * API Thanh toán đơn đặt dịch vụ đã tạo sẵn bằng Thẻ quốc tế Mastercard / Visa (Stripe)
 */
export async function payBookingWithStripe(bookingId, cardData) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/pay-with-stripe/`, cardData);
  return res.data;
}

/**
 * API Lấy danh sách thông báo trên Chuông thông báo (Notification Bell)
 */
export async function getMyNotifications(params = {}) {
  const res = await apiClient.get('/api/notifications/', { params });
  return res.data;
}

/**
 * API Kích hoạt kiểm tra nhắc nhở tự động (Tour, Visa, Hợp đồng thuê nhà - Chức năng #14)
 */
export async function checkMyReminders() {
  const res = await apiClient.post('/api/notifications/check-reminders/');
  return res.data;
}

/**
 * API Tải lên tệp CV ứng viên (PDF, DOCX, DOC)
 * @param {File} file 
 */
export async function uploadCandidateCV(file) {
  const formData = new FormData();
  formData.append('cv_file', file);
  const res = await apiClient.post('/api/contact-requests/upload-cv/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
}

/**
 * API Đánh dấu 1 hoặc toàn bộ thông báo là đã đọc
 */
export async function markNotificationsRead(notificationId = null) {
  const payload = notificationId ? { notification_id: notificationId } : {};
  const res = await apiClient.post('/api/notifications/mark-read/', payload);
  return res.data;
}

/**
 * API Nhà cung cấp bấm xác nhận hoàn thành dịch vụ (sau khi tour kết thúc)
 * @param {number|string} bookingId
 */
export async function providerCompleteService(bookingId) {
  const res = await apiClient.post(`/api/provider/bookings/${bookingId}/complete-service/`);
  return res.data;
}

/**
 * API Khách hàng bấm xác nhận hoàn thành chuyến đi (sau khi NCC đã hoàn thành)
 * @param {number|string} bookingId
 */
export async function customerConfirmBookingComplete(bookingId) {
  const res = await apiClient.post(`/api/bookings/${bookingId}/confirm-completed/`);
  return res.data;
}

/**
 * API Khách hàng gửi hồ sơ khiếu nại / báo cáo dịch vụ kèm dẫn chứng
 * @param {number|string} bookingId
 * @param {FormData|Object} payload
 */
export async function createBookingDispute(bookingId, payload) {
  const isFormData = payload instanceof FormData;
  const config = isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : {};
  const res = await apiClient.post(`/api/bookings/${bookingId}/disputes/`, payload, config);
  return res.data;
}

/**
 * API Tra cứu danh sách khiếu nại của 1 đơn đặt chỗ
 * @param {number|string} bookingId
 */
export async function getBookingDisputes(bookingId) {
  const res = await apiClient.get(`/api/bookings/${bookingId}/disputes/`);
  return res.data;
}

/**
 * API Quản trị viên lấy danh sách toàn bộ khiếu nại trên sàn
 * @param {Object} params { status, search }
 */
export async function getAdminDisputes(params = {}) {
  const res = await apiClient.get('/api/admin/disputes/', { params });
  return res.data;
}

/**
 * API Quản trị viên duyệt hoàn tiền hoặc bác bỏ khiếu nại
 * @param {number|string} disputeId
 * @param {Object} data { action: 'approve'|'reject', refund_amount, admin_resolution_note }
 */
export async function resolveAdminDispute(disputeId, data) {
  const res = await apiClient.post(`/api/admin/disputes/${disputeId}/resolve/`, data);
  return res.data;
}

