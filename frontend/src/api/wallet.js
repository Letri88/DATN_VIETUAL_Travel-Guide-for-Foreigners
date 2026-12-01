import client from './client';

/**
 * Tra cứu số dư ví doanh thu của tài khoản Đối tác (Provider), tỷ giá live USD-VND
 */
export const getMyWalletBalance = async () => {
  const response = await client.get('/api/wallet/my-balance/');
  return response.data;
};

/**
 * Lấy lịch sử biến động số dư ví doanh thu Đối tác
 */
export const getWalletTransactions = async () => {
  const response = await client.get('/api/wallet/transactions/');
  return response.data;
};

/**
 * Admin giải ngân tiền dịch vụ từ quỹ Escrow vào Ví của Provider
 */
export const adminPayoutToWallet = async (bookingId) => {
  const response = await client.post(`/api/admin/bookings/${bookingId}/payout-to-wallet/`);
  return response.data;
};

/**
 * Provider tạo yêu cầu rút tiền doanh thu từ Ví về Ngân hàng
 * @param {Object} data - { amount, bank_code, bank_account_no, bank_account_holder }
 */
export const createWithdrawal = async (data) => {
  const response = await client.post('/api/provider/wallet/withdraw/', data);
  return response.data;
};

/**
 * Danh sách yêu cầu rút tiền của Provider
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
