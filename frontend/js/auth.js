// SafeClick authentication and admin client logic.
// Handles token storage, auth API calls, navbar state, form wiring, and admin dashboard data.

const AUTH_TOKEN_KEY = 'safeclick_token';
const AUTH_USER_KEY = 'safeclick_user';
const API_BASE = '/api';

function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

function setAuthToken(token) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStoredUser(user) {
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

function clearStoredUser() {
  localStorage.removeItem(AUTH_USER_KEY);
}

function clearAuthSession() {
  clearAuthToken();
  clearStoredUser();
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    ...(options.headers || {}),
  };

  const hasBody = options.body !== undefined;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (hasBody && !isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message = (data && (data.message || data.error)) || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

function showAuthMessage(target, message, type = 'error') {
  if (!target) return;
  target.textContent = message;
  target.className = `auth-message ${type}`;
  target.style.display = 'block';
}

function clearAuthMessage(target) {
  if (!target) return;
  target.textContent = '';
  target.className = 'auth-message';
  target.style.display = 'none';
}

function getOrCreateAuthMessage(form) {
  let el = form.querySelector('.auth-message');
  if (!el) {
    el = document.createElement('div');
    el.className = 'auth-message';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.display = 'none';
    form.appendChild(el);
  }
  return el;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCurrentPage() {
  const path = window.location.pathname;
  const page = path.substring(path.lastIndexOf('/') + 1);
  return page || 'index.html';
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  const first = parts[0][0] || '';
  const second = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + second).toUpperCase() || 'U';
}

function updateNavbar(user) {
  const navLinks = document.querySelectorAll('.nav-links');
  const current = getCurrentPage();

  navLinks.forEach((nav) => {
    nav.innerHTML = '';

    const links = [
      { href: './url-scanner.html', label: 'URL Scanner' },
      { href: './qr-scanner.html', label: 'QR Scanner' },
      { href: './email-checker.html', label: 'Email Checker' },
    ];

    if (user) {
      links.push({ href: './dashboard.html', label: 'Dashboard' });
      links.push({ href: './history.html', label: 'History' });
      if (user.role === 'admin') {
        links.push({ href: './admin.html', label: 'Admin' });
      }
    }

    links.forEach((item) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = item.href;
      a.textContent = item.label;
      if (current === item.href.replace('./', '')) {
        a.classList.add('active');
      }
      li.appendChild(a);
      nav.appendChild(li);
    });

    if (user) {
      const profileLi = document.createElement('li');
      const profileA = document.createElement('a');
      profileA.href = './profile.html';
      profileA.className = 'nav-profile-link';
      if (current === 'profile.html') profileA.classList.add('active');
      profileA.setAttribute('aria-label', 'Open profile');

      const avatar = document.createElement('span');
      avatar.className = 'nav-avatar';
      avatar.textContent = getInitials(user.name);

      const name = document.createElement('span');
      name.className = 'nav-user-name';
      name.textContent = user.name || 'Profile';

      profileA.appendChild(avatar);
      profileA.appendChild(name);
      profileLi.appendChild(profileA);
      nav.appendChild(profileLi);

      const logoutLi = document.createElement('li');
      const logoutBtn = document.createElement('a');
      logoutBtn.href = '#';
      logoutBtn.className = 'nav-cta nav-cta-login';
      logoutBtn.textContent = 'Logout';
      logoutBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        await handleLogout();
      });
      logoutLi.appendChild(logoutBtn);
      nav.appendChild(logoutLi);
    } else {
      const loginLi = document.createElement('li');
      const loginA = document.createElement('a');
      loginA.href = './login.html';
      loginA.className = 'nav-cta nav-cta-login';
      loginA.textContent = 'Login';
      if (current === 'login.html') loginA.classList.add('active');
      loginLi.appendChild(loginA);
      nav.appendChild(loginLi);

      const registerLi = document.createElement('li');
      const registerA = document.createElement('a');
      registerA.href = './register.html';
      registerA.className = 'nav-cta nav-cta-register';
      registerA.textContent = 'Register';
      if (current === 'register.html') registerA.classList.add('active');
      registerLi.appendChild(registerA);
      nav.appendChild(registerLi);
    }
  });
}

