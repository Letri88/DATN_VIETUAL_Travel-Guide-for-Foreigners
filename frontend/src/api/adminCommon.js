import apiClient from './client';

// ==================== CATEGORIES API ====================
export const getCategories = async (params = {}) => {
  const response = await apiClient.get('/api/common/categories/', { params });
  return response.data;
};

export const getCategoryStats = async () => {
  const response = await apiClient.get('/api/common/categories/stats/');
  return response.data;
};

export const getCategoryDetail = async (id) => {
  const response = await apiClient.get(`/api/common/categories/${id}/`);
  return response.data;
};

export const getCategoryServices = async (id) => {
  const response = await apiClient.get(`/api/common/categories/${id}/services/`);
  return response.data;
};

export const createCategory = async (data) => {
  const response = await apiClient.post('/api/common/categories/', data);
  return response.data;
};

export const updateCategory = async (id, data) => {
  const response = await apiClient.put(`/api/common/categories/${id}/`, data);
  return response.data;
};

export const patchCategory = async (id, data) => {
  const response = await apiClient.patch(`/api/common/categories/${id}/`, data);
  return response.data;
};

export const deleteCategory = async (id) => {
  const response = await apiClient.delete(`/api/common/categories/${id}/`);
  return response.data;
};

export const deactivateCategory = async (id, action = 'deactivate') => {
  const response = await apiClient.post(`/api/common/categories/${id}/deactivate/`, { action });
  return response.data;
};

export const forceDeleteCategory = async (id) => {
  const response = await apiClient.delete(`/api/common/categories/${id}/force_delete/`);
  return response.data;
};

// ==================== REGIONS API ====================
export const getRegions = async (params = {}) => {
  const response = await apiClient.get('/api/common/regions/', { params });
  return response.data;
};

export const getRegionStats = async () => {
  const response = await apiClient.get('/api/common/regions/stats/');
  return response.data;
};

export const getRegionDetail = async (id) => {
  const response = await apiClient.get(`/api/common/regions/${id}/`);
  return response.data;
};

export const getRegionServices = async (id) => {
  const response = await apiClient.get(`/api/common/regions/${id}/services/`);
  return response.data;
};

export const createRegion = async (data) => {
  const response = await apiClient.post('/api/common/regions/', data);
  return response.data;
};

export const updateRegion = async (id, data) => {
  const response = await apiClient.put(`/api/common/regions/${id}/`, data);
  return response.data;
};

export const patchRegion = async (id, data) => {
  const response = await apiClient.patch(`/api/common/regions/${id}/`, data);
  return response.data;
};

export const deleteRegion = async (id) => {
  const response = await apiClient.delete(`/api/common/regions/${id}/`);
  return response.data;
};

export const deactivateRegion = async (id, action = 'deactivate') => {
  const response = await apiClient.post(`/api/common/regions/${id}/deactivate/`, { action });
  return response.data;
};

export const forceDeleteRegion = async (id) => {
  const response = await apiClient.delete(`/api/common/regions/${id}/force_delete/`);
  return response.data;
};
