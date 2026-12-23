import axios from 'axios';
import { API_BASE_URL } from '@/constants/config';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only an expired or revoked session redirects. Calls sent without a token (login with a
    // wrong password, sign-up, password reset) return 401s the screen must show itself.
    const sentToken = Boolean(error.config?.headers?.Authorization);
    const isSignIn = /\/auth\/(login|signup)$/.test(error.config?.url ?? '');
    if (error.response?.status === 401 && sentToken && !isSignIn) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
