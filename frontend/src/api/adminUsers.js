import apiClient from './client';

/**
 * Lấy danh sách người dùng toàn hệ thống (hỗ trợ search, role, is_active, auth_provider, ordering, page, page_size)
 */
export const getAdminUsers = async (params = {}) => {
  const response = await apiClient.get('/api/admin/users/', { params });
  return response.data;
};

/**
 * Xem chi tiết hồ sơ 1 tài khoản người dùng
 */
export const getAdminUserDetail = async (userId) => {
  const response = await apiClient.get(`/api/admin/users/${userId}/`);
  return response.data;
};

/**
 * Cập nhật thông tin phân quyền / hồ sơ cơ bản của người dùng
 */
export const updateAdminUser = async (userId, payload) => {
  const response = await apiClient.patch(`/api/admin/users/${userId}/`, payload);
  return response.data;
};

/**
 * Đảo trạng thái khóa / mở khóa tài khoản (is_active)
 */
export const toggleAdminUserActive = async (userId) => {
  const response = await apiClient.post(`/api/admin/users/${userId}/toggle-active/`);
  return response.data;
};
