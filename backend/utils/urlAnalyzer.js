const dns = require('dns').promises;
const net = require('net');
const tls = require('tls');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const axios = require('axios');
const { calculateRiskAssessment } = require('./riskCalculator');
const ThreatIndicator = require('../models/ThreatIndicator');

const PRIVATE_IPV4_RANGES = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./, // CGNAT
];

const SUSPICIOUS_TLDS = new Set([
  'xyz', 'top', 'click', 'tk', 'ml', 'ga', 'cf', 'gq', 'buzz', 'work', 'zip', 'mov',
  'country', 'support', 'fit', 'rest', 'cam', 'monster', 'quest',
]);

const PHISHING_KEYWORDS = [
  'login', 'signin', 'verify', 'verification', 'secure', 'account', 'update', 'password', 'bank', 'wallet',
  'suspend', 'suspended', 'confirm', 'gift', 'free', 'urgent', 'invoice', 'billing', 'prize', 'bonus', 'claim',
];

const BRAND_IMPERSONATION_TARGETS = [
  { brand: 'paypal', official: ['paypal.com', 'paypal.me'] },
  { brand: 'google', official: ['google.com', 'googleapis.com', 'g.co'] },
  { brand: 'apple', official: ['apple.com', 'icloud.com'] },
  { brand: 'microsoft', official: ['microsoft.com', 'live.com', 'office.com', 'outlook.com'] },
  { brand: 'amazon', official: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr'] },
  { brand: 'facebook', official: ['facebook.com', 'fb.com', 'messenger.com'] },
  { brand: 'instagram', official: ['instagram.com'] },
  { brand: 'netflix', official: ['netflix.com'] },
  { brand: 'bank', official: [] }, // generic brand keyword - only flag in suspicious contexts
  { brand: 'binance', official: ['binance.com', 'binance.us'] },
  { brand: 'vodafone', official: ['vodafone.com', 'vodafone.co.uk'] },
  { brand: 'instapay', official: ['instapay.com'] },
];

const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 'is.gd', 'cutt.ly', 't.co', 'goo.gl', 'ow.ly', 'rb.gy', 'tiny.cc', 'shorturl.at',
]);

const ALLOWED_PORTS = new Set(['', '80', '443']);

function getScanLimits() {
  const timeoutMs = Math.max(1000, Number(process.env.URL_SCAN_TIMEOUT_MS) || 5000);
  const maxRedirects = Math.max(0, Number(process.env.URL_SCAN_MAX_REDIRECTS) || 3);
  const maxBytes = Math.max(1024, Number(process.env.URL_SCAN_MAX_RESPONSE_BYTES) || 1048576);
  return { timeoutMs, maxRedirects, maxBytes };
}

const isPrivateIp = (ip) => {
  if (net.isIP(ip) === 4) {
    return PRIVATE_IPV4_RANGES.some((pattern) => pattern.test(ip));
  }

  if (net.isIP(ip) === 6) {
    const normalized = ip.toLowerCase();
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:192.168.') ||
      normalized.startsWith('::ffff:169.254.') ||
      /^::ffff:172\.(1[6-9]|2\d|3[0-1])\./.test(normalized) ||
      /^::ffff:0\./.test(normalized)
    );
  }

  return false;
};

const assertSafeUrlTarget = async (input) => {
  const parsed = new URL(String(input || '').trim());

  const bad = (msg) => { const e = new Error(msg); e.statusCode = 400; return e; };
  if (!['http:', 'https:'].includes(parsed.protocol)) throw bad('Only http and https URLs are allowed');
  if (parsed.username || parsed.password) throw bad('URLs with embedded credentials are not allowed');
  if (!ALLOWED_PORTS.has(parsed.port)) throw bad('Non-standard ports are not allowed');

  const hostname = parsed.hostname;
  if (!hostname) throw bad('URL hostname is required');

  const lowerHost = hostname.toLowerCase();
  if (lowerHost === 'localhost' || lowerHost.endsWith('.localhost') || lowerHost.endsWith('.local') || lowerHost.endsWith('.internal')) {
    throw bad('Local or internal hostnames are not allowed');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw bad('Private or internal IP targets are not allowed');
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length) throw bad('Unable to resolve hostname');

  for (const record of records) {
    if (isPrivateIp(record.address)) throw bad('Resolved host points to a private or internal IP address');
  }

  return parsed;
};

