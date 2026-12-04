import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

let accessToken = localStorage.getItem('sc_access_token');
let refreshPromise = null;

export const setAccessToken = (token) => {
  accessToken = token;
  if (token) localStorage.setItem('sc_access_token', token);
  else localStorage.removeItem('sc_access_token');
};
export const getAccessToken = () => accessToken;

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;
    const url = original.url || '';
    if (status === 401 && !original._retry && !url.includes('/auth/login') && !url.includes('/auth/register') && !url.includes('/auth/refresh')) {
      original._retry = true;
      try {
        refreshPromise = refreshPromise || api.post('/auth/refresh');
        const r = await refreshPromise;
        refreshPromise = null;
        const newToken = r.data.accessToken || r.data.token;
        if (newToken) {
          setAccessToken(newToken);
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        }
      } catch (e) {
        refreshPromise = null;
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
