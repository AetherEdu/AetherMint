const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');
const {
  MIN_JWT_SECRET_LENGTH,
  validateJwtSecret,
  getJwtSecret,
  assertJwtSecretConfigured,
} = require('../../src/config/jwt');
const { authenticateToken } = require('../../src/middleware/auth');
const { authMiddleware } = require('../../src/middleware/auth.ts');
const { AuthError } = require('../../src/utils/errors');

const STRONG_SECRET =
  'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';

describe('JWT secret configuration and fail-closed authentication (Issue #450)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  describe('centralized secret validation (src/config/jwt.js)', () => {
    it('fails fast when JWT_SECRET is unset or blank', () => {
      delete process.env.JWT_SECRET;
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET environment variable is required/i);
      expect(() => assertJwtSecretConfigured()).toThrow(/JWT_SECRET environment variable is required/i);

      process.env.JWT_SECRET = '   ';
      expect(() => validateJwtSecret()).toThrow(/JWT_SECRET environment variable is required/i);
    });

    it('rejects hardcoded/known placeholder secrets', () => {
      for (const weak of [
        'your-secret-key',
        'YOUR-SECRET-KEY',
        'your-super-secret-jwt-key-change-this-in-production',
        'secret',
        'changeme',
      ]) {
        expect(() => validateJwtSecret(weak)).toThrow(/known insecure placeholder/i);
      }
    });

    it(`rejects secrets shorter than ${MIN_JWT_SECRET_LENGTH} characters`, () => {
      const shortSecret = 'a'.repeat(MIN_JWT_SECRET_LENGTH - 1);
      expect(() => validateJwtSecret(shortSecret)).toThrow(/at least 32 characters/i);
    });

    it('accepts a strong secret of at least 32 characters', () => {
      process.env.JWT_SECRET = STRONG_SECRET;
      expect(getJwtSecret()).toBe(STRONG_SECRET);
      expect(assertJwtSecretConfigured()).toBe(STRONG_SECRET);
    });
  });

  describe('authenticateToken middleware (src/middleware/auth.js)', () => {
    const invokeAuth = (token) =>
      new Promise((resolve) => {
        const req = {
          headers: token ? { authorization: `Bearer ${token}` } : {},
        };
        const res = {};
        const next = (err) => resolve({ err, req });
        authenticateToken(req, res, next);
      });

    it('rejects requests signed with the legacy fallback secret when JWT_SECRET is unset', async () => {
      delete process.env.JWT_SECRET;
      const forgedToken = jwt.sign(
        { id: 'attacker-1', role: 'admin' },
        'your-secret-key'
      );

      const { err, req } = await invokeAuth(forgedToken);
      expect(err).toBeInstanceOf(AuthError);
      expect(req.user).toBeUndefined();
    });

    it('rejects requests when JWT_SECRET is set to a weak/short value', async () => {
      const weakSecret = 'short-weak-secret';
      process.env.JWT_SECRET = weakSecret;
      const token = jwt.sign({ id: 'user-1', role: 'admin' }, weakSecret);

      const { err, req } = await invokeAuth(token);
      expect(err).toBeInstanceOf(AuthError);
      expect(req.user).toBeUndefined();
    });

    it('rejects requests when JWT_SECRET is set to the known placeholder string', async () => {
      process.env.JWT_SECRET = 'your-secret-key';
      const token = jwt.sign({ id: 'user-1', role: 'admin' }, 'your-secret-key');

      const { err, req } = await invokeAuth(token);
      expect(err).toBeInstanceOf(AuthError);
      expect(req.user).toBeUndefined();
    });

    it('accepts valid tokens when JWT_SECRET is strong', async () => {
      process.env.JWT_SECRET = STRONG_SECRET;
      const token = jwt.sign(
        { id: 'user-42', role: 'student', username: 'alice' },
        STRONG_SECRET
      );

      const { err, req } = await invokeAuth(token);
      expect(err).toBeUndefined();
      expect(req.user).toMatchObject({
        id: 'user-42',
        role: 'student',
        username: 'alice',
      });
    });
  });

  describe('authMiddleware (src/middleware/auth.ts)', () => {
    const invokeTsAuth = async (token) => {
      let capturedErr;
      const req = {
        header: (name) =>
          name.toLowerCase() === 'authorization' && token
            ? `Bearer ${token}`
            : undefined,
      };
      const res = {};
      const next = (err) => {
        capturedErr = err;
      };
      await authMiddleware(req, res, next);
      return { err: capturedErr, req };
    };

    it('rejects requests when JWT_SECRET is unset or weak', async () => {
      delete process.env.JWT_SECRET;
      const forged = jwt.sign({ id: '1', role: 'admin' }, 'your-secret-key');
      const unsetResult = await invokeTsAuth(forged);
      expect(unsetResult.err).toBeInstanceOf(AuthError);

      process.env.JWT_SECRET = 'too-short';
      const weakSigned = jwt.sign({ id: '1', role: 'admin' }, 'too-short');
      const weakResult = await invokeTsAuth(weakSigned);
      expect(weakResult.err).toBeInstanceOf(AuthError);
    });
  });

  describe('auth routes (src/routes/auth.js)', () => {
    it('refuses to mint tokens with a fallback secret when JWT_SECRET is unset', async () => {
      delete process.env.JWT_SECRET;
      const authRoutes = require('../../src/routes/auth');
      const app = express();
      app.use(express.json());
      app.use('/api/auth', authRoutes);

      const res = await request(app).post('/api/auth/register').send({
        username: `no_secret_user_${Date.now()}`,
        email: `no_secret_${Date.now()}@example.com`,
        password: 'StrongPassword123!',
      });

      expect(res.status).toBe(500);
      expect(res.body.token).toBeUndefined();
    });

    it('mints verifiable tokens when JWT_SECRET is strong', async () => {
      process.env.JWT_SECRET = STRONG_SECRET;
      const authRoutes = require('../../src/routes/auth');
      const app = express();
      app.use(express.json());
      app.use('/api/auth', authRoutes);

      const res = await request(app).post('/api/auth/register').send({
        username: `strong_secret_user_${Date.now()}`,
        email: `strong_secret_${Date.now()}@example.com`,
        password: 'StrongPassword123!',
      });

      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      const decoded = jwt.verify(res.body.token, STRONG_SECRET);
      expect(decoded.role).toBe('student');
    });
  });

  describe('rateLimiter JWT extraction (src/middleware/rateLimiter.js)', () => {
    it('does not treat a forged legacy-secret token as authenticated when JWT_SECRET is unset', async () => {
      delete process.env.JWT_SECRET;
      const { tieredRateLimiter } = require('../../src/middleware/rateLimiter');
      const forgedAdminToken = jwt.sign(
        { id: 'forged-admin', role: 'admin' },
        'your-secret-key'
      );

      const req = {
        headers: { authorization: `Bearer ${forgedAdminToken}` },
        ip: '127.0.0.1',
        method: 'GET',
        path: '/api/test',
      };
      const res = { setHeader: jest.fn() };
      const next = jest.fn();

      await tieredRateLimiter(req, res, next);
      expect(next).toHaveBeenCalledWith();
      expect(req.user).toBeUndefined();
    });
  });
});
