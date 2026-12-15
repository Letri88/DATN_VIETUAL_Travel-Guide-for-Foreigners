import apiClient from './client';

export const authAPI = {
  // Đăng nhập bằng Email hoặc Username
  async login(param1, param2) {
    const payload = typeof param1 === 'object' ? param1 : { identifier: param1, password: param2 };
    const response = await apiClient.post('/api/auth/login/', payload);
    const data = response.data;
    
    const accessToken = data.access_token || data.tokens?.access || data.data?.tokens?.access;
    const refreshToken = data.refresh_token || data.tokens?.refresh || data.data?.tokens?.refresh;
    const user = data.user || data.data?.user;

    if (accessToken) {
      localStorage.setItem('vietual_access_token', accessToken);
    }
    if (refreshToken) {
      localStorage.setItem('vietual_refresh_token', refreshToken);
    }
    if (user) {
      localStorage.setItem('vietual_user', JSON.stringify(user));
    }

    return {
      data,
      user,
      tokens: { access: accessToken, refresh: refreshToken }
    };
  },

  // Đăng ký Foreigner (gửi email kích hoạt)
  
  async registerProvider(data) {
    const response = await apiClient.post('/api/auth/register/provider/', data);
    return response.data;
  },
  async register(userData) {
    const response = await apiClient.post('/api/auth/register/', userData);
    return response.data;
  },

  // Xác thực email qua token
  async verifyEmail(payload) {
    const body = typeof payload === 'object' ? payload : { token: payload };
    const response = await apiClient.post('/api/auth/verify-email/', body);
    const data = response.data;

    const accessToken = data.access_token || data.tokens?.access || data.data?.tokens?.access;
    const refreshToken = data.refresh_token || data.tokens?.refresh || data.data?.tokens?.refresh;
    const user = data.user || data.data?.user;

    if (accessToken) {
      localStorage.setItem('vietual_access_token', accessToken);
    }
    if (refreshToken) {
      localStorage.setItem('vietual_refresh_token', refreshToken);
    }
    if (user) {
      localStorage.setItem('vietual_user', JSON.stringify(user));
    }

    return {
      data,
      user,
      tokens: { access: accessToken, refresh: refreshToken }
    };
  },

  // Gửi lại email kích hoạt
  async resendVerification(payload) {
    const body = typeof payload === 'object' ? payload : { email: payload };
    const response = await apiClient.post('/api/auth/resend-verification/', body);
    return response.data;
  },

  // Quên mật khẩu (gửi link + mã OTP 6 chữ số qua email)
  async forgotPassword(email) {
    const response = await apiClient.post('/api/auth/forgot-password/', { email });
    return response.data;
  },

  // Đặt lại mật khẩu mới bằng token (từ link) hoặc email + otp_code
  async resetPassword(payload) {
    const response = await apiClient.post('/api/auth/reset-password/', payload);
    return response.data;
  },

  // Đăng nhập Google
  async loginGoogle(payload) {
    const response = await apiClient.post('/api/auth/social/google/', payload);
    const data = response.data;
    const accessToken = data.access_token || data.tokens?.access || data.data?.tokens?.access;
    const refreshToken = data.refresh_token || data.tokens?.refresh || data.data?.tokens?.refresh;
    const user = data.user || data.data?.user;

    if (accessToken) {
      localStorage.setItem('vietual_access_token', accessToken);
    }
    if (refreshToken) {
      localStorage.setItem('vietual_refresh_token', refreshToken);
    }
    if (user) {
      localStorage.setItem('vietual_user', JSON.stringify(user));
    }

    return { data, user, tokens: { access: accessToken, refresh: refreshToken } };
  },

  // Đăng nhập Facebook
  async loginFacebook(payload) {
    const response = await apiClient.post('/api/auth/social/facebook/', payload);
    const data = response.data;
    const accessToken = data.access_token || data.tokens?.access || data.data?.tokens?.access;
    const refreshToken = data.refresh_token || data.tokens?.refresh || data.data?.tokens?.refresh;
    const user = data.user || data.data?.user;

    if (accessToken) {
      localStorage.setItem('vietual_access_token', accessToken);
    }
    if (refreshToken) {
      localStorage.setItem('vietual_refresh_token', refreshToken);
    }
    if (user) {
      localStorage.setItem('vietual_user', JSON.stringify(user));
    }

    return { data, user, tokens: { access: accessToken, refresh: refreshToken } };
  },

  async getProfile() {
    const response = await apiClient.get('/api/auth/profile/');
    const data = response.data;
    return data.data || data;
  },

  // Cập nhật thông tin hồ sơ Foreigner (PATCH /api/auth/profile/)
  async updateProfile(profileData) {
    const response = await apiClient.patch('/api/auth/profile/', profileData);
    return response.data;
  },

  logout() {
    localStorage.removeItem('vietual_access_token');
    localStorage.removeItem('vietual_refresh_token');
    localStorage.removeItem('vietual_user');
  },

  isAuthenticated() {
    return !!localStorage.getItem('vietual_access_token');
  },
};

export const getProviderProfile = async () => {
  const response = await apiClient.get('/api/provider/profile/');
  return response.data;
};
