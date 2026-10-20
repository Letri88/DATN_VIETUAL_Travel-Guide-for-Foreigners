import apiClient from './client';

export const getAdminFaqs = async (params = {}) => {
  const response = await apiClient.get('/api/admin/faqs/', { params });
  return response.data;
};

export const getAdminFaqDetail = async (id) => {
  const response = await apiClient.get(`/api/admin/faqs/${id}/`);
  return response.data;
};

export const createAdminFaq = async (data) => {
  const response = await apiClient.post('/api/admin/faqs/', data);
  return response.data;
};

export const updateAdminFaq = async (id, data) => {
  const response = await apiClient.put(`/api/admin/faqs/${id}/`, data);
  return response.data;
};

export const patchAdminFaq = async (id, data) => {
  const response = await apiClient.patch(`/api/admin/faqs/${id}/`, data);
  return response.data;
};

export const deleteAdminFaq = async (id) => {
  const response = await apiClient.delete(`/api/admin/faqs/${id}/`);
  return response.data;
};

export const syncChromaFaqs = async () => {
  const response = await apiClient.post('/api/admin/faqs/sync-chroma/');
  return response.data;
};

export const syncSingleFaq = async (id) => {
  const response = await apiClient.post(`/api/admin/faqs/${id}/sync/`);
  return response.data;
};
