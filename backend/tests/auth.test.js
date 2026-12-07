const request = require('supertest');

jest.mock('../src/services/apolloService', () => {
  const actual = jest.requireActual('../src/services/apolloService');
  return {
    ...actual,
    isEnabled: jest.fn(),
    login: jest.fn(),
    refresh: jest.fn(),
    verifyToken: jest.fn()
  };
});

const apollo = require('../src/services/apolloService');
const { clearVerifyCache } = require('../src/middleware/auth');
const app = require('../src/server');
const User = require('../src/models/User');

const CLIENT_ID = '6ce942f7-0000-0000-0000-000000000000';

const apolloLoginResponse = {
  token: 'apollo-access-token',
  refresh_token: 'apollo-refresh-token',
  expires_in: 900,
  user: {
    id: 'K3N2pxQ8mY',
    username: 'jdoe',
    email: 'JDoe@ftsfood.com.ph',
    firstname: 'John',
    lastname: 'Doe',
    department: 'Finance',
    user_type: 'end-user',
    status: 'active'
  },
  roles: [{ name: 'viewer' }, { name: 'manager' }]
};

const validVerify = (overrides = {}) => ({
  valid: true,
  sub: 'K3N2pxQ8mY',
  email: 'jdoe@ftsfood.com.ph',
  client_id: CLIENT_ID,
  roles: ['manager'],
  exp: Math.floor(Date.now() / 1000) + 3600,
  ...overrides
});

const createApolloUser = (overrides = {}) =>
  User.create({
    name: 'John Doe',
    email: 'jdoe@ftsfood.com.ph',
    authProvider: 'apollo',
    apolloId: 'K3N2pxQ8mY',
    role: 'manager',
    ...overrides
  });

describe('Auth Endpoints', () => {
  beforeAll(() => {
    process.env.APOLLO_CLIENT_ID = CLIENT_ID;
  });

  beforeEach(async () => {
    await User.deleteMany({});
    clearVerifyCache();
    apollo.isEnabled.mockReturnValue(true);
    apollo.login.mockReset();
    apollo.refresh.mockReset();
    apollo.verifyToken.mockReset();
  });

  describe('POST /api/auth/login', () => {
    it('returns Apollo tokens and mirrors the Apollo account locally', async () => {
      apollo.login.mockResolvedValue(apolloLoginResponse);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'jdoe', password: 'secret' })
        .expect(200);

      expect(apollo.login).toHaveBeenCalledWith('jdoe', 'secret');
      expect(res.body.token).toBe('apollo-access-token');
      expect(res.body.refreshToken).toBe('apollo-refresh-token');
      expect(res.body.data).toMatchObject({
        email: 'jdoe@ftsfood.com.ph',
        name: 'John Doe',
        role: 'manager'
      });
      expect(res.headers['set-cookie']).toBeUndefined();

      const saved = await User.findOne({ apolloId: 'K3N2pxQ8mY' });
      expect(saved.authProvider).toBe('apollo');
    });

    it('links an existing local user by email and removes its local password', async () => {
      const existing = await User.create({
        name: 'Old Name',
        email: 'jdoe@ftsfood.com.ph',
        password: 'password123'
      });
      apollo.login.mockResolvedValue(apolloLoginResponse);

      await request(app)
        .post('/api/auth/login')
        .send({ username: 'jdoe', password: 'secret' })
        .expect(200);

      expect(await User.countDocuments()).toBe(1);
      const linked = await User.findById(existing._id).select('+password');
      expect(linked.apolloId).toBe('K3N2pxQ8mY');
      expect(linked.password).toBeUndefined();
    });

    it('returns Apollo denial reasons and never uses local credentials', async () => {
      await User.create({ name: 'Local', email: 'local@ftsfood.com.ph', password: 'password123' });
      apollo.login.mockRejectedValue(
        new apollo.ApolloError('Username and Password Does Not Exist', 401)
      );

      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'local@ftsfood.com.ph', password: 'password123' })
        .expect(401);

      expect(res.body.message).toBe('Username and Password Does Not Exist');
      expect(res.body.token).toBeUndefined();
    });

    it('returns 503 when Apollo is unreachable', async () => {
      apollo.login.mockRejectedValue(new apollo.ApolloError('Apollo SSO is unreachable', undefined));

      await request(app)
        .post('/api/auth/login')
        .send({ username: 'jdoe', password: 'secret' })
        .expect(503);
    });

    it('rejects login when Apollo is not configured', async () => {
      apollo.isEnabled.mockReturnValue(false);

      await request(app)
        .post('/api/auth/login')
        .send({ username: 'jdoe', password: 'secret' })
        .expect(503);

      expect(apollo.login).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('exchanges the Apollo refresh token for a new access token', async () => {
      apollo.refresh.mockResolvedValue({ token: 'new-access-token', expires_in: 900 });

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'apollo-refresh-token' })
        .expect(200);

      expect(apollo.refresh).toHaveBeenCalledWith('apollo-refresh-token');
      expect(res.body.token).toBe('new-access-token');
    });

    it('returns 401 when Apollo rejects the refresh token', async () => {
      apollo.refresh.mockRejectedValue(
        new apollo.ApolloError('User no longer assigned to this application.', 403)
      );

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'apollo-refresh-token' })
        .expect(401);
    });
  });

  describe('Protected routes (GET /api/auth/me)', () => {
    it('accepts a valid Apollo access token and caches the verification', async () => {
      await createApolloUser();
      apollo.verifyToken.mockResolvedValue(validVerify());

      for (let i = 0; i < 2; i++) {
        const res = await request(app)
          .get('/api/auth/me')
          .set('Authorization', 'Bearer apollo-access-token')
          .expect(200);
        expect(res.body.data.email).toBe('jdoe@ftsfood.com.ph');
      }

      expect(apollo.verifyToken).toHaveBeenCalledTimes(1);
      expect(apollo.verifyToken).toHaveBeenCalledWith('apollo-access-token');
    });

    it('syncs the CRM role with the current Apollo roles', async () => {
      await createApolloUser({ role: 'user' });
      apollo.verifyToken.mockResolvedValue(validVerify({ roles: ['admin'] }));

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer apollo-access-token')
        .expect(200);

      expect(res.body.data.role).toBe('admin');
    });

    it('rejects tokens Apollo reports as invalid', async () => {
      await createApolloUser();
      apollo.verifyToken.mockResolvedValue({ valid: false });

      await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer expired-token')
        .expect(401);
    });

    it('rejects tokens issued for another Apollo application', async () => {
      await createApolloUser();
      apollo.verifyToken.mockResolvedValue(validVerify({ client_id: 'other-app' }));

      await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer apollo-access-token')
        .expect(401);
    });

    it('returns 503 when Apollo is unreachable', async () => {
      apollo.verifyToken.mockRejectedValue(new apollo.ApolloError('Apollo SSO is unreachable', undefined));

      await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer apollo-access-token')
        .expect(503);
    });

    it('rejects requests without a token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(res.body.message).toBe('Not authorized, no token');
      expect(apollo.verifyToken).not.toHaveBeenCalled();
    });
  });
});
