import client from './client';

/**
 * API CRUD Dịch vụ Provider (Chức năng #17)
 */

// Lấy danh sách dịch vụ của Provider hiện tại
export const getProviderServices = async (params = {}) => {
  const response = await client.get('/api/provider/services/', { params });
  return response.data;
};

// Lấy chi tiết dịch vụ
export const getProviderServiceDetail = async (id) => {
  const response = await client.get(`/api/provider/services/${id}/`);
  return response.data;
};

// Đăng tải dịch vụ mới
export const createProviderService = async (data) => {
  const response = await client.post('/api/provider/services/', data);
  return response.data;
};

// Chỉnh sửa dịch vụ (mọi thay đổi sẽ chuyển về pending_review)
export const updateProviderService = async (id, data) => {
  const response = await client.patch(`/api/provider/services/${id}/`, data);
  return response.data;
};

// Xóa dịch vụ
export const deleteProviderService = async (id) => {
  const response = await client.delete(`/api/provider/services/${id}/`);
  return response.data;
};

// Lấy metadata (Categories, Regions, Service Types) cho form
export const getProviderServiceMeta = async () => {
  const response = await client.get('/api/provider/services/meta/');
  return response.data;
};

// Tải lên tệp ảnh trực tiếp (Hỗ trợ tải 1 hoặc nhiều ảnh cùng lúc)
export const uploadServiceMedia = async (fileOrFiles) => {
  const formData = new FormData();
  if (Array.isArray(fileOrFiles) || fileOrFiles instanceof FileList) {
    Array.from(fileOrFiles).forEach((f) => formData.append('files', f));
  } else {
    formData.append('file', fileOrFiles);
  }
  const response = await client.post('/api/provider/services/upload-media/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Lấy thông tin hồ sơ Provider hiện tại
export const getProviderProfile = async () => {
  const response = await client.get('/api/provider/profile/');
  return response.data;
};
