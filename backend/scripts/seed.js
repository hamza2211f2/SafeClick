const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ScanRecord = require('../models/ScanRecord');
const ThreatIndicator = require('../models/ThreatIndicator');
const IncidentTicket = require('../models/IncidentTicket');
const WatchlistMonitor = require('../models/WatchlistMonitor');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');

async function seedDemoData({ reset = true } = {}) {
  if (reset) {
    // Idempotent reset for demo consistency
    await Promise.all([
      User.deleteMany({}), RefreshToken.deleteMany({}), ScanRecord.deleteMany({}),
      ThreatIndicator.deleteMany({}), IncidentTicket.deleteMany({}), WatchlistMonitor.deleteMany({}),
      Notification.deleteMany({}), AuditLog.deleteMany({}),
    ]);
    console.log('Cleared collections');
  }

  // (collections cleared above when reset=true)

  const [adminHash, analystHash, userHash] = await Promise.all([
    User.hashPassword('Admin@1234'),
    User.hashPassword('Analyst@1234'),
    User.hashPassword('User@1234'),
  ]);

  const admin = await User.create({ name: 'SafeClick Admin', email: 'admin@safeclick.io', passwordHash: adminHash, role: 'super_admin', isActive: true, lastLogin: new Date() });
  const analyst = await User.create({ name: 'SafeClick Analyst', email: 'analyst@safeclick.io', passwordHash: analystHash, role: 'analyst', isActive: true, lastLogin: new Date() });
  const user = await User.create({ name: 'SafeClick User', email: 'user@safeclick.io', passwordHash: userHash, role: 'user', isActive: true, lastLogin: new Date() });

  const indicators = await ThreatIndicator.insertMany([
    { pattern: 'login-verify-secure.com', indicatorType: 'domain', severity: 'high', description: 'Known phishing domain pattern', createdBy: analyst._id, isActive: true },
    { pattern: 'free-prize-claim', indicatorType: 'keyword', severity: 'medium', description: 'Common phishing lure keyword cluster', createdBy: analyst._id, isActive: true },
    { pattern: 'tk', indicatorType: 'tld', severity: 'medium', description: 'High-abuse TLD', createdBy: admin._id, isActive: true },
    { pattern: '192.0.2.1', indicatorType: 'ip', severity: 'critical', description: 'Known malicious infrastructure IP', createdBy: admin._id, isActive: true },
    { pattern: 'secure-update-account', indicatorType: 'keyword', severity: 'high', description: 'Credential-harvesting lure keyword', createdBy: analyst._id, isActive: true },
  ]);

  const now = Date.now();
  const scans = await ScanRecord.insertMany([
    { user: user._id, type: 'url', target: 'https://login-verify-secure.com/account', verdict: 'malicious', riskScore: 92, details: { summary: 'Matched threat indicators and phishing heuristics', reasons: ['Matched active threat indicator', 'Phishing keyword detected'], riskLevel: 'malicious' }, matchedIndicators: [indicators[0]._id, indicators[1]._id], createdAt: new Date(now - 1000*60*60*24*2) },
    { user: user._id, type: 'url', target: 'https://example.com', verdict: 'safe', riskScore: 5, details: { summary: 'No strong malicious indicators detected', riskLevel: 'safe' }, matchedIndicators: [], createdAt: new Date(now - 1000*60*60*24) },
    { user: user._id, type: 'url', target: 'http://secure-update-account.tk/login', verdict: 'suspicious', riskScore: 58, details: { summary: 'Suspicious TLD and phishing signals detected', riskLevel: 'suspicious' }, matchedIndicators: [indicators[2]._id, indicators[4]._id], createdAt: new Date(now - 1000*60*60*12) },
    { user: analyst._id, type: 'qr', target: 'https://free-prize-claim.tk/win', verdict: 'suspicious', riskScore: 58, details: { type: 'url', decodedContent: 'https://free-prize-claim.tk/win', riskLevel: 'suspicious', message: 'QR code decoded and analyzed' }, matchedIndicators: [indicators[1]._id, indicators[2]._id], createdAt: new Date(now - 1000*60*60*6) },
    { user: user._id, type: 'email', target: 'breached.user@example.com', verdict: 'breached', riskScore: 70, details: { breachCount: 2, source: 'Have I Been Pwned', breached: true, breaches: [{ name: 'Adobe', title: 'Adobe' }, { name: 'LinkedIn', title: 'LinkedIn' }] }, matchedIndicators: [], createdAt: new Date(now - 1000*60*60*3) },
    { user: admin._id, type: 'url', target: 'https://google.com', verdict: 'safe', riskScore: 2, details: { summary: 'Trusted domain', riskLevel: 'safe' }, matchedIndicators: [], createdAt: new Date(now - 1000*60*60) },
  ]);

  const tickets = await IncidentTicket.insertMany([
    { scan: scans[0]._id, reportedBy: user._id, assignedAnalyst: analyst._id, category: 'phishing', title: 'Phishing URL impersonation', description: 'URL appears to impersonate a login flow and matched threat indicators.', status: 'investigating', analystNotes: 'Confirmed malicious indicators. Monitoring domain.', watchers: [user._id, analyst._id], createdAt: new Date(now - 1000*60*60*20) },
    { scan: scans[3]._id, reportedBy: analyst._id, assignedAnalyst: analyst._id, category: 'qr-threat', title: 'Suspicious QR redirect', description: 'QR code redirects to suspicious prize claim domain.', status: 'open', analystNotes: '', watchers: [analyst._id], createdAt: new Date(now - 1000*60*60*5) },
    { scan: scans[1]._id, reportedBy: user._id, assignedAnalyst: analyst._id, category: 'false-positive-review', title: 'Reviewed safe domain', description: 'User requested verification; confirmed safe.', status: 'resolved', analystNotes: 'No malicious indicators found. Closed.', watchers: [user._id, analyst._id], createdAt: new Date(now - 1000*60*60*30) },
  ]);

  await WatchlistMonitor.insertMany([
    { user: user._id, targetType: 'url', targetValue: 'https://example.com', intervalMinutes: 60, lastCheckedAt: new Date(), lastStatus: 'checked', lastVerdict: 'safe', isActive: true },
    { user: user._id, targetType: 'email', targetValue: 'breached.user@example.com', intervalMinutes: 1440, lastCheckedAt: new Date(), lastStatus: 'checked', lastVerdict: 'breached', isActive: true },
    { user: admin._id, targetType: 'url', targetValue: 'https://login-verify-secure.com', intervalMinutes: 30, lastCheckedAt: null, lastStatus: 'pending', lastVerdict: 'unknown', isActive: true },
  ]);

  await Notification.insertMany([
    { user: user._id, title: 'Welcome to SafeClick', message: 'Your account is ready. Start by scanning a URL or checking an email breach.', type: 'info', isRead: false },
    { user: user._id, title: 'Watchlist threat detected', message: 'A monitored target changed status to breached.', type: 'alert', isRead: false, metadata: { target: 'breached.user@example.com' } },
    { user: analyst._id, title: 'New ticket assigned', message: 'Phishing URL impersonation ticket is awaiting investigation.', type: 'warning', isRead: false, metadata: { ticketId: tickets[0]._id.toString() } },
    { user: admin._id, title: 'System seeded', message: 'Demo data loaded successfully for presentation.', type: 'success', isRead: false },
  ]);

  await AuditLog.insertMany([
    { actor: admin._id, action: 'seed.run', targetEntity: 'System', metadata: { collections: 8 } },
    { actor: analyst._id, action: 'indicator.create', targetEntity: 'ThreatIndicator', targetId: indicators[0]._id.toString(), metadata: { pattern: indicators[0].pattern } },
    { actor: user._id, action: 'scan.url', targetEntity: 'ScanRecord', targetId: scans[0]._id.toString(), metadata: { verdict: 'malicious' } },
    { actor: analyst._id, action: 'ticket.update', targetEntity: 'IncidentTicket', targetId: tickets[2]._id.toString(), metadata: { status: 'resolved' } },
  ]);

  console.log('Seed complete:');
  console.log('  Super Admin: admin@safeclick.io / Admin@1234');
  console.log('  Analyst:     analyst@safeclick.io / Analyst@1234');
  console.log('  User:        user@safeclick.io / User@1234');
}

async function run() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGO_URI is not defined');
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
  await seedDemoData({ reset: true });
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedDemoData };
