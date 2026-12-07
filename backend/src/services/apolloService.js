const axios = require('axios');

const DEFAULT_BASE_URL = 'https://apollo.ftsfood.com.ph/api';

class ApolloError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApolloError';
    // undefined status means Apollo could not be reached
    this.status = status;
  }
}

const isEnabled = () =>
  process.env.APOLLO_ENABLED !== 'false' && Boolean(process.env.APOLLO_CLIENT_ID);

const client = () =>
  axios.create({
    baseURL: (process.env.APOLLO_API_URL || DEFAULT_BASE_URL).replace(/\/+$/, ''),
    timeout: parseInt(process.env.APOLLO_TIMEOUT_MS, 10) || 10000,
    headers: { 'Content-Type': 'application/json' }
  });

const toApolloError = (error) => {
  if (error.response) {
    return new ApolloError(
      error.response.data?.message || 'Apollo authentication failed',
      error.response.status
    );
  }
  return new ApolloError('Apollo SSO is unreachable', undefined);
};

// POST /auth/login -> { token, refresh_token, expires_in, user, application, roles }
const login = async (username, password) => {
  try {
    const { data } = await client().post('/auth/login', {
      username,
      password,
      client_id: process.env.APOLLO_CLIENT_ID
    });
    return data;
  } catch (error) {
    throw toApolloError(error);
  }
};

// POST /auth/refresh -> { token, expires_in }; also re-validates the user is still active and assigned
const refresh = async (refreshToken) => {
  try {
    const { data } = await client().post('/auth/refresh', { refresh_token: refreshToken });
    return data;
  } catch (error) {
    throw toApolloError(error);
  }
};

// POST /token/verify -> { valid, sub, username, email, client_id, roles: [names], exp }.
// The caller must be a Bearer token of this application, so the user's own token is used for both.
const verifyToken = async (token) => {
  try {
    const { data } = await client().post(
      '/token/verify',
      { token },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return data;
  } catch (error) {
    throw toApolloError(error);
  }
};

// Maps Apollo application roles (objects or names) to CRM roles by name; highest privilege wins.
const mapRole = (roles = []) => {
  const names = roles.map((r) => String((typeof r === 'string' ? r : r?.name) || '').toLowerCase());
  if (names.includes('admin')) return 'admin';
  if (names.includes('manager')) return 'manager';
  return 'user';
};

module.exports = {
  ApolloError,
  isEnabled,
  login,
  refresh,
  verifyToken,
  mapRole
};
