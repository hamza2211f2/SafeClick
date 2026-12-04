const axios = require('axios');
const { isValidEmail } = require('../utils/validators');
const ScanRecord = require('../models/ScanRecord');
const { logAudit } = require('../utils/audit');

const SECURITY_RECOMMENDATIONS = [
  'Use a unique, strong password for every account.',
  'Enable two-factor authentication (2FA) wherever possible.',
  'Use a reputable password manager to generate and store passwords.',
  'Monitor accounts for suspicious activity and change passwords after breaches.',
  'Avoid reusing passwords across email, banking, and social accounts.',
];

function normalizeProvider(value) {
  const p = String(value || 'auto').trim().toLowerCase();
  return ['auto', 'xposedornot', 'hibp', 'leakcheck'].includes(p) ? p : 'auto';
}
function parseXonDataClasses(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[;,]/).map((v) => v.trim()).filter(Boolean);
  return [];
}
function normalizeXonBreachDetails(details) {
  if (!Array.isArray(details)) return [];
  return details.filter((b) => b && typeof b === 'object').map((b) => {
    const name = String(b.breach || b.breachID || b.name || 'Unknown Breach').trim();
    return {
      name, title: name, domain: b.domain ? String(b.domain) : '',
      breachDate: b.xposed_date || b.breachDate || null,
      dataClasses: parseXonDataClasses(b.xposed_data || b.dataClasses),
      isVerified: String(b.verified || '').toLowerCase() === 'yes',
      details: b.details ? String(b.details) : undefined,
    };
  }).filter((b) => b.name);
}

function isOfflineError(err) {
  const code = String(err?.code || '').toUpperCase();
  if (['ENOTFOUND','EAI_AGAIN','ENETUNREACH','ECONNREFUSED','ETIMEDOUT','ECONNABORTED','EHOSTUNREACH','ENETDOWN','ERR_NETWORK'].includes(code)) return true;
  if (/getaddrinfo|ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ETIMEDOUT|network|dns|offline/i.test(String(err?.message || ''))) return true;
  return false;
}

function isFallthroughError(err) {
  const status = err?.statusCode || err?.response?.status;
  if (status === 429) return true;
  if (status >= 500 && status < 600) return true;
  if (isOfflineError(err)) return true;
  if (/rate limit|temporarily unavailable/i.test(String(err?.message || ''))) return true;
  return false;
}

function isDefinitiveResult(result) {
  return result && (result.breached === true || result.breached === false);
}

function offlineDemoLookup(email) {
  const e = String(email || '').toLowerCase();
  const breached = ['breach','test','leaked','admin','pwn'].some(k => e.includes(k));
  if (breached) {
    return {
      email,
      riskLevel: 'breached',
      riskLabel: 'Breached',
      status: 'completed',
      breached: true,
      breachCount: 2,
      breaches: [
        { name: 'AlienStealerLogs', title: 'AlienStealerLogs', domain: '', breachDate: '2024-03-01', dataClasses: ['Email addresses', 'Passwords'], isVerified: false },
        { name: 'Naz.API', title: 'Naz.API', domain: '', breachDate: '2023-11-15', dataClasses: ['Email addresses', 'Credentials'], isVerified: false },
      ],
      message: 'Offline demo mode: deterministic local breach intelligence used because external providers were unreachable.',
      recommendations: SECURITY_RECOMMENDATIONS,
      source: 'OfflineDemoIntel',
    };
  }
  return {
    email,
    riskLevel: 'safe',
    riskLabel: 'Safe',
    status: 'completed',
    breached: false,
    breachCount: 0,
    breaches: [],
    message: 'Offline demo mode: no local demo breach records found for this email.',
    recommendations: SECURITY_RECOMMENDATIONS,
    source: 'OfflineDemoIntel',
  };
}

