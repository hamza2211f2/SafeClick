// SafeClick Email Breach Checker client logic.
// Submits email to /api/email/check and renders breach results safely.

function escEmail(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function emailRiskBadge(scan) {
  const level = String(scan.riskLevel || 'unknown').toLowerCase();
  const label = scan.riskLabel || 'Unknown';
  if (level === 'safe') return `<span class="badge badge-safe">${escEmail(label)}</span>`;
  if (level === 'malicious' || level === 'high' || level === 'critical') return `<span class="badge badge-malicious">${escEmail(label)}</span>`;
  if (level === 'suspicious' || level === 'medium') return `<span class="badge badge-suspicious">${escEmail(label)}</span>`;
  return `<span class="badge badge-unknown">${escEmail(label || 'Unknown / API Key Not Configured')}</span>`;
}

function renderEmailResult(container, scan) {
  const breaches = Array.isArray(scan.breaches) ? scan.breaches : [];
  const recommendations = Array.isArray(scan.recommendations) ? scan.recommendations : [];

  const breachesHtml = breaches.length
    ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Breach</th><th>Date</th><th>Data Exposed</th><th>Verified</th></tr></thead><tbody>${breaches.map((b) => `
        <tr>
          <td><strong>${escEmail(b.title || b.name || 'Unknown')}</strong><div class="muted" style="font-size:0.82rem;">${escEmail(b.domain || '')}</div></td>
          <td>${escEmail(b.breachDate || '—')}</td>
          <td>${escEmail((b.dataClasses || []).slice(0, 6).join(', ') || '—')}</td>
          <td>${b.isVerified ? '<span class="badge badge-safe">Yes</span>' : '<span class="badge badge-unknown">No</span>'}</td>
        </tr>`).join('')}</tbody></table></div>`
    : `<p class="muted" style="margin:0;">${scan.breached === false ? 'No known breaches found for this email.' : 'No breach details available.'}</p>`;

  const recsHtml = recommendations.length
    ? `<ul>${recommendations.map((r) => `<li>${escEmail(r)}</li>`).join('')}</ul>`
    : '<p class="muted">No recommendations available.</p>';

  container.innerHTML = `
    <div class="result-header">
      <div>
        <h3 style="margin-bottom:0.35rem;">Breach Check Result</h3>
        <p class="muted" style="margin:0;">${escEmail(scan.message || 'Check completed.')}</p>
      </div>
      <div>${emailRiskBadge(scan)}</div>
    </div>
    <div class="result-grid">
      <div class="result-item"><span class="label">Email</span><div class="value" style="word-break:break-word;">${escEmail(scan.email || '')}</div></div>
      <div class="result-item"><span class="label">Breach Count</span><div class="value">${escEmail(scan.breachCount ?? '—')}</div></div>
      <div class="result-item"><span class="label">Source</span><div class="value">${escEmail(scan.source || '—')}</div></div>
      <div class="result-item"><span class="label">Status</span><div class="value">${escEmail(scan.status || '—')}</div></div>
    </div>
    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Breach Details</h4>
      ${breachesHtml}
    </div>
    <div class="result-details">
      <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Security Recommendations</h4>
      ${recsHtml}
    </div>
  `;
}

function renderEmailError(container, message) {
  container.innerHTML = `
    <div class="result-header">
      <h3 style="margin:0;">Breach Check Failed</h3>
      <span class="badge badge-malicious">Error</span>
    </div>
    <p class="muted" style="margin:0;">${escEmail(message || 'Unable to check email breaches.')}</p>
  `;
}

async function checkEmailBreach(email, provider = 'auto') {
  if (typeof apiRequest === 'function') {
    return apiRequest('/email/check', {
      method: 'POST',
      body: JSON.stringify({ email, provider }),
    });
  }

  const headers = { 'Content-Type': 'application/json' };
  const token = typeof getAuthToken === 'function' ? getAuthToken() : localStorage.getItem('safeclick_token');
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/email/check', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, provider }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && (data.message || data.error)) || `Request failed (${res.status})`);
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('email-check-form');
  const input = document.getElementById('email-input');
  const result = document.getElementById('email-check-result');
  if (!form || !input || !result) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = input.value.trim().toLowerCase();
    const provider = document.getElementById('email-provider')?.value || 'auto';
    if (!email) {
      renderEmailError(result, 'Please enter an email address.');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Checking...'; }
    result.innerHTML = '<p class="muted" style="margin:0;">Checking breach databases. This may take a few seconds...</p>';

    try {
      const data = await checkEmailBreach(email, provider);
      renderEmailResult(result, data.scan || data);
    } catch (err) {
      renderEmailError(result, err.message || 'Breach check failed.');
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalText || 'Check Breaches'; }
    }
  });
});
