// SafeClick QR Scanner client logic.
// Uploads QR image to /api/qr/scan and renders decoded content + URL analysis.

function escQr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function qrRiskBadge(labelOrLevel) {
  const raw = String(labelOrLevel || 'unknown').toLowerCase();
  if (raw.includes('malicious') || raw === 'high' || raw === 'critical') return '<span class="badge badge-malicious">Malicious</span>';
  if (raw.includes('suspicious') || raw === 'medium') return '<span class="badge badge-suspicious">Suspicious</span>';
  if (raw.includes('safe') || raw === 'low') return '<span class="badge badge-safe">Safe</span>';
  return '<span class="badge badge-unknown">Unknown</span>';
}

function renderQrResult(container, scan) {
  const decoded = scan.decodedContent || '';
  const isUrl = scan.type === 'url' && scan.urlAnalysis;
  const analysis = scan.urlAnalysis || {};
  const label = analysis.riskLabel || (isUrl ? 'Unknown / Insufficient Evidence' : 'Text Payload');
  const badge = isUrl ? qrRiskBadge(label) : '<span class="badge badge-unknown">Text</span>';

  let detailsHtml = '';
  if (isUrl) {
    const findings = Array.isArray(analysis.findings) ? analysis.findings : [];
    const reasons = Array.isArray(analysis.reasons) ? analysis.reasons : [];
    const redirectChain = Array.isArray(analysis.redirectChain) ? analysis.redirectChain : [];
    const ssl = analysis.ssl || {};
    detailsHtml = `
      <div class="result-grid">
        <div class="result-item"><span class="label">Risk Score</span><div class="value">${escQr(analysis.score ?? '—')} / 100</div></div>
        <div class="result-item"><span class="label">SSL/TLS</span><div class="value">${escQr(ssl.checked ? (ssl.valid ? 'Valid' : 'Invalid / Not trusted') : (ssl.message || 'Not checked'))}</div></div>
        <div class="result-item"><span class="label">Final URL</span><div class="value" style="word-break:break-word;">${escQr(analysis.finalUrl || decoded)}</div></div>
        <div class="result-item"><span class="label">HTTP Status</span><div class="value">${escQr(analysis.httpStatus ?? '—')}</div></div>
      </div>
      <div class="result-details"><h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Redirect Chain</h4>${redirectChain.length ? `<ul>${redirectChain.map(u => `<li style="word-break:break-word;">${escQr(u)}</li>`).join('')}</ul>` : '<p class="muted">No redirects.</p>'}</div>
      <div class="result-details"><h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Findings</h4>${findings.length ? `<ul>${findings.map(f => `<li><strong>${escQr(f.severity || 'info')}:</strong> ${escQr(f.message || '')}</li>`).join('')}</ul>` : '<p class="muted">No rule-based findings reported.</p>'}</div>
      <div class="result-details"><h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Assessment Reasons</h4>${reasons.length ? `<ul>${reasons.map(r => `<li>${escQr(r)}</li>`).join('')}</ul>` : '<p class="muted">No additional reasons provided.</p>'}</div>
    `;
  } else {
    detailsHtml = `
      <div class="result-details">
        <h4 style="margin-bottom:0.5rem;color:var(--text-primary);">Warning</h4>
        <p class="muted" style="margin:0;">${escQr(scan.warning || 'The QR payload is plain text and was not URL-analyzed.')}</p>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="result-header">
      <div>
        <h3 style="margin-bottom:0.35rem;">QR Scan Result</h3>
        <p class="muted" style="margin:0;">${escQr(scan.message || 'QR code processed.')}</p>
      </div>
      <div>${badge}</div>
    </div>
    <div class="result-grid" style="margin-bottom:1rem;">
      <div class="result-item" style="grid-column:1/-1;">
        <span class="label">Decoded Content</span>
        <div class="value" style="word-break:break-word;">${escQr(decoded)}</div>
      </div>
    </div>
    ${detailsHtml}
  `;
}

function renderQrError(container, message) {
  container.innerHTML = `
    <div class="result-header">
      <h3 style="margin:0;">QR Scan Failed</h3>
      <span class="badge badge-malicious">Error</span>
    </div>
    <p class="muted" style="margin:0;">${escQr(message || 'Unable to scan QR code.')}</p>
  `;
}

async function scanQrImage(file) {
  const formData = new FormData();
  formData.append('qrImage', file);

  const headers = {};
  const token = typeof getAuthToken === 'function' ? getAuthToken() : localStorage.getItem('safeclick_token');
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/qr/scan', {
    method: 'POST',
    headers,
    body: formData,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && (data.message || data.error)) || `Request failed (${res.status})`);
  }
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('qr-scan-form');
  const input = document.getElementById('qr-image');
  const result = document.getElementById('qr-scan-result');
  if (!form || !input || !result) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = input.files && input.files[0];
    if (!file) {
      renderQrError(result, 'Please select a QR code image file.');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Scanning...';
    }
    result.innerHTML = '<p class="muted" style="margin:0;">Decoding QR code and analyzing content...</p>';

    try {
      const data = await scanQrImage(file);
      renderQrResult(result, data.scan || data);
    } catch (err) {
      renderQrError(result, err.message || 'QR scan failed.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText || 'Scan QR Code';
      }
    }
  });
});