function getRegistrableDomain(hostname) {
  const parts = String(hostname || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const last2 = parts.slice(-2).join('.');
  const last3 = parts.slice(-3).join('.');
  const commonSecondLevel = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'co.jp']);
  if (commonSecondLevel.has(last2) && parts.length >= 3) return last3;
  return last2;
}

function analyzeUrlStructure(urlString) {
  const signals = [];
  const parsed = new URL(urlString);
  const hostname = parsed.hostname.toLowerCase();
  const full = urlString;
  const lowerFull = full.toLowerCase();
  const hostIsIp = net.isIP(hostname) !== 0;
  const labels = hostname.split('.').filter(Boolean);
  const tld = labels[labels.length - 1] || '';
  const registrable = getRegistrableDomain(hostname);

  if (hostIsIp) {
    signals.push({ code: 'ip_host', weight: 35, severity: 'high', message: 'URL uses a raw IP address instead of a domain name.' });
  }

  if (labels.length >= 5) {
    signals.push({ code: 'excessive_subdomains', weight: 15, severity: 'medium', message: 'URL has excessive subdomains, which can be used for obfuscation.' });
  }

  if (SUSPICIOUS_TLDS.has(tld)) {
    signals.push({ code: 'suspicious_tld', weight: 20, severity: 'medium', message: `URL uses a high-risk/disposable TLD (.${tld}).` });
  }

  if (full.includes('@')) {
    signals.push({ code: 'at_symbol', weight: 25, severity: 'high', message: 'URL contains an "@" symbol, which can be used for obfuscation.' });
  }

  if (hostname.startsWith('xn--') || hostname.includes('.xn--')) {
    signals.push({ code: 'punycode', weight: 20, severity: 'high', message: 'URL contains punycode, which may indicate homograph/IDN obfuscation.' });
  }

  if (URL_SHORTENERS.has(hostname) || URL_SHORTENERS.has(registrable)) {
    signals.push({ code: 'url_shortener', weight: 20, severity: 'medium', message: 'URL uses a known URL shortener, which can hide the final destination.' });
  }

  const hyphenCount = (hostname.match(/-/g) || []).length;
  if (hyphenCount > 3) {
    signals.push({ code: 'excessive_hyphens', weight: 12, severity: 'medium', message: `Hostname contains excessive hyphens (${hyphenCount}), a common spam/phishing pattern.` });
  }

  const keywordHits = PHISHING_KEYWORDS.filter((kw) => lowerFull.includes(kw));
  if (keywordHits.length > 0) {
    const weight = Math.min(25, 10 + keywordHits.length * 3);
    signals.push({
      code: 'phishing_keywords',
      weight,
      severity: weight >= 18 ? 'high' : 'medium',
      message: `URL contains spam/phishing lure keywords: ${keywordHits.slice(0, 6).join(', ')}.`,
    });
  }

  // Brand impersonation: brand appears in subdomain/path but registrable domain is not official.
  const pathAndHost = `${hostname}${parsed.pathname}`.toLowerCase();
  for (const target of BRAND_IMPERSONATION_TARGETS) {
    const brand = target.brand;
    if (!pathAndHost.includes(brand)) continue;
    const isOfficial = target.official.some((d) => hostname === d || hostname.endsWith(`.${d}`));
    if (isOfficial) continue;
    // Generic "bank" should only trigger with stronger context
    if (brand === 'bank' && keywordHits.length === 0 && parsed.protocol === 'https:') continue;

    const inSubdomain = hostname.split('.').slice(0, -2).join('.').includes(brand);
    const inPath = parsed.pathname.toLowerCase().includes(brand);
    if (inSubdomain || inPath || (!target.official.length && pathAndHost.includes(brand))) {
      signals.push({
        code: 'brand_impersonation',
        weight: 35,
        severity: 'high',
        message: `Possible brand impersonation: "${brand}" appears in the URL but the domain (${registrable}) is not an official ${brand} domain.`,
      });
      break; // avoid noisy duplicates
    }
  }

  if (full.length > 200) {
    signals.push({ code: 'long_url', weight: 10, severity: 'low', message: 'URL is unusually long, which can be used to hide malicious content.' });
  }

  if (parsed.protocol !== 'https:') {
    signals.push({ code: 'no_https', weight: 15, severity: 'medium', message: 'URL does not use HTTPS. Unencrypted HTTP is risky for sensitive interactions.' });
  } else {
    signals.push({ code: 'https', weight: 0, severity: 'info', message: 'URL uses HTTPS.' });
  }

  return signals;
}

