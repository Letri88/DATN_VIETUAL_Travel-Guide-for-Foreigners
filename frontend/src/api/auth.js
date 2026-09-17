import apiClient from './client';

export const authAPI = {
  async login(username, password) {
    const response = await apiClient.post('/auth/token/', { username, password });
    if (response.data.access) {
      localStorage.setItem('access_token', response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
    }
    return response.data;
  },

  async register(userData) {
    const response = await apiClient.post('/v1/users/register/', userData);
    return response.data;
  },

  async getProfile() {
    const response = await apiClient.get('/v1/users/profile/');
    return response.data;
  },

  logout() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  },

  isAuthenticated() {
    return !!localStorage.getItem('access_token');
  },
};
