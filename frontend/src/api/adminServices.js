import apiClient from './client';

/**
 * Lấy danh sách dịch vụ cần kiểm duyệt (hỗ trợ filter status, service_type, search)
 * Trả về { counts: { all, pending_review, published, rejected }, results: [...] }
 */
export const getModerationServices = async (params = {}) => {
  const response = await apiClient.get('/api/admin/services/', { params });
  return response.data;
};

/**
 * Xem chi tiết toàn diện 1 dịch vụ (gồm tour_detail, listing_detail, media_files, provider_info)
 */
export const getModerationServiceDetail = async (id) => {
  const response = await apiClient.get(`/api/admin/services/${id}/`);
  return response.data;
};

/**
 * Phê duyệt dịch vụ (chuyển status thành published, xóa rejection_reason)
 */
export const approveService = async (id) => {
  const response = await apiClient.post(`/api/admin/services/${id}/approve/`);
  return response.data;
};

/**
 * Từ chối dịch vụ (chuyển status thành rejected, lưu rejection_reason)
 */
export const rejectService = async (id, rejectionReason) => {
  const response = await apiClient.post(`/api/admin/services/${id}/reject/`, {
    rejection_reason: rejectionReason,
  });
  return response.data;
};
