// SafeClick URL Scanner client logic.
// Submits URLs to /api/url/scan and renders the returned security report.

function escapeHtmlSafe(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function riskBadge(labelOrLevel) {
  const raw = String(labelOrLevel || 'unknown').toLowerCase();
  let cls = 'badge-unknown';
  let text = 'Unknown / Insufficient Evidence';

  if (raw.includes('malicious') || raw === 'high' || raw === 'critical') {
    cls = 'badge-malicious';
    text = raw.includes('malicious') ? 'Malicious' : 'Malicious';
  } else if (raw.includes('suspicious') || raw === 'medium') {
    cls = 'badge-suspicious';
    text = raw.includes('suspicious') ? 'Suspicious' : 'Suspicious';
  } else if (raw.includes('safe') || raw === 'low') {
    cls = 'badge-safe';
    text = raw.includes('safe') ? 'Safe' : 'Safe';
  }

  return `<span class="badge ${cls}">${escapeHtmlSafe(text)}</span>`;
}

function normalizeRiskLabel(scan) {
  if (scan.riskLabel) return scan.riskLabel;
  const level = String(scan.riskLevel || 'unknown').toLowerCase();
  if (level === 'safe') return 'Safe';
  if (level === 'suspicious' || level === 'medium') return 'Suspicious';
  if (level === 'malicious' || level === 'high' || level === 'critical') return 'Malicious';
  return 'Unknown / Insufficient Evidence';
}

function renderScanResult(container, scan) {
  const label = normalizeRiskLabel(scan);
  const badge = riskBadge(label);
  const score = Number.isFinite(Number(scan.score)) ? Number(scan.score) : '—';
  const finalUrl = scan.finalUrl || scan.url || '—';
  const status = scan.httpStatus ?? '—';
  const redirectChain = Array.isArray(scan.redirectChain) ? scan.redirectChain : [scan.url].filter(Boolean);
  const ssl = scan.ssl || {};
  const findings = Array.isArray(scan.findings) ? scan.findings : [];
  const reasons = Array.isArray(scan.reasons) ? scan.reasons : [];
  const threatSources = Array.isArray(scan.threatIntel?.sources) ? scan.threatIntel.sources : [];

  const sslStatus = ssl.checked
    ? (ssl.valid ? 'Valid' : 'Invalid / Not trusted')
    : (ssl.message || 'Not checked');

  const redirectHtml = redirectChain.length
    ? `<ol style="padding-left:1.2rem; margin:0; display:grid; gap:0.35rem;">${redirectChain.map((u) => `<li style="word-break:break-word;">${escapeHtmlSafe(u)}</li>`).join('')}</ol>`
    : '<p class="muted">No redirect data.</p>';

  const findingsHtml = findings.length
    ? `<ul>${findings.map((f) => `<li><strong>${escapeHtmlSafe(f.severity || 'info')}:</strong> ${escapeHtmlSafe(f.message || '')}</li>`).join('')}</ul>`
    : '<p class="muted">No rule-based findings reported.</p>';

  const reasonsHtml = reasons.length
    ? `<ul>${reasons.map((r) => `<li>${escapeHtmlSafe(r)}</li>`).join('')}</ul>`
    : '<p class="muted">No additional reasons provided.</p>';

  const intelHtml = threatSources.length
    ? `<ul>${threatSources.map((s) => `<li><strong>${escapeHtmlSafe(s.source || 'Source')}:</strong> ${escapeHtmlSafe(s.verdict || 'unknown')} — ${escapeHtmlSafe(s.message || '')}</li>`).join('')}</ul>`
    : '<p class="muted">No threat intelligence sources available.</p>';

  container.innerHTML = `
    <div class="result-header">
      <div>
        <h3 style="margin-bottom:0.35rem;">Scan Report</h3>
        <p class="muted" style="margin:0;">${escapeHtmlSafe(scan.summary || 'Scan completed.')}</p>
      </div>
      <div>${badge}</div>
    </div>

    <div class="result-grid">
      <div class="result-item">
        <span class="label">Risk Score</span>
        <div class="value">${escapeHtmlSafe(score)} / 100</div>
      </div>
      <div class="result-item">
        <span class="label">HTTP Status</span>
        <div class="value">${escapeHtmlSafe(status)}</div>
      </div>
      <div class="result-item">
        <span class="label">Final URL</span>
        <div class="value" style="word-break:break-word;">${escapeHtmlSafe(finalUrl)}</div>
      </div>
      <div class="result-item">
        <span class="label">SSL/TLS</span>
        <div class="value">${escapeHtmlSafe(sslStatus)}</div>
      </div>
    </div>

    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Redirect Chain</h4>
      ${redirectHtml}
    </div>

    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Detailed Findings</h4>
      ${findingsHtml}
    </div>

    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Assessment Reasons</h4>
      ${reasonsHtml}
    </div>

    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Threat Intelligence</h4>
      ${intelHtml}
    </div>
  `;
}

function renderScanError(container, message) {
  container.innerHTML = `
    <div class="result-header">
      <h3 style="margin:0;">Scan Failed</h3>
      <span class="badge badge-malicious">Error</span>
    </div>
    <p class="muted" style="margin:0;">${escapeHtmlSafe(message || 'Unable to complete the scan.')}</p>
  `;
}

async function scanUrl(url) {
  if (typeof apiRequest === 'function') {
    return apiRequest('/url/scan', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  }

  const headers = { 'Content-Type': 'application/json' };
  const token = typeof getAuthToken === 'function' ? getAuthToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/url/scan', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && (data.message || data.error)) || `Request failed (${res.status})`);
  }
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('url-scan-form');
  const input = document.getElementById('url-input');
  const result = document.getElementById('url-scan-result');
  if (!form || !input || !result) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = input.value.trim();
    if (!url) {
      renderScanError(result, 'Please enter a URL to scan.');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Scanning...';
    }
    result.innerHTML = '<p class="muted" style="margin:0;">Scanning URL. This may take a few seconds...</p>';

    try {
      const data = await scanUrl(url);
      const scan = data?.scan || data;
      renderScanResult(result, scan);
    } catch (err) {
      renderScanError(result, err.message || 'Scan failed.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText || 'Scan URL';
      }
    }
  });
});