function checkSslCertificate(hostname, port = 443, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = tls.connect({
      host: hostname,
      port,
      servername: net.isIP(hostname) ? undefined : hostname,
      rejectUnauthorized: false, // We inspect cert ourselves; do not trust by default.
      timeout: timeoutMs,
    }, () => {
      try {
        const cert = socket.getPeerCertificate();
        const authorized = socket.authorized;
        const authError = socket.authorizationError || null;

        if (!cert || !Object.keys(cert).length) {
          socket.end();
          return resolve({ checked: true, valid: false, message: 'No TLS certificate was presented.', weight: 20 });
        }

        const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
        const validFrom = cert.valid_from ? new Date(cert.valid_from) : null;
        const now = new Date();
        const expired = validTo ? validTo.getTime() < now.getTime() : false;
        const notYetValid = validFrom ? validFrom.getTime() > now.getTime() : false;
        const daysUntilExpiry = validTo ? Math.floor((validTo.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : null;

        let weight = 0;
        let valid = true;
        const messages = [];

        if (expired) {
          valid = false;
          weight += 30;
          messages.push('TLS certificate is expired.');
        }
        if (notYetValid) {
          valid = false;
          weight += 25;
          messages.push('TLS certificate is not yet valid.');
        }
        if (!authorized) {
          valid = false;
          weight += 20;
          messages.push(`TLS certificate validation failed: ${authError || 'untrusted certificate'}.`);
        }
        if (valid) {
          messages.push(`TLS certificate appears valid${daysUntilExpiry !== null ? ` (expires in ${daysUntilExpiry} days)` : ''}.`);
        }

        socket.end();
        resolve({
          checked: true,
          valid,
          authorized: !!authorized,
          authorizationError: authError || null,
          subject: cert.subject || null,
          issuer: cert.issuer || null,
          validFrom: cert.valid_from || null,
          validTo: cert.valid_to || null,
          daysUntilExpiry,
          message: messages.join(' '),
          weight,
        });
      } catch (err) {
        socket.destroy();
        resolve({ checked: true, valid: false, message: `TLS inspection error: ${err.message}`, weight: 15 });
      }
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ checked: false, valid: false, message: 'TLS inspection timed out.', weight: 10 });
    });

    socket.on('error', (err) => {
      resolve({ checked: false, valid: false, message: `TLS connection failed: ${err.message}`, weight: 10 });
    });
  });
}

