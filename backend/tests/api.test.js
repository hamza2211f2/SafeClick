process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_1234567890';
process.env.JWT_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_DAYS = '7';

jest.setTimeout(60000);

// Mock external network calls used by scanners
jest.mock('axios', () => {
  const actual = jest.fn();
  actual.get = jest.fn(async (url) => {
    if (String(url).includes('haveibeenpwned.com/api/v3/breachedaccount/')) {
      return { status: 200, data: [{ Name: 'Adobe', Title: 'Adobe', Domain: 'adobe.com', BreachDate: '2013-10-04', DataClasses: ['Email addresses', 'Passwords'], IsVerified: true }] };
    }
    if (String(url).includes('api.xposedornot.com')) {
      return { status: 404, data: { Error: 'Not found' } };
    }
    return { status: 404, data: {} };
  });
  actual.post = jest.fn(async () => ({ status: 200, data: {} }));
  return actual;
});

const dns = require('dns');
const tls = require('tls');
const http = require('http');
const https = require('https');

function setupNetworkMocks() {
  const realDnsLookup = dns.promises.lookup.bind(dns.promises);
  jest.spyOn(dns.promises, 'lookup').mockImplementation(async (hostname, options) => {
    const h = String(hostname || '').toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) {
      return realDnsLookup(hostname, options);
    }
    if (options && options.all) return [{ address: '93.184.216.34', family: 4 }];
    return { address: '93.184.216.34', family: 4 };
  });

  const realTlsConnect = tls.connect.bind(tls);
  jest.spyOn(tls, 'connect').mockImplementation((...args) => {
    const opts = typeof args[0] === 'object' ? args[0] : { host: args[0], port: args[1] };
    const host = String(opts.host || opts.servername || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return realTlsConnect(...args);
    const cb = typeof args[args.length - 1] === 'function' ? args[args.length - 1] : null;
    const EventEmitter = require('events');
    const sock = new EventEmitter();
    sock.authorized = true;
    sock.authorizationError = null;
    sock.getPeerCertificate = () => ({ valid_to: new Date(Date.now() + 365*24*3600*1000).toISOString(), valid_from: new Date().toISOString(), subject: { CN: host }, issuer: { CN: 'Test CA' } });
    sock.end = () => {}; sock.destroy = () => {}; sock.setTimeout = () => {}; sock.write = () => true;
    process.nextTick(() => cb && cb());
    return sock;
  });

  const mockHttpResponse = (statusCode = 200, headers = { 'content-type': 'text/html' }, body = '<html></html>') => {
    const { PassThrough } = require('stream');
    const res = new PassThrough();
    res.statusCode = statusCode;
    res.headers = headers;
    res.resume = () => {};
    process.nextTick(() => { res.emit('data', Buffer.from(body)); res.emit('end'); });
    return res;
  };

  const realHttpRequest = http.request.bind(http);
  const realHttpsRequest = https.request.bind(https);
  const wrapReq = (realFn) => (...args) => {
    const urlArg = args[0];
    const optArg = typeof args[1] === 'object' ? args[1] : {};
    const cb = typeof args[args.length - 1] === 'function' ? args[args.length - 1] : (typeof args[1] === 'function' ? args[1] : null);
    let host = '';
    try {
      if (typeof urlArg === 'string') host = new URL(urlArg).hostname;
      else if (urlArg && typeof urlArg === 'object') {
        host = urlArg.hostname || (urlArg.host ? String(urlArg.host).split(':')[0] : '') || '';
      }
      if (!host && optArg.hostname) host = optArg.hostname;
      if (!host && optArg.host) host = String(optArg.host).split(':')[0];
    } catch {}
    host = String(host || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return realFn(...args);
    const EventEmitter = require('events');
    const req = new EventEmitter();
    req.setNoDelay = () => {}; req.setTimeout = () => {}; req.setHeader = () => {}; req.getHeader = () => {};
    req.removeHeader = () => {}; req.write = () => true; req.destroy = () => {}; req.abort = () => {};
    req.on = EventEmitter.prototype.on.bind(req); req.once = EventEmitter.prototype.once.bind(req);
    req.emit = EventEmitter.prototype.emit.bind(req);
    req.end = () => { const res = mockHttpResponse(200); if (cb) cb(res); };
    return req;
  };
  jest.spyOn(http, 'request').mockImplementation(wrapReq(realHttpRequest));
  jest.spyOn(https, 'request').mockImplementation(wrapReq(realHttpsRequest));
}

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const connectDB = require('../config/db');
const { disconnectDB } = require('../config/db');
const User = require('../models/User');
const ScanRecord = require('../models/ScanRecord');
const IncidentTicket = require('../models/IncidentTicket');
const WatchlistMonitor = require('../models/WatchlistMonitor');

let adminToken, analystToken, userToken, adminId, analystId, userId;

const registerAndLogin = async (name, email, password, role = 'user') => {
  const passwordHash = await User.hashPassword(password);
  const u = await User.create({ name, email, passwordHash, role, isActive: true });
  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  return { user: u, token: loginRes.body.token || loginRes.body.accessToken, res: loginRes };
};

beforeAll(async () => {
  await connectDB();
  setupNetworkMocks();
});

afterAll(async () => {
  await disconnectDB();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
  const admin = await registerAndLogin('Admin', 'admin@safeclick.io', 'Admin@1234', 'super_admin');
  const analyst = await registerAndLogin('Analyst', 'analyst@safeclick.io', 'Analyst@1234', 'analyst');
  const usr = await registerAndLogin('User', 'user@safeclick.io', 'User@1234', 'user');
  adminToken = admin.token; analystToken = analyst.token; userToken = usr.token;
  adminId = admin.user._id; analystId = analyst.user._id; userId = usr.user._id;
});

describe('Health', () => {
  test('GET /api/health returns uptime, db status, version', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body).toHaveProperty('db');
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('environment');
    expect(res.body).toHaveProperty('timestamp');
  });

  test('GET /api/v1/health returns health payload', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.service).toBe('SafeClick API');
  });
});

