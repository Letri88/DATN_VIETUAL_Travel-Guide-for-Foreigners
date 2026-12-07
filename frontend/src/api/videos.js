import apiClient from './client';

export const videosAPI = {
  async getPublicVideos(params = {}) {
    const response = await apiClient.get('/api/v1/videos/', { params });
    return response.data;
  },

  async trackVideoView(id) {
    const response = await apiClient.post(`/api/v1/videos/${id}/view/`);
    return response.data;
  },

  async toggleVideoLike(id) {
    const response = await apiClient.post(`/api/v1/videos/${id}/like/`);
    return response.data;
  },

  // Provider
  async getProviderVideos(params = {}) {
    const response = await apiClient.get('/api/v1/videos/provider/', { params });
    return response.data;
  },

  async createProviderVideo(formData) {
    const response = await apiClient.post('/api/v1/videos/provider/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },

  async updateProviderVideo(id, formData) {
    const response = await apiClient.patch(`/api/v1/videos/provider/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },

  async deleteProviderVideo(id) {
    const response = await apiClient.delete(`/api/v1/videos/provider/${id}/`);
    return response.data;
  },

  // Admin
  async getAdminVideos(params = {}) {
    const response = await apiClient.get('/api/v1/videos/admin/', { params });
    return response.data;
  },

  async createAdminVideo(formData) {
    const response = await apiClient.post('/api/v1/videos/admin/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },

  async updateAdminVideo(id, formData) {
    const response = await apiClient.patch(`/api/v1/videos/admin/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },

  async deleteAdminVideo(id) {
    const response = await apiClient.delete(`/api/v1/videos/admin/${id}/`);
    return response.data;
  },

  async moderateAdminVideo(id, payload) {
    const response = await apiClient.post(`/api/v1/videos/admin/${id}/moderate/`, payload);
    return response.data;
  },
};