function fetchWithManualRedirects(startUrl, limits) {
  return new Promise(async (resolve, reject) => {
    const redirectChain = [startUrl];
    let currentUrl = startUrl;
    let redirects = 0;

    try {
      while (true) {
        await assertSafeUrlTarget(currentUrl);
        const parsed = new URL(currentUrl);
        const transport = parsed.protocol === 'https:' ? https : http;

        const response = await new Promise((resResolve, resReject) => {
          const req = transport.request(currentUrl, {
            method: 'GET',
            headers: {
              'User-Agent': 'SafeClick/1.0',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
            timeout: limits.timeoutMs,
          }, (res) => resResolve(res));

          req.on('timeout', () => {
            req.destroy(new Error('Request timed out'));
          });
          req.on('error', (err) => resReject(err));
          req.end();
        });

        const status = response.statusCode || 0;
        const location = response.headers.location;

        if ([301, 302, 303, 307, 308].includes(status) && location) {
          // Drain response to free socket
          response.resume();
          if (redirects >= limits.maxRedirects) {
            return reject(new Error(`Too many redirects (max ${limits.maxRedirects})`));
          }

          const nextUrl = new URL(location, currentUrl).toString();
          await assertSafeUrlTarget(nextUrl); // validate before next hop
          redirectChain.push(nextUrl);
          currentUrl = nextUrl;
          redirects += 1;
          continue;
        }

        // Read limited body; never execute content.
        let bytes = 0;
        let body = '';
        const contentType = String(response.headers['content-type'] || '').toLowerCase();
        const shouldReadText = contentType.includes('text') || contentType.includes('html') || contentType.includes('json') || contentType.includes('xml');

        await new Promise((bodyResolve, bodyReject) => {
          response.on('data', (chunk) => {
            bytes += chunk.length;
            if (bytes > limits.maxBytes) {
              response.destroy(new Error(`Response size exceeded limit (${limits.maxBytes} bytes)`));
              return;
            }
            if (shouldReadText && body.length < 10000) {
              body += chunk.toString('utf8').slice(0, 10000 - body.length);
            }
          });
          response.on('end', bodyResolve);
          response.on('error', bodyReject);
        });

        return resolve({
          finalUrl: currentUrl,
          redirectChain,
          statusCode: status,
          headers: response.headers,
          contentType,
          bytesRead: bytes,
          bodySnippet: body,
        });
      }
    } catch (err) {
      reject(err);
    }
  });
}

async function getSslSignal(parsedUrl, limits) {
  if (parsedUrl.protocol !== 'https:') {
    return { checked: false, valid: false, message: 'HTTPS not used; TLS certificate was not checked.', weight: 0 };
  }
  const port = parsedUrl.port ? Number(parsedUrl.port) : 443;
  return checkSslCertificate(parsedUrl.hostname, port, limits.timeoutMs);
}

async function queryVirusTotal(url) {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) return { source: 'VirusTotal', verdict: 'unavailable', message: 'API key not configured.' };

  try {
    const urlId = Buffer.from(url).toString('base64url').replace(/=/g, '');
    const res = await axios.get(`https://www.virustotal.com/api/v3/urls/${urlId}`, {
      headers: { 'x-apikey': apiKey },
      timeout: 8000,
      validateStatus: () => true,
    });

    if (res.status === 404) {
      return { source: 'VirusTotal', verdict: 'unknown', message: 'No existing URL report found.' };
    }
    if (res.status < 200 || res.status >= 300) {
      return { source: 'VirusTotal', verdict: 'error', message: `HTTP ${res.status}` };
    }

    const stats = res.data?.data?.attributes?.last_analysis_stats || {};
    const malicious = Number(stats.malicious || 0);
    const suspicious = Number(stats.suspicious || 0);
    const harmless = Number(stats.harmless || 0);

    if (malicious > 0) return { source: 'VirusTotal', verdict: 'malicious', message: `${malicious} engines flagged malicious, ${suspicious} suspicious.` , stats };
    if (suspicious > 0) return { source: 'VirusTotal', verdict: 'suspicious', message: `${suspicious} engines flagged suspicious.` , stats };
    if (harmless > 0 || Object.keys(stats).length > 0) return { source: 'VirusTotal', verdict: 'safe', message: 'No malicious/suspicious engine detections in available report.', stats };
    return { source: 'VirusTotal', verdict: 'unknown', message: 'No analysis stats available.', stats };
  } catch (err) {
    return { source: 'VirusTotal', verdict: 'error', message: err.message };
  }
}

