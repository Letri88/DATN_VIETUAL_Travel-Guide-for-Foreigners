import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request Interceptor: Attach Access Token & Language
client.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem('vietual_access_token');
    if (accessToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    // Attach active language
    const currentLang = localStorage.getItem('i18nextLng') || 'en';
    config.headers['Accept-Language'] = currentLang;

    return config;
  },
  (error) => Promise.reject(error)
);

// Mutex & Queue for concurrent token refresh
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const isHtmlPayload = (data) =>
  typeof data === 'string' && /<\s*(!doctype|html|body|head)\b/i.test(data);

// Response Interceptor: Handle 401 & Silent Refresh with Mutex
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Normalize HTML error responses (e.g. Django 404/500 debug page) so UI never renders raw HTML in toasts
    if (error.response && isHtmlPayload(error.response.data)) {
      error.response.data = {
        detail:
          error.response.status === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Máy chủ phản hồi dữ liệu không hợp lệ. Vui lòng thử lại sau.',
      };
    }

    // Skip refresh logic for auth endpoints or if already retried
    if (
      !error.response ||
      error.response.status !== 401 ||
      originalRequest._retry ||
      originalRequest.url?.includes('/api/auth/login/') ||
      originalRequest.url?.includes('/api/auth/token/refresh/')
    ) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem('vietual_refresh_token');
    if (!refreshToken) {
      localStorage.removeItem('vietual_access_token');
      localStorage.removeItem('vietual_refresh_token');
      localStorage.removeItem('vietual_user');
      window.dispatchEvent(new Event('auth_state_changed'));
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return client(originalRequest);
        })
        .catch((err) => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const response = await axios.post(`${API_BASE_URL}/api/auth/token/refresh/`, {
        refresh: refreshToken,
      });

      const newAccessToken = response.data.access;
      localStorage.setItem('vietual_access_token', newAccessToken);

      client.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

      processQueue(null, newAccessToken);
      return client(originalRequest);
    } catch (refreshError) {
      if (refreshError?.response && isHtmlPayload(refreshError.response.data)) {
        refreshError.response.data = {
          detail: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        };
      } else if (refreshError?.response && !refreshError.response.data?.detail) {
        refreshError.response.data = {
          ...(typeof refreshError.response.data === 'object' ? refreshError.response.data : {}),
          detail:
            refreshError.response.data?.message ||
            'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        };
      }
      processQueue(refreshError, null);
      localStorage.removeItem('vietual_access_token');
      localStorage.removeItem('vietual_refresh_token');
      localStorage.removeItem('vietual_user');
      window.dispatchEvent(new Event('auth_state_changed'));
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default client;