describe('Auth', () => {
  test('registers a new user', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ name: 'New User', email: 'new@safeclick.io', password: 'User@1234' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('new@safeclick.io');
    expect(res.body.token).toBeTruthy();
  });

  test('logs in with valid credentials', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'user@safeclick.io', password: 'User@1234' });
    expect(res.status).toBe(200);
    expect(res.body.accessToken || res.body.token).toBeTruthy();
    expect(res.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('refreshToken=')]));
  });

  test('rejects invalid credentials', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'user@safeclick.io', password: 'Wrong@1234' });
    expect(res.status).toBe(401);
  });

  test('refresh token rotation issues new access token and rotates cookie', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email: 'user@safeclick.io', password: 'User@1234' });
    const cookies = loginRes.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const refreshRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies).send();
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken || refreshRes.body.token).toBeTruthy();
    expect(refreshRes.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('refreshToken=')]));
  });
});

describe('RBAC', () => {
  test('user gets 403 on analyst route', async () => {
    const res = await request(app).get('/api/v1/indicators').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  test('user gets 403 on admin route', async () => {
    const res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  test('analyst gets 403 on super_admin admin route', async () => {
    const res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${analystToken}`);
    expect(res.status).toBe(403);
  });
});

describe('URL Scanner', () => {
  test('detects malicious/suspicious phishing URL', async () => {
    const res = await request(app)
      .post('/api/v1/scans/url')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ url: 'http://paypal-login-secure-verify-account.tk/signin/update' });
    expect(res.status).toBe(200);
    expect(['malicious', 'suspicious']).toContain(res.body.verdict || res.body.scan?.riskLevel);
    expect(res.body.scan).toHaveProperty('reasons');
  });

  test('blocks SSRF private IP targets', async () => {
    const res = await request(app)
      .post('/api/v1/scans/url')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ url: 'http://127.0.0.1/admin' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/private|internal|not allowed/i);
  });

  test('blocks embedded credentials in URL', async () => {
    const res = await request(app)
      .post('/api/v1/scans/url')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ url: 'http://user:pass@example.com/login' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/credential/i);
  });
});

describe('Email breach scanner', () => {
  test('returns mocked breach result when HIBP key configured', async () => {
    const prev = process.env.HIBP_API_KEY;
    process.env.HIBP_API_KEY = 'test-key';
    const res = await request(app)
      .post('/api/v1/scans/email')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ email: 'pwned@example.com' });
    process.env.HIBP_API_KEY = prev;
    expect(res.status).toBe(200);
    expect(res.body.scan.breached).toBe(true);
    expect(res.body.scan.breachCount).toBeGreaterThan(0);
  });

  test('validates email input', async () => {
    const res = await request(app)
      .post('/api/v1/scans/email')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });
});

describe('Scans pagination and filtering', () => {
  test('returns paginated and filtered scans for authenticated user', async () => {
    await ScanRecord.create([
      { user: userId, type: 'url', target: 'https://a.com', verdict: 'safe', riskScore: 0, details: {} },
      { user: userId, type: 'url', target: 'https://b.com', verdict: 'malicious', riskScore: 90, details: {} },
      { user: userId, type: 'email', target: 'x@y.com', verdict: 'breached', riskScore: 70, details: {} },
    ]);
    const res = await request(app)
      .get('/api/v1/scans?page=1&limit=2&type=url&verdict=malicious')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('pagination');
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].verdict).toBe('malicious');
  });
});

describe('Incident tickets workflow', () => {
  test('user creates ticket and analyst resolves it', async () => {
    const scan = await ScanRecord.create({ user: userId, type: 'url', target: 'https://bad.example', verdict: 'suspicious', riskScore: 55, details: {} });
    const createRes = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ scanId: scan._id.toString(), category: 'false-positive', title: 'Review scan', description: 'I think this is safe' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.ticket.status).toBe('open');

    const ticketId = createRes.body.ticket._id;
    const resolveRes = await request(app)
      .patch(`/api/v1/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ status: 'resolved', analystNotes: 'Reviewed and resolved.' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.ticket.status).toBe('resolved');
    expect(resolveRes.body.ticket.analystNotes).toMatch(/resolved/i);
  });
});

describe('Watchlist CRUD', () => {
  test('user can create, list, update, and delete watchlist items', async () => {
    const createRes = await request(app)
      .post('/api/v1/watchlist')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ targetType: 'url', targetValue: 'https://example.com', intervalMinutes: 60 });
    expect(createRes.status).toBe(201);
    const id = createRes.body.item._id;

    const listRes = await request(app).get('/api/v1/watchlist').set('Authorization', `Bearer ${userToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((i) => i._id === id)).toBe(true);

    const updateRes = await request(app)
      .patch(`/api/v1/watchlist/${id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ intervalMinutes: 120, isActive: false });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.item.intervalMinutes).toBe(120);
    expect(updateRes.body.item.isActive).toBe(false);

    const delRes = await request(app).delete(`/api/v1/watchlist/${id}`).set('Authorization', `Bearer ${userToken}`);
    expect(delRes.status).toBe(200);

    const listAfter = await request(app).get('/api/v1/watchlist').set('Authorization', `Bearer ${userToken}`);
    expect(listAfter.body.data.some((i) => i._id === id)).toBe(false);
  });
});