async function queryGoogleSafeBrowsing(url) {
  const apiKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY;
  if (!apiKey) return { source: 'Google Safe Browsing', verdict: 'unavailable', message: 'API key not configured.' };

  try {
    const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`;
    const body = {
      client: { clientId: 'safeclick', clientVersion: '1.0.0' },
      threatInfo: {
        threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
        platformTypes: ['ANY_PLATFORM'],
        threatEntryTypes: ['URL'],
        threatEntries: [{ url }],
      },
    };

    const res = await axios.post(endpoint, body, {
      timeout: 8000,
      validateStatus: () => true,
    });

    if (res.status < 200 || res.status >= 300) {
      return { source: 'Google Safe Browsing', verdict: 'error', message: `HTTP ${res.status}` };
    }

    const matches = Array.isArray(res.data?.matches) ? res.data.matches : [];
    if (matches.length > 0) {
      const types = [...new Set(matches.map((m) => m.threatType).filter(Boolean))];
      return { source: 'Google Safe Browsing', verdict: 'malicious', message: `Threat matches: ${types.join(', ') || 'unknown'}.`, matches: types };
    }

    return { source: 'Google Safe Browsing', verdict: 'safe', message: 'No threat matches found.' };
  } catch (err) {
    return { source: 'Google Safe Browsing', verdict: 'error', message: err.message };
  }
}

async function getThreatIntel(url) {
  const [vt, gsb] = await Promise.all([queryVirusTotal(url), queryGoogleSafeBrowsing(url)]);
  const sources = [vt, gsb];
  const available = sources.some((s) => s.verdict !== 'unavailable');
  return { available, sources };
}

function isOfflineNetworkError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    ['ENOTFOUND','EAI_AGAIN','ENODATA','ENETUNREACH','ECONNREFUSED','ETIMEDOUT','ECONNABORTED','EHOSTUNREACH','ENETDOWN'].includes(code) ||
    msg.includes('enotfound') || msg.includes('eai_again') || msg.includes('getaddrinfo') ||
    msg.includes('enetunreach') || msg.includes('econnrefused') || msg.includes('etimedout') ||
    msg.includes('network is unreachable') || msg.includes('offline')
  );
}
function isDnsResolutionError(err) {
  return isOfflineNetworkError(err);
}

const SEVERITY_WEIGHT = { low: 8, medium: 15, high: 25, critical: 35 };

async function getIndicatorSignals(urlString) {
  const signals = [];
  const matchedIds = [];
  let indicators = [];
  try {
    indicators = await ThreatIndicator.find({ isActive: true }).lean();
  } catch {
    return { signals, matchedIds };
  }
  if (!indicators.length) return { signals, matchedIds };

  let parsed;
  try { parsed = new URL(String(urlString)); } catch { return { signals, matchedIds }; }
  const hostname = parsed.hostname.toLowerCase();
  const full = String(urlString).toLowerCase();

  for (const ind of indicators) {
    const pattern = String(ind.pattern || '').toLowerCase().trim();
    if (!pattern) continue;
    let matched = false;
    if (ind.indicatorType === 'domain') {
      matched = hostname === pattern || hostname.endsWith(`.${pattern}`) || full.includes(pattern);
    } else if (ind.indicatorType === 'keyword') {
      matched = full.includes(pattern);
    } else if (ind.indicatorType === 'tld') {
      const tld = pattern.replace(/^\./, '');
      matched = hostname === tld || hostname.endsWith(`.${tld}`);
    } else if (ind.indicatorType === 'ip') {
      matched = hostname === pattern;
    }
    if (matched) {
      const weight = SEVERITY_WEIGHT[ind.severity] || 15;
      signals.push({
        code: `threat_indicator_${ind.indicatorType}`,
        weight,
        severity: ind.severity === 'critical' ? 'high' : ind.severity,
        message: `Matched active threat indicator (${ind.indicatorType}): ${ind.pattern}${ind.description ? ` - ${ind.description}` : ''}`,
      });
      matchedIds.push(ind._id);
    }
  }
  return { signals, matchedIds };
}

const analyzeUrl = async (inputUrl) => {
  const limits = getScanLimits();
  const raw = String(inputUrl || '').trim();

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('A valid http/https URL is required');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https URLs are allowed');
  }

  const normalizedUrl = parsed.toString();

  // 1) Always run lexical/rule checks first (no DNS/HTTP required).
  const ruleSignals = analyzeUrlStructure(normalizedUrl);
  const indicatorResult = await getIndicatorSignals(normalizedUrl);
  ruleSignals.push(...indicatorResult.signals);

  // 2) SSRF/target validation. DNS failures are reported as findings, not hard scan failures.
  let safeParsed = null;
  let dnsResolutionFailed = false;
  try {
    safeParsed = await assertSafeUrlTarget(normalizedUrl);
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      dnsResolutionFailed = true;
      ruleSignals.push({
        code: 'offline_mode',
        weight: 0,
        severity: 'info',
        message: 'Offline mode: external DNS/TLS skipped; analysis used lexical heuristics and local threat indicators.',
      });
      ruleSignals.push({
        code: 'dns_unresolved',
        weight: 10,
        severity: 'low',
        message: 'Domain could not be resolved (offline/network/DNS unavailable).',
      });
    } else if (isDnsResolutionError(err)) {
      dnsResolutionFailed = true;
      ruleSignals.push({
        code: 'dns_unresolved',
        weight: 20,
        severity: 'medium',
        message: 'Domain does not resolve in DNS — common in disposable spam/phishing links.',
      });
    } else {
      // Preserve SSRF protections and hard validation failures.
      throw err;
    }
  }

  let fetchResult = null;
  let fetchError = null;
  let sslSignal = null;
  let threatIntel = { available: false, sources: [] };

  if (safeParsed && !dnsResolutionFailed) {
    try {
      fetchResult = await fetchWithManualRedirects(normalizedUrl, limits);
    } catch (err) {
      fetchError = err.message;
      const offline = isOfflineNetworkError(err);
      const isDns = isDnsResolutionError(err);
      if (offline) {
        ruleSignals.push({
          code: 'offline_mode',
          weight: 0,
          severity: 'info',
          message: 'Offline mode: external DNS/TLS skipped; analysis used lexical heuristics and local threat indicators.',
        });
      }
      ruleSignals.push({
        code: isDns ? 'dns_unresolved' : 'fetch_error',
        weight: isDns ? 10 : 5,
        severity: 'low',
        message: isDns
          ? 'Domain could not be resolved (offline/network/DNS unavailable).'
          : `Could not safely retrieve URL response: ${err.message}`,
      });
      if (isDns) dnsResolutionFailed = true;
    }

    // SSL check on final URL if https.
    try {
      const sslTarget = fetchResult?.finalUrl ? new URL(fetchResult.finalUrl) : safeParsed;
      if (sslTarget.protocol === 'https:') {
        await assertSafeUrlTarget(sslTarget.toString());
        sslSignal = await getSslSignal(sslTarget, limits);
        if (sslSignal && !sslSignal.valid && /timed out|connection failed|network|ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED/i.test(String(sslSignal.message || ''))) {
          ruleSignals.push({ code: 'offline_mode', weight: 0, severity: 'info', message: 'Offline mode: external DNS/TLS skipped; analysis used lexical heuristics and local threat indicators.' });
          sslSignal = { ...sslSignal, checked: false, weight: 0, message: `Offline mode: external DNS/TLS skipped (${sslSignal.message})` };
        }
      } else {
        sslSignal = { checked: false, valid: false, message: 'Final URL does not use HTTPS; TLS certificate not checked.', weight: 0 };
      }
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        ruleSignals.push({ code: 'offline_mode', weight: 0, severity: 'info', message: 'Offline mode: external DNS/TLS skipped; analysis used lexical heuristics and local threat indicators.' });
        sslSignal = { checked: false, valid: false, message: 'Offline mode: external DNS/TLS skipped.', weight: 0 };
      } else {
        sslSignal = { checked: false, valid: false, message: `SSL check skipped: ${err.message}`, weight: 10 };
      }
    }

    // Threat intel only for resolvable/safe targets.
    try {
      const intelTarget = fetchResult?.finalUrl || normalizedUrl;
      await assertSafeUrlTarget(intelTarget);
      threatIntel = await getThreatIntel(intelTarget);
    } catch (err) {
      threatIntel = {
        available: false,
        sources: [{ source: 'Threat Intelligence', verdict: 'unavailable', message: isOfflineNetworkError(err) ? 'Skipped in offline/network mode.' : err.message }],
      };
    }
  } else {
    sslSignal = { checked: false, valid: false, message: 'SSL check skipped because domain did not resolve.', weight: 0 };
    threatIntel = {
      available: false,
      sources: [
        { source: 'VirusTotal', verdict: 'unavailable', message: 'Skipped because domain did not resolve.' },
        { source: 'Google Safe Browsing', verdict: 'unavailable', message: 'Skipped because domain did not resolve.' },
      ],
    };
  }

  const assessment = calculateRiskAssessment({ ruleSignals, sslSignal, threatIntel });

  return {
    url: normalizedUrl,
    finalUrl: fetchResult?.finalUrl || normalizedUrl,
    redirectChain: fetchResult?.redirectChain || [normalizedUrl],
    httpStatus: fetchResult?.statusCode || null,
    dnsResolved: !dnsResolutionFailed,
    ssl: sslSignal,
    riskLevel: assessment.level,
    riskLabel: assessment.label,
    score: assessment.score,
    summary: assessment.summary,
    status: assessment.level === 'unknown' ? 'insufficient_evidence' : 'completed',
    findings: ruleSignals.map((s) => ({ code: s.code, severity: s.severity, message: s.message })),
    threatIntel,
    reasons: assessment.reasons,
    fetchError: fetchError || null,
    scannedAt: new Date().toISOString(),
    matchedIndicators: indicatorResult.matchedIds,
  };
};

module.exports = {
  assertSafeUrlTarget,
  isPrivateIp,
  analyzeUrl,
};
