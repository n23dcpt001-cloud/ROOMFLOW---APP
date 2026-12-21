import axios from 'axios';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

const AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
];

let refreshPromise = null;

const redirectToLogin = () => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('user');
  const isAuthPage =
    window.location.pathname === '/login' ||
    window.location.pathname === '/register';
  if (!isAuthPage) {
    window.location.href = '/login';
  }
};

api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const reqUrl = String(originalRequest?.url || '');
    const isAuthEndpoint = AUTH_ENDPOINTS.some((path) =>
      reqUrl.includes(path)
    );

    if (
      typeof window !== 'undefined' &&
      status === 401 &&
      originalRequest &&
      !isAuthEndpoint &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
            .then((res) => {
              const newToken = res?.data?.data?.accessToken;
              const nextUser = res?.data?.data?.user;
              if (!newToken) {
                throw new Error('Không nhận được accessToken mới');
              }
              localStorage.setItem('accessToken', newToken);
              if (nextUser) {
                localStorage.setItem('user', JSON.stringify(nextUser));
              }
              return newToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newToken = await refreshPromise;
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        redirectToLogin();
        return Promise.reject(refreshError);
      }
    }

    if (typeof window !== 'undefined' && status === 401 && !isAuthEndpoint) {
      redirectToLogin();
    }

    return Promise.reject(error);
  }
);

export default api;