describe('Additional coverage', () => {
  test('registration rejects weak password', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ name: 'Weak', email: 'weak@safeclick.io', password: 'weak' });
    expect(res.status).toBe(400);
  });

  test('GET /api/v1/scans requires authentication', async () => {
    const res = await request(app).get('/api/v1/scans');
    expect(res.status).toBe(401);
  });

  test('super_admin can view audit logs', async () => {
    const res = await request(app).get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('pagination');
  });
});

describe('Rubric coverage', () => {
  test('GET /api/health is public and includes environment and db state', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
    expect(typeof res.body.timestamp).toBe('string');
    expect(res.body.environment).toBe('test');
    expect(['disconnected', 'connected', 'connecting', 'disconnecting', 'unknown']).toContain(res.body.db);
  });

  test('profile endpoint returns authenticated user and can update name', async () => {
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${userToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('user@safeclick.io');

    const upd = await request(app)
      .put('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'SafeClick User Updated' });
    expect(upd.status).toBe(200);
    expect(upd.body.user.name).toBe('SafeClick User Updated');
  });

  test('RBAC blocks unauthenticated access to admin route with 401', async () => {
    const res = await request(app).get('/api/v1/admin/users');
    expect(res.status).toBe(401);
  });

  test('analyst can access indicators but regular user cannot', async () => {
    const analystRes = await request(app).get('/api/v1/indicators').set('Authorization', `Bearer ${analystToken}`);
    expect(analystRes.status).toBe(200);
    const userRes = await request(app).get('/api/v1/indicators').set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);
  });

  test('QR scan endpoint requires an uploaded image file', async () => {
    const res = await request(app)
      .post('/api/v1/scans/qr')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/qr code image file is required/i);
  });

  test('QR scan rejects unsupported image mime type', async () => {
    const res = await request(app)
      .post('/api/v1/scans/qr')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('qrImage', Buffer.from('not-an-image'), { filename: 'bad.txt', contentType: 'text/plain' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid image type/i);
  });

  test('email breach checker falls back to OfflineDemoIntel when providers are unreachable', async () => {
    const axios = require('axios');
    const prevImpl = axios.get.getMockImplementation();
    axios.get.mockImplementation(async () => { const err = new Error('getaddrinfo ENOTFOUND haveibeenpwned.com'); err.code = 'ENOTFOUND'; throw err; });
    const prevKey = process.env.HIBP_API_KEY;
    process.env.HIBP_API_KEY = 'test-key';
    try {
      const res = await request(app)
        .post('/api/v1/scans/email')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ email: 'breach-test@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.scan.source).toBe('OfflineDemoIntel');
      expect(res.body.scan.breached).toBe(true);
      expect(res.body.scan.breachCount).toBe(2);
      expect(res.body.verdict).toBe('breached');
    } finally {
      process.env.HIBP_API_KEY = prevKey;
      if (prevImpl) axios.get.mockImplementation(prevImpl);
    }
  });

  test('incident ticket lifecycle supports escalation, investigation, and resolution', async () => {
    const scan = await ScanRecord.create({ user: userId, type: 'email', target: 'breached@example.com', verdict: 'breached', riskScore: 70, details: { source: 'OfflineDemoIntel' } });
    const createRes = await request(app)
      .post('/api/v1/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ scanId: scan._id.toString(), category: 'credential-exposure', title: 'Escalated breach', description: 'Offline demo breach detected' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.ticket.status).toBe('open');

    const investigateRes = await request(app)
      .patch(`/api/v1/tickets/${createRes.body.ticket._id}`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ status: 'investigating', analystNotes: 'Reviewing exposure' });
    expect(investigateRes.status).toBe(200);
    expect(investigateRes.body.ticket.status).toBe('investigating');

    const resolveRes = await request(app)
      .patch(`/api/v1/tickets/${createRes.body.ticket._id}`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ status: 'resolved', analystNotes: 'User notified and password reset' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.ticket.status).toBe('resolved');
  });
});
