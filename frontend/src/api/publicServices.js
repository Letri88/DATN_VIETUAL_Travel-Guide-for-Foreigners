import client from './client';

/**
 * API Công khai: Dịch vụ đã được duyệt (status = published)
 * Dành cho du khách (Foreigner) và khách vãng lai
 */

// Lấy danh sách dịch vụ công khai (có phân trang & bộ lọc)
export const getPublicServices = async (params = {}) => {
  const response = await client.get('/api/public/services/', { params });
  return response.data;
};

// Lấy chi tiết dịch vụ công khai
export const getPublicServiceDetail = async (id) => {
  const response = await client.get(`/api/public/services/${id}/`);
  return response.data;
};

// Lấy metadata (danh mục, khu vực, loại hình) cho bộ lọc
export const getPublicServicesMeta = async () => {
  const response = await client.get('/api/public/services/meta/');
  return response.data;
};
