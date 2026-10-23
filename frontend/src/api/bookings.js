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
 * API Hủy đơn đặt tour (hoàn lại chỗ cho chuyến khởi hành)
 * @param {number|string} bookingId
 */
export async function cancelBooking(bookingId) {
  const res = await apiClient.patch(`/api/bookings/${bookingId}/cancel/`);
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
 * API Quản trị viên Sàn xác nhận đã nhận tiền chuyển khoản (Admin Confirm)
 * Chuyển trạng thái sang confirmed và payout sang eligible
 * @param {number|string} bookingId
 */
export async function confirmBookingPayment(bookingId) {
  const res = await apiClient.post(`/api/admin/bookings/${bookingId}/confirm-payment/`);
  return res.data;
}

