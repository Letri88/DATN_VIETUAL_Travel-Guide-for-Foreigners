import apiClient from './client';

/**
 * Lấy dữ liệu Dashboard Thống kê Kinh doanh, Doanh thu, Phễu Chuyển đổi & Đối soát cho Provider đang đăng nhập.
 */
export const getProviderAnalyticsDashboard = async (params = {}) => {
  const response = await apiClient.get('/api/provider/analytics/dashboard/', { params });
  return response.data;
};

/**
 * Lấy lịch sử các yêu cầu rút tiền từ Ví điện tử của Provider về tài khoản ngân hàng.
 */
export const getProviderWithdrawals = async () => {
  const response = await apiClient.get('/api/wallet/withdrawals/');
  return response.data;
};

/**
 * Tạo lệnh rút tiền từ Ví điện tử của Provider về tài khoản ngân hàng Napas.
 * Payload: { amount, bank_code, bank_account_no, bank_account_holder }
 */
export const createProviderWithdrawal = async (payload) => {
  const response = await apiClient.post('/api/provider/wallet/withdraw/', payload);
  return response.data;
};
