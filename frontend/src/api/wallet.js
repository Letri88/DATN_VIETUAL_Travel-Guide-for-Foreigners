import client from './client';

/**
 * Tra cứu số dư ví điện tử của tài khoản hiện tại, tỷ giá live USD-VND
 */
export const getMyWalletBalance = async () => {
  const response = await client.get('/api/wallet/my-balance/');
  return response.data;
};

/**
 * Lấy lịch sử biến động số dư ví
 */
export const getWalletTransactions = async () => {
  const response = await client.get('/api/wallet/transactions/');
  return response.data;
};

/**
 * Tạo yêu cầu nạp tiền vào ví (Stripe Thẻ quốc tế hoặc VietQR)
 * @param {Object} data - { amount, channel, card_number, card_exp, card_cvc }
 */
export const depositToWallet = async (data) => {
  const response = await client.post('/api/wallet/deposit/', data);
  return response.data;
};

/**
 * Danh sách yêu cầu nạp tiền (Khách xem của mình, Admin xem tất cả)
 */
export const getDepositRequests = async (params = {}) => {
  const response = await client.get('/api/wallet/deposits/', { params });
  return response.data;
};

/**
 * Admin duyệt nạp tiền VietQR
 */
export const adminApproveDeposit = async (id, data = {}) => {
  const response = await client.post(`/api/admin/wallet/deposits/${id}/approve/`, data);
  return response.data;
};

/**
 * Admin từ chối nạp tiền VietQR
 */
export const adminRejectDeposit = async (id, data = {}) => {
  const response = await client.post(`/api/admin/wallet/deposits/${id}/reject/`, data);
  return response.data;
};

/**
 * Đặt tour 1-click và thanh toán trực tiếp bằng số dư Ví
 * @param {Object} data - { tour_departure_id, quantity }
 */
export const bookTourWithWallet = async (data) => {
  const response = await client.post('/api/bookings/create-with-wallet/', data);
  return response.data;
};

/**
 * Thanh toán đơn tour đã tạo bằng số dư Ví
 * @param {number|string} bookingId
 */
export const payBookingWithWallet = async (bookingId) => {
  const response = await client.post(`/api/bookings/${bookingId}/pay-with-wallet/`);
  return response.data;
};

/**
 * Admin giải ngân tiền tour vào Ví của Provider
 */
export const adminPayoutToWallet = async (bookingId) => {
  const response = await client.post(`/api/admin/bookings/${bookingId}/payout-to-wallet/`);
  return response.data;
};

/**
 * Provider tạo yêu cầu rút tiền từ Ví về Ngân hàng
 * @param {Object} data - { amount, bank_code, bank_account_no, bank_account_holder }
 */
export const createWithdrawal = async (data) => {
  const response = await client.post('/api/provider/wallet/withdraw/', data);
  return response.data;
};

/**
 * Danh sách yêu cầu rút tiền
 */
export const getWithdrawalRequests = async (params = {}) => {
  const response = await client.get('/api/wallet/withdrawals/', { params });
  return response.data;
};

/**
 * Admin xác nhận đã chuyển khoản thành công cho Provider
 */
export const adminCompleteWithdrawal = async (id, data = {}) => {
  const response = await client.post(`/api/admin/wallet/withdrawals/${id}/complete/`, data);
  return response.data;
};

/**
 * Admin từ chối yêu cầu rút tiền (hoàn tiền lại vào ví Provider)
 */
export const adminRejectWithdrawal = async (id, data = {}) => {
  const response = await client.post(`/api/admin/wallet/withdrawals/${id}/reject/`, data);
  return response.data;
};
