import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const API_BASE_URL = configuredApiUrl || (import.meta.env.DEV ? '/api' : '');

if (!API_BASE_URL && import.meta.env.PROD) {
  console.error('[RESQNET AI] VITE_API_URL environment variable is not configured.');
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('resqnet_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'Request failed';
    const err = new Error(message);
    err.status = error.response?.status;
    err.isNetworkError = !error.response;

    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('resqnet_token');
      window.dispatchEvent(new CustomEvent('resqnet:unauthorized'));
    } else if (!error.response) {
      window.dispatchEvent(new CustomEvent('resqnet:network-error'));
    }

    return Promise.reject(err);
  }
);

export default api;
