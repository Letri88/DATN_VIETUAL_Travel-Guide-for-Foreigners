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

// Helper chuẩn hóa URL media (ảnh / video) từ server Django về frontend
export const getMediaUrl = (url, fallback = '') => {
  if (!url) return fallback;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
  if (url.startsWith('/')) return `${baseUrl}${url}`;
  return `${baseUrl}/${url}`;
};
