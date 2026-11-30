import apiClient from './client';

/**
 * Chức năng #29: Thống kê số Booking + ContactRequest theo từng Foreigner, lọc theo khoảng thời gian.
 */
export const getCustomerUsageAnalytics = async (params = {}) => {
  const response = await apiClient.get('/api/admin/analytics/customer-usage/', { params });
  return response.data;
};

/**
 * Chức năng #30: Thống kê doanh thu & số đơn group theo Provider và theo tháng/năm (chỉ tính paid/completed).
 */
export const getProviderRevenueAnalytics = async (params = {}) => {
  const response = await apiClient.get('/api/admin/analytics/provider-revenue/', { params });
  return response.data;
};

/**
 * Chức năng #31: Đếm tổng Foreigner đã đăng ký toàn hệ thống và số lượng hoạt động trong khoảng thời gian chọn.
 */
export const getCustomerOverviewAnalytics = async (params = {}) => {
  const response = await apiClient.get('/api/admin/analytics/customer-overview/', { params });
  return response.data;
};

/**
 * Chức năng #32: Tổng doanh thu (GMV) & hoa hồng hệ thống nhân tỷ lệ CommissionConfig, group theo thời gian vẽ biểu đồ.
 */
export const getPlatformRevenueAnalytics = async (params = {}) => {
  const response = await apiClient.get('/api/admin/analytics/platform-revenue/', { params });
  return response.data;
};

/**
 * Xem lịch sử cấu hình tỷ lệ hoa hồng Sàn (CommissionConfig).
 */
export const getCommissionConfigs = async () => {
  const response = await apiClient.get('/api/admin/analytics/commission-configs/');
  return response.data;
};

/**
 * Thêm mới hoặc cập nhật tỷ lệ hoa hồng Sàn theo ngày hiệu lực.
 */
export const saveCommissionConfig = async (payload) => {
  const response = await apiClient.post('/api/admin/analytics/commission-configs/', payload);
  return response.data;
};
