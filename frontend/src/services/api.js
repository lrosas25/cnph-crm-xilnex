import axios from 'axios';

const baseURL = process.env.REACT_APP_API_URL || 'http://localhost:5685/api';

// Apollo SSO tokens: short-lived access token + refresh token (renewed via /auth/refresh)
export const TOKEN_KEY = 'token';
export const REFRESH_TOKEN_KEY = 'refreshToken';

export const clearTokens = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

// Create axios instance with base configuration
const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor for adding auth token if needed
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Shared so concurrent 401s trigger a single Apollo refresh
let refreshPromise = null;

const refreshAccessToken = () => {
  if (!refreshPromise) {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    refreshPromise = (refreshToken
      ? axios.post(`${baseURL}/auth/refresh`, { refreshToken }).then(({ data }) => {
          localStorage.setItem(TOKEN_KEY, data.token);
          return data.token;
        })
      : Promise.reject(new Error('No refresh token'))
    ).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

// Response interceptor: on 401, renew the Apollo access token once, else sign out
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const isAuthRequest = /\/auth\/(login|refresh)$/.test(original.url || '');

    if (error.response?.status === 401 && !isAuthRequest) {
      if (!original._retried) {
        original._retried = true;
        try {
          const token = await refreshAccessToken();
          original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
          return api(original);
        } catch (refreshError) {
          // fall through to sign-out
        }
      }
      clearTokens();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Customer API functions
export const customerAPI = {
  // Create a new customer
  create: async (customerData) => {
    const response = await api.post('/customers', customerData);
    return response.data;
  },

  // Get all customers
  getAll: async (params = {}) => {
    const response = await api.get('/customers', { params });
    return response.data;
  },

  // Get customer by ID
  getById: async (id) => {
    const response = await api.get(`/customers/${id}`);
    return response.data;
  },

  // Update customer
  update: async (id, customerData) => {
    const response = await api.put(`/customers/${id}`, customerData);
    return response.data;
  },

  // Delete customer
  delete: async (id) => {
    const response = await api.delete(`/customers/${id}`);
    return response.data;
  },
};

// Auth API functions
export const authAPI = {
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
};

// Outlet API functions
export const outletAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/outlets', { params });
    return response.data;
  },
};

// Report API functions
export const reportAPI = {
  hourlySales: async ({ outlet, from, to }) => {
    const response = await api.get('/webhooks/xilnex/report/hourly-sales', {
      params: { outlet, from, to },
    });
    return response.data;
  },
};

export default api;