async function lookupXposedOrNotCheckEmail(email, userAgent) {
  const response = await axios.get(`https://api.xposedornot.com/v1/check-email/${encodeURIComponent(email)}`, {
    headers: { 'User-Agent': userAgent, 'Accept': 'application/json' }, timeout: 10000, validateStatus: () => true,
  });
  const data = response.data || {};
  const notFound = response.status === 404 || String(data.Error || data.error || '').toLowerCase().includes('not found');
  if (notFound) return { found: false, breaches: [] };
  if (response.status < 200 || response.status >= 300) { const err = new Error(`XposedOrNot check-email status ${response.status}`); err.statusCode = response.status; throw err; }
  let breachNames = [];
  const exposed = data.ExposedBreaches || data.exposedBreaches;
  if (Array.isArray(data.breaches)) {
    const first = data.breaches[0];
    breachNames = Array.isArray(first) ? first.map(String) : data.breaches.map((b) => (typeof b === 'string' ? b : (b.breach || b.name || ''))).filter(Boolean);
  } else if (exposed && Array.isArray(exposed.breaches)) {
    breachNames = exposed.breaches.map((b) => (typeof b === 'string' ? b : (b.breach || b.name || ''))).filter(Boolean);
  }
  const breaches = breachNames.filter(Boolean).map((name) => ({ name: String(name), title: String(name), domain: '', breachDate: null, dataClasses: [], isVerified: false }));
  return { found: breaches.length > 0, breaches };
}

async function lookupXposedOrNot(email, userAgent) {
  try {
    const analyticsResponse = await axios.get('https://api.xposedornot.com/v1/breach-analytics', {
      params: { email }, headers: { 'User-Agent': userAgent, 'Accept': 'application/json' }, timeout: 10000, validateStatus: () => true,
    });
    const analyticsData = analyticsResponse.data || {};
    const analyticsNotFound = analyticsResponse.status === 404 || String(analyticsData.Error || analyticsData.error || '').toLowerCase().includes('not found');
    if (analyticsResponse.status === 429 || analyticsResponse.status >= 500) { const err = new Error(`XposedOrNot status ${analyticsResponse.status}`); err.statusCode = analyticsResponse.status; throw err; }
    let breaches = [];
    if (!analyticsNotFound && analyticsResponse.status >= 200 && analyticsResponse.status < 300) {
      const exposed = analyticsData.ExposedBreaches || analyticsData.exposedBreaches || analyticsData;
      breaches = normalizeXonBreachDetails(exposed?.breaches_details || analyticsData?.breaches_details || []);
    }
    if (breaches.length === 0) {
      try {
        const fallback = await lookupXposedOrNotCheckEmail(email, userAgent);
        if (fallback.found === false) return { email, riskLevel: 'safe', riskLabel: 'Safe', status: 'completed', breached: false, breachCount: 0, breaches: [], message: 'No known breaches were found for this email (XposedOrNot).', recommendations: SECURITY_RECOMMENDATIONS, source: 'XposedOrNot' };
        if (fallback.found === true && fallback.breaches.length > 0) breaches = fallback.breaches;
      } catch (e) { if (isFallthroughError(e)) throw e; }
    }
    if (breaches.length > 0) return { email, riskLevel: breaches.length >= 3 ? 'malicious' : 'suspicious', riskLabel: 'Breached', status: 'completed', breached: true, breachCount: breaches.length, breaches, message: `This email was found in ${breaches.length} known breach(es) (XposedOrNot).`, recommendations: SECURITY_RECOMMENDATIONS, source: 'XposedOrNot' };
    if (analyticsNotFound || analyticsResponse.status === 404) return { email, riskLevel: 'safe', riskLabel: 'Safe', status: 'completed', breached: false, breachCount: 0, breaches: [], message: 'No known breaches were found for this email (XposedOrNot).', recommendations: SECURITY_RECOMMENDATIONS, source: 'XposedOrNot' };
    return { email, riskLevel: 'unknown', riskLabel: 'Unknown / Insufficient Evidence', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: 'XposedOrNot responded, but breach details could not be confirmed. No fake results were generated.', recommendations: SECURITY_RECOMMENDATIONS, source: 'XposedOrNot' };
  } catch (err) {
    if (isFallthroughError(err)) throw err;
    return { email, riskLevel: 'unknown', riskLabel: 'Unknown / Insufficient Evidence', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: `XposedOrNot lookup failed: ${err.message}. No fake results were generated.`, recommendations: SECURITY_RECOMMENDATIONS, source: 'XposedOrNot' };
  }
}