async function handleLogout() {
  try {
    if (getAuthToken()) {
      await apiRequest('/auth/logout', { method: 'POST' });
    }
  } catch {
    // Ignore API logout errors; clear local session anyway.
  } finally {
    clearAuthSession();
    updateNavbar(null);
    window.location.href = './login.html';
  }
}

async function refreshCurrentUser() {
  const token = getAuthToken();
  if (!token) {
    clearStoredUser();
    return null;
  }

  try {
    const data = await apiRequest('/auth/me');
    if (data && data.user) {
      setStoredUser(data.user);
      return data.user;
    }
  } catch (error) {
    if (error && error.status === 401) {
      clearAuthSession();
      return null;
    }
    // Network/server error: keep stored user for UI continuity.
    return getStoredUser();
  }
  return null;
}

function wireLoginForm() {
  const form = document.getElementById('login-form');
  if (!form) return;

  const messageEl = getOrCreateAuthMessage(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthMessage(messageEl);

    const email = document.getElementById('email')?.value.trim() || '';
    const password = document.getElementById('password')?.value || '';

    if (!email || !password) {
      showAuthMessage(messageEl, 'Email and password are required.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(data.token);
      setStoredUser(data.user);
      showAuthMessage(messageEl, 'Login successful. Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = './dashboard.html';
      }, 600);
    } catch (err) {
      showAuthMessage(messageEl, err.message || 'Login failed.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function wireRegisterForm() {
  const form = document.getElementById('register-form');
  if (!form) return;

  const messageEl = getOrCreateAuthMessage(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthMessage(messageEl);

    const name = document.getElementById('name')?.value.trim() || '';
    const email = document.getElementById('email')?.value.trim() || '';
    const password = document.getElementById('password')?.value || '';

    if (!name || !email || !password) {
      showAuthMessage(messageEl, 'Name, email, and password are required.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      setAuthToken(data.token);
      setStoredUser(data.user);
      showAuthMessage(messageEl, 'Registration successful. Redirecting to dashboard...', 'success');
      setTimeout(() => {
        window.location.href = './dashboard.html';
      }, 700);
    } catch (err) {
      showAuthMessage(messageEl, err.message || 'Registration failed.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function formatDate(value) {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value || '');
  }
}

function riskBadgeClass(level) {
  const normalized = String(level || 'unknown').toLowerCase();
  if (normalized === 'safe' || normalized === 'low') return 'badge-safe';
  if (normalized === 'medium' || normalized === 'suspicious') return 'badge-suspicious';
  if (normalized === 'high' || normalized === 'critical' || normalized === 'malicious') return 'badge-malicious';
  return 'badge-unknown';
}

async function loadAdminDashboard() {
  const statsChart = document.getElementById('admin-stats-chart');
  const adminPanels = document.getElementById('admin-panels');
  if (!statsChart && !adminPanels) return;

  const user = getStoredUser();
  if (!user || user.role !== 'admin') {
    if (adminPanels) {
      adminPanels.innerHTML = '<div class="empty-state"><strong>Access denied</strong>Admin privileges are required to view this page.</div>';
    }
    return;
  }

  try {
    const [statsData, usersData, suspiciousData] = await Promise.all([
      apiRequest('/admin/stats'),
      apiRequest('/admin/users'),
      apiRequest('/admin/suspicious'),
    ]);

    renderAdminStats(statsData.stats);
    renderAdminChart(statsData.stats);
    renderAdminPanels(usersData.users || [], suspiciousData.scans || []);
  } catch (err) {
    if (adminPanels) {
      adminPanels.innerHTML = `<div class="empty-state"><strong>Unable to load admin data</strong>${escapeHtml(err.message || 'Request failed')}</div>`;
    }
  }
}

function renderAdminStats(stats) {
  const statValues = document.querySelectorAll('.stat-grid .stat-card .stat-value');
  if (!stats || statValues.length < 4) return;
  statValues[0].textContent = String(stats.totalUsers ?? '0');
  statValues[1].textContent = String(stats.totalScans ?? '0');
  const flagged = (stats.scansByRisk?.high || 0) + (stats.scansByRisk?.critical || 0) + (stats.scansByRisk?.malicious || 0);
  statValues[2].textContent = String(flagged);
  statValues[3].textContent = 'Active';
  statValues[3].style.fontSize = '1.35rem';

  const metas = document.querySelectorAll('.stat-grid .stat-card .stat-meta');
  if (metas[0]) metas[0].textContent = 'Registered accounts';
  if (metas[1]) metas[1].textContent = 'All scan types';
  if (metas[2]) metas[2].textContent = 'High/critical/malicious risk';
  if (metas[3]) metas[3].textContent = 'Admin API connected';

  const summary = document.getElementById('admin-stats-summary');
  if (summary) {
    const type = stats.scansByType || {};
    const risk = stats.scansByRisk || {};
    const typeItems = [
      { label: 'URL', value: Number(type.url || 0), color: '#45b0ff' },
      { label: 'QR', value: Number(type.qr || 0), color: '#3dff93' },
      { label: 'Email', value: Number(type.email || 0), color: '#ffbe5c' },
    ];
    const riskItems = [
      { label: 'Safe', value: Number(risk.safe || 0), color: '#3dff93' },
      { label: 'Suspicious', value: Number((risk.suspicious || 0) + (risk.medium || 0) + (risk.low || 0)), color: '#ffbe5c' },
      { label: 'Malicious', value: Number((risk.malicious || 0) + (risk.high || 0) + (risk.critical || 0)), color: '#ff5d7a' },
      { label: 'Unknown', value: Number(risk.unknown || 0), color: '#8ea2bf' },
    ];
    const maxType = Math.max(1, ...typeItems.map(i => i.value));
    const maxRisk = Math.max(1, ...riskItems.map(i => i.value));

    const renderBars = (items, max) => items.map((item) => `
      <div style="display:grid;grid-template-columns:90px 1fr 42px;gap:0.6rem;align-items:center;margin-bottom:0.55rem;">
        <span style="font-size:0.82rem;color:var(--text-secondary);">${item.label}</span>
        <div style="height:10px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden;border:1px solid rgba(120,160,220,0.1);">
          <div style="height:100%;width:${Math.max(item.value > 0 ? 6 : 0, (item.value / max) * 100)}%;background:${item.color};border-radius:999px;"></div>
        </div>
        <span style="font-size:0.82rem;color:var(--text-primary);text-align:right;font-weight:600;">${item.value}</span>
      </div>
    `).join('');

    summary.innerHTML = `
      <div class="result-grid" style="margin-top:0.5rem;">
        <div class="result-item">
          <span class="label">Scans by Type</span>
          <div style="margin-top:0.65rem;">${renderBars(typeItems, maxType)}</div>
        </div>
        <div class="result-item">
          <span class="label">Risk Level Breakdown</span>
          <div style="margin-top:0.65rem;">${renderBars(riskItems, maxRisk)}</div>
        </div>
      </div>
    `;
  }
}

function renderAdminChart(stats) {
  const canvas = document.getElementById('admin-stats-chart');
  if (!canvas || typeof Chart === 'undefined' || !stats) return;

  const existing = Chart.getChart(canvas);
  if (existing) existing.destroy();

  const typeData = stats.scansByType || { url: 0, qr: 0, email: 0 };
  new Chart(canvas, {
    type: 'bar',
    data: {
      labels: ['URL', 'QR', 'Email'],
      datasets: [{
        label: 'Scans by Type',
        data: [typeData.url || 0, typeData.qr || 0, typeData.email || 0],
        backgroundColor: ['rgba(69,176,255,0.7)', 'rgba(61,255,147,0.7)', 'rgba(255,190,92,0.7)'],
        borderColor: ['#45b0ff', '#3dff93', '#ffbe5c'],
        borderWidth: 1,
        borderRadius: 8,
      }],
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

function renderAdminPanels(users, suspiciousScans) {
  const container = document.getElementById('admin-panels');
  if (!container) return;

  const userRows = users.map((u) => `
    <tr>
      <td>${escapeHtml(u.name || '')}</td>
      <td>${escapeHtml(u.email || '')}</td>
      <td><span class="badge ${u.role === 'admin' ? 'badge-safe' : 'badge-unknown'}">${escapeHtml(u.role || 'user')}</span></td>
      <td>${escapeHtml(formatDate(u.createdAt))}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-ghost" data-action="role" data-id="${escapeHtml(u._id)}" data-role="${u.role === 'admin' ? 'user' : 'admin'}" style="padding:0.45rem 0.7rem;font-size:0.8rem;">Make ${u.role === 'admin' ? 'User' : 'Admin'}</button>
        <button class="btn btn-ghost" data-action="delete" data-id="${escapeHtml(u._id)}" style="padding:0.45rem 0.7rem;font-size:0.8rem;border-color:rgba(255,93,122,0.35);color:#ff9aab;">Delete</button>
      </td>
    </tr>
  `).join('');

  const suspiciousRows = suspiciousScans.map((scan) => `
    <tr>
      <td>${escapeHtml(scan.type || '')}</td>
      <td style="max-width:260px;word-break:break-word;">${escapeHtml(scan.target || '')}</td>
      <td><span class="badge ${riskBadgeClass(scan.riskLevel)}">${escapeHtml(scan.riskLevel || 'unknown')}</span></td>
      <td>${escapeHtml(scan.user?.email || scan.user?.name || 'Guest/Unknown')}</td>
      <td>${escapeHtml(formatDate(scan.createdAt))}</td>
    </tr>
  `).join('');

  container.innerHTML = `
    <div class="admin-panel" style="grid-column:1/-1;">
      <div class="panel-title"><h3>User Management</h3><span class="panel-subtitle">${users.length} user(s)</span></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>${userRows || '<tr><td colspan="5" class="muted">No users found.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
    <div class="admin-panel" style="grid-column:1/-1;">
      <div class="panel-title"><h3>Suspicious Scans (High/Critical)</h3><span class="panel-subtitle">${suspiciousScans.length} recent</span></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Type</th><th>Target</th><th>Risk</th><th>User</th><th>Date</th></tr></thead>
          <tbody>${suspiciousRows || '<tr><td colspan="5" class="muted">No high/critical scans found.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll('button[data-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (!id) return;

      btn.disabled = true;
      try {
        if (action === 'delete') {
          if (!window.confirm('Delete this user and their scan history?')) return;
          await apiRequest(`/admin/users/${id}`, { method: 'DELETE' });
        } else if (action === 'role') {
          const role = btn.getAttribute('data-role');
          await apiRequest(`/admin/users/${id}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role }),
          });
        }
        await loadAdminDashboard();
      } catch (err) {
        window.alert(err.message || 'Admin action failed');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function renderDashboardWelcome(user) {
  const welcome = document.getElementById('dashboard-welcome');
  if (!welcome) return;

  if (!user) {
    welcome.style.display = 'none';
    return;
  }

  const nameEl = document.getElementById('welcome-name');
  const emailEl = document.getElementById('welcome-email');
  const roleEl = document.getElementById('welcome-role');

  if (nameEl) nameEl.textContent = `Welcome back, ${user.name || 'User'}`;
  if (emailEl) emailEl.textContent = user.email || '';
  if (roleEl) {
    const role = (user.role || 'user').toLowerCase();
    roleEl.textContent = role;
    roleEl.className = `role-badge ${role === 'admin' ? 'badge-safe' : 'badge-unknown'}`;
  }

  welcome.style.display = 'flex';
}

async function initAuthUI() {
  const stored = getStoredUser();
  updateNavbar(stored);
  renderDashboardWelcome(stored);

  const user = await refreshCurrentUser();
  updateNavbar(user);
  renderDashboardWelcome(user);

  wireLoginForm();
  wireRegisterForm();
  await loadAdminDashboard();
}

document.addEventListener('DOMContentLoaded', () => {
  initAuthUI();
});
