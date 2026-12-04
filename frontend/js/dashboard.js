// SafeClick dashboard & history client logic.
// Renders dashboard charts/stats and history list with filters/delete.

function escDash(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeRisk(level) {
  const v = String(level || 'unknown').toLowerCase();
  if (v === 'safe' || v === 'low') return 'safe';
  if (v === 'suspicious' || v === 'medium') return 'suspicious';
  if (v === 'malicious' || v === 'high' || v === 'critical') return 'malicious';
  return 'unknown';
}

function riskLabel(level) {
  const n = normalizeRisk(level);
  if (n === 'safe') return 'Safe';
  if (n === 'suspicious') return 'Suspicious';
  if (n === 'malicious') return 'Malicious';
  return 'Unknown';
}

function riskBadgeHtml(level) {
  const n = normalizeRisk(level);
  const cls = n === 'safe' ? 'badge-safe' : n === 'suspicious' ? 'badge-suspicious' : n === 'malicious' ? 'badge-malicious' : 'badge-unknown';
  return `<span class="badge ${cls}">${riskLabel(level)}</span>`;
}

function formatDateDash(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

async function fetchHistory() {
  if (typeof apiRequest === 'function') {
    return apiRequest('/history');
  }
  const token = typeof getAuthToken === 'function' ? getAuthToken() : localStorage.getItem('safeclick_token');
  const res = await fetch('/api/history', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || `Request failed (${res.status})`);
  return data;
}

async function deleteHistoryItem(id) {
  if (typeof apiRequest === 'function') {
    return apiRequest(`/history/${id}`, { method: 'DELETE' });
  }
  const token = typeof getAuthToken === 'function' ? getAuthToken() : localStorage.getItem('safeclick_token');
  const res = await fetch(`/api/history/${id}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || `Request failed (${res.status})`);
  return data;
}

function computeStats(scans) {
  const stats = {
    total: scans.length,
    byType: { url: 0, qr: 0, email: 0 },
    byRisk: { safe: 0, suspicious: 0, malicious: 0, unknown: 0 },
  };
  for (const scan of scans) {
    const type = String(scan.type || '').toLowerCase();
    if (stats.byType[type] !== undefined) stats.byType[type] += 1;
    const risk = normalizeRisk(scan.riskLevel);
    stats.byRisk[risk] += 1;
  }
  return stats;
}

function renderDashboardStats(scans) {
  const statValues = document.querySelectorAll('.stat-grid .stat-card .stat-value');
  const metas = document.querySelectorAll('.stat-grid .stat-card .stat-meta');
  if (!statValues.length) return;

  const stats = computeStats(scans);
  // Dashboard page has 4 cards: Total Scans, Safe Results, Threats Flagged, Unknown
  if (statValues.length >= 4 && document.getElementById('scan-activity-chart')) {
    statValues[0].textContent = String(stats.total);
    statValues[1].textContent = String(stats.byRisk.safe);
    statValues[2].textContent = String(stats.byRisk.suspicious + stats.byRisk.malicious);
    statValues[3].textContent = String(stats.byRisk.unknown);
    if (metas[0]) metas[0].textContent = 'All scan types';
    if (metas[1]) metas[1].textContent = 'Safe/low results';
    if (metas[2]) metas[2].textContent = 'Suspicious + malicious';
    if (metas[3]) metas[3].textContent = 'Insufficient evidence';
  }
}

function renderDashboardChart(scans) {
  const canvas = document.getElementById('scan-activity-chart');
  if (!canvas || typeof Chart === 'undefined') return;

  const stats = computeStats(scans);
  const existing = Chart.getChart(canvas);
  if (existing) existing.destroy();

  new Chart(canvas, {
    data: {
      labels: ['URL', 'QR', 'Email'],
      datasets: [
        {
          type: 'bar',
          label: 'Scans by Type',
          data: [stats.byType.url, stats.byType.qr, stats.byType.email],
          backgroundColor: ['rgba(69,176,255,0.7)', 'rgba(61,255,147,0.7)', 'rgba(255,190,92,0.7)'],
          borderColor: ['#45b0ff', '#3dff93', '#ffbe5c'],
          borderWidth: 1,
          borderRadius: 8,
          yAxisID: 'y',
        },
        {
          type: 'line',
          label: 'Risk Count',
          data: [stats.byRisk.safe, stats.byRisk.suspicious + stats.byRisk.malicious, stats.byRisk.unknown],
          borderColor: '#ff5d7a',
          backgroundColor: 'rgba(255,93,122,0.15)',
          tension: 0.3,
          yAxisID: 'y',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#b8c7e0' } } },
      scales: {
        x: { ticks: { color: '#8ea2bf' }, grid: { color: 'rgba(120,160,220,0.1)' } },
        y: { beginAtZero: true, ticks: { color: '#8ea2bf', precision: 0 }, grid: { color: 'rgba(120,160,220,0.1)' } },
      },
    },
  });
}

function renderRecentScans(scans) {
  const container = document.getElementById('recent-scans');
  if (!container) return;

  if (!scans.length) {
    container.innerHTML = `<div class="empty-state"><strong>No scans yet</strong>Run a URL, QR, or email check to see your recent activity here.</div>`;
    return;
  }

  const recent = scans.slice(0, 6);
  container.innerHTML = `<div class="data-list">${recent.map((scan) => `
    <div class="data-item">
      <div class="data-item-main">
        <div class="data-item-title">${escDash(scan.target || '—')}</div>
        <div class="data-item-meta">${escDash(String(scan.type || '').toUpperCase())} • ${escDash(formatDateDash(scan.createdAt))}</div>
      </div>
      <div>${riskBadgeHtml(scan.riskLevel)}</div>
    </div>
  `).join('')}</div>`;
}

function renderHistoryList(scans) {
  const container = document.getElementById('history-list');
  if (!container) return;

  const typeFilter = document.getElementById('history-type-filter')?.value || 'all';
  const riskFilter = document.getElementById('history-risk-filter')?.value || 'all';

  const filtered = scans.filter((scan) => {
    const typeOk = typeFilter === 'all' || String(scan.type).toLowerCase() === typeFilter;
    const riskOk = riskFilter === 'all' || normalizeRisk(scan.riskLevel) === riskFilter;
    return typeOk && riskOk;
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state"><strong>No matching scans</strong>Try changing filters or run a new scan.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Type</th><th>Target</th><th>Risk</th><th>Date</th><th>Action</th></tr>
        </thead>
        <tbody>
          ${filtered.map((scan) => `
            <tr>
              <td>${escDash(String(scan.type || '').toUpperCase())}</td>
              <td style="max-width:320px;word-break:break-word;">${escDash(scan.target || '—')}</td>
              <td>${riskBadgeHtml(scan.riskLevel)}</td>
              <td>${escDash(formatDateDash(scan.createdAt))}</td>
              <td><button class="btn btn-ghost history-delete-btn" data-id="${escDash(scan._id)}" style="padding:0.45rem 0.7rem;font-size:0.8rem;border-color:rgba(255,93,122,0.35);color:#ff9aab;">Delete</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('.history-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      if (!id) return;
      if (!window.confirm('Delete this scan from your history?')) return;
      btn.disabled = true;
      try {
        await deleteHistoryItem(id);
        await initDashboardAndHistory();
      } catch (err) {
        window.alert(err.message || 'Failed to delete scan');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function initDashboardAndHistory() {
  const hasDashboard = !!document.getElementById('scan-activity-chart') || !!document.getElementById('recent-scans');
  const hasHistory = !!document.getElementById('history-list');
  if (!hasDashboard && !hasHistory) return;

  const token = typeof getAuthToken === 'function' ? getAuthToken() : localStorage.getItem('safeclick_token');
  if (!token) {
    if (hasHistory) {
      const container = document.getElementById('history-list');
      if (container) container.innerHTML = `<div class="empty-state"><strong>Authentication required</strong>Please <a href="./login.html" style="color:var(--accent-blue);">log in</a> to view your scan history.</div>`;
    }
    return;
  }

  try {
    const data = await fetchHistory();
    const scans = Array.isArray(data?.scans) ? data.scans : [];

    if (hasDashboard) {
      renderDashboardStats(scans);
      renderDashboardChart(scans);
      renderRecentScans(scans);
    }
    if (hasHistory) {
      renderHistoryList(scans);
    }
  } catch (err) {
    if (hasHistory) {
      const container = document.getElementById('history-list');
      if (container) container.innerHTML = `<div class="empty-state"><strong>Unable to load history</strong>${escDash(err.message || 'Request failed')}</div>`;
    }
    if (hasDashboard) {
      const recent = document.getElementById('recent-scans');
      if (recent) recent.innerHTML = `<div class="empty-state"><strong>Unable to load dashboard data</strong>${escDash(err.message || 'Request failed')}</div>`;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initDashboardAndHistory();

  const typeFilter = document.getElementById('history-type-filter');
  const riskFilter = document.getElementById('history-risk-filter');
  const refreshBtn = document.getElementById('history-refresh-btn');

  const rerender = () => initDashboardAndHistory();
  typeFilter?.addEventListener('change', rerender);
  riskFilter?.addEventListener('change', rerender);
  refreshBtn?.addEventListener('click', rerender);
});