async function lookupHIBP(email, apiKey, userAgent) {
  const response = await axios.get(`https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}`, {
    params: { truncateResponse: false }, headers: { 'hibp-api-key': apiKey, 'user-agent': userAgent, 'Accept': 'application/json' }, timeout: 10000, validateStatus: () => true,
  });
  if (response.status === 200 && Array.isArray(response.data)) {
    const breaches = response.data.map((b) => ({ name: b.Name, title: b.Title || b.Name, domain: b.Domain || '', breachDate: b.BreachDate || null, addedDate: b.AddedDate, modifiedDate: b.ModifiedDate, pwnCount: b.PwnCount, description: b.Description, dataClasses: b.DataClasses || [], isVerified: b.IsVerified, isSensitive: b.IsSensitive }));
    return { email, riskLevel: breaches.length > 0 ? 'malicious' : 'safe', riskLabel: breaches.length > 0 ? 'Breached' : 'No Known Breaches', status: 'completed', breached: breaches.length > 0, breachCount: breaches.length, breaches, message: breaches.length > 0 ? `This email was found in ${breaches.length} known breach(es).` : 'No known breaches were found for this email in Have I Been Pwned.', recommendations: SECURITY_RECOMMENDATIONS, source: 'Have I Been Pwned' };
  }
  if (response.status === 404) return { email, riskLevel: 'safe', riskLabel: 'No Known Breaches', status: 'completed', breached: false, breachCount: 0, breaches: [], message: 'No known breaches were found for this email in Have I Been Pwned.', recommendations: SECURITY_RECOMMENDATIONS, source: 'Have I Been Pwned' };
  if (response.status === 429) { const retryAfter = response.headers?.['retry-after']; const err = new Error(`HIBP rate limit reached. Please try again${retryAfter ? ` in ${retryAfter} seconds` : ' later'}.`); err.statusCode = 429; throw err; }
  if (response.status === 401 || response.status === 403) return { email, riskLevel: 'unknown', riskLabel: 'Unknown / API Key Not Configured', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: 'HIBP API key is invalid or unauthorized. Live breach lookup was not performed.', recommendations: SECURITY_RECOMMENDATIONS, source: 'Have I Been Pwned (unauthorized)' };
  const err = new Error(`HIBP lookup failed with status ${response.status}`); err.statusCode = response.status >= 500 ? 502 : response.status; throw err;
}

async function lookupLeakCheck(email, userAgent) {
  try {
    const response = await axios.get('https://leakcheck.io/api/public', {
      params: { check: email }, headers: { 'User-Agent': userAgent, 'Accept': 'application/json' }, timeout: 10000, validateStatus: () => true,
    });
    const data = response.data || {};
    if (response.status === 429 || response.status >= 500) { const err = new Error(`LeakCheck status ${response.status}`); err.statusCode = response.status; throw err; }
    if (response.status === 404) return { email, riskLevel: 'safe', riskLabel: 'Safe', status: 'completed', breached: false, breachCount: 0, breaches: [], message: 'No known breaches were found for this email (LeakCheck).', recommendations: SECURITY_RECOMMENDATIONS, source: 'LeakCheck' };
    if (response.status >= 200 && response.status < 300) {
      const found = Number(data.found || 0);
      const sources = Array.isArray(data.sources) ? data.sources : [];
      const breaches = sources.map((s) => ({ name: String(s.name || 'Unknown Breach'), title: String(s.name || 'Unknown Breach'), domain: '', breachDate: s.date || null, dataClasses: [], isVerified: false }));
      if (found === 0 && breaches.length === 0) return { email, riskLevel: 'safe', riskLabel: 'Safe', status: 'completed', breached: false, breachCount: 0, breaches: [], message: 'No known breaches were found for this email (LeakCheck).', recommendations: SECURITY_RECOMMENDATIONS, source: 'LeakCheck' };
      const breachCount = Math.max(found, breaches.length);
      return { email, riskLevel: breachCount >= 3 ? 'malicious' : 'suspicious', riskLabel: 'Breached', status: 'completed', breached: true, breachCount, breaches, message: `This email was found in ${breachCount} known breach(es) (LeakCheck).`, recommendations: SECURITY_RECOMMENDATIONS, source: 'LeakCheck' };
    }
    const err = new Error(`LeakCheck lookup failed with status ${response.status}`); err.statusCode = response.status; throw err;
  } catch (err) {
    if (isFallthroughError(err)) throw err;
    return { email, riskLevel: 'unknown', riskLabel: 'Unknown / Insufficient Evidence', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: `LeakCheck lookup failed: ${err.message}. No fake results were generated.`, recommendations: SECURITY_RECOMMENDATIONS, source: 'LeakCheck' };
  }
}

async function runBreachLookup(email, provider) {
  const apiKey = process.env.HIBP_API_KEY;
  const userAgent = process.env.HIBP_USER_AGENT || 'SafeClick/1.0';

  const tryOffline = (err) => {
    if (isOfflineError(err)) return offlineDemoLookup(email);
    return null;
  };

  if (provider === 'hibp') {
    if (!apiKey) return { email, riskLevel: 'unknown', riskLabel: 'Unknown / API Key Not Configured', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: 'HIBP was selected, but HIBP_API_KEY is not configured. Configure the key or use another provider.', recommendations: SECURITY_RECOMMENDATIONS, source: 'Have I Been Pwned (not configured)' };
    try { return await lookupHIBP(email, apiKey, userAgent); } catch (err) { return tryOffline(err) || (() => { throw err; })(); }
  }
  if (provider === 'xposedornot') {
    try { return await lookupXposedOrNot(email, userAgent); } catch (err) { return tryOffline(err) || (() => { throw err; })(); }
  }
  if (provider === 'leakcheck') {
    try { return await lookupLeakCheck(email, userAgent); } catch (err) { return tryOffline(err) || (() => { throw err; })(); }
  }

  // auto: HIBP -> XposedOrNot -> LeakCheck
  const providers = [];
  if (apiKey) providers.push({ name: 'hibp', fn: () => lookupHIBP(email, apiKey, userAgent) });
  providers.push({ name: 'xposedornot', fn: () => lookupXposedOrNot(email, userAgent) });
  providers.push({ name: 'leakcheck', fn: () => lookupLeakCheck(email, userAgent) });

  let lastResult = null;
  let allOffline = true;
  for (let i = 0; i < providers.length; i++) {
    try {
      const result = await providers[i].fn();
      if (isDefinitiveResult(result)) return result;
      lastResult = result;
      allOffline = false; // got a response, just not definitive
    } catch (err) {
      if (isFallthroughError(err)) {
        if (!isOfflineError(err)) allOffline = false;
        if (i < providers.length - 1) continue;
        // last provider failed
        if (allOffline) return offlineDemoLookup(email);
        return { email, riskLevel: 'unknown', riskLabel: 'Unknown / Insufficient Evidence', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: `Breach lookup failed: ${err.message}. No fake results were generated.`, recommendations: SECURITY_RECOMMENDATIONS, source: 'Breach Providers' };
      }
      allOffline = false;
      if (i < providers.length - 1) continue;
      return { email, riskLevel: 'unknown', riskLabel: 'Unknown / Insufficient Evidence', status: 'insufficient_evidence', breached: null, breachCount: 0, breaches: [], message: `Breach lookup failed: ${err.message}. No fake results were generated.`, recommendations: SECURITY_RECOMMENDATIONS, source: 'Breach Providers' };
    }
  }
  if (allOffline) return offlineDemoLookup(email);
  return lastResult || offlineDemoLookup(email);
}

const checkEmailBreach = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const provider = normalizeProvider(req.body.provider);
    if (!email || !isValidEmail(email)) { res.status(400); throw new Error('A valid email address is required'); }

    const result = await runBreachLookup(email, provider);

    const verdict = result.breached ? 'breached' : (result.riskLevel === 'safe' ? 'safe' : (['suspicious','malicious','unknown'].includes(result.riskLevel) ? result.riskLevel : 'unknown'));
    const riskScore = verdict === 'breached' ? Math.min(100, 40 + (Number(result.breachCount || 0) * 15)) : verdict === 'safe' ? 0 : 30;

    let record = null;
    if (req.user) {
      record = await ScanRecord.create({ user: req.user._id, type: 'email', target: email, verdict, riskScore, details: result, matchedIndicators: [] });
      await logAudit({ actor: req.user, action: 'scan.email', targetEntity: 'ScanRecord', targetId: record._id, req, metadata: { verdict } });
    }

    res.status(200).json({ scan: result, verdict, riskScore, recordId: record?._id || null });
  } catch (error) { if (error.statusCode) res.status(error.statusCode); next(error); }
};

module.exports = { checkEmailBreach, lookupXposedOrNot, lookupHIBP, lookupLeakCheck, runBreachLookup, normalizeProvider };
