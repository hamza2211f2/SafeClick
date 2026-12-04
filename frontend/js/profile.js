// SafeClick profile page logic.
// Displays user details and wires profile/password update forms.

function formatProfileDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function setProfileMessage(elementId, message, type = 'error') {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.className = `auth-message ${type}`;
  el.style.display = 'block';
}

function clearProfileMessage(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = '';
  el.className = 'auth-message';
  el.style.display = 'none';
}

function renderProfileDetails(user) {
  const nameEl = document.getElementById('profile-display-name');
  const emailEl = document.getElementById('profile-display-email');
  const roleEl = document.getElementById('profile-display-role');
  const createdEl = document.getElementById('profile-display-created');
  const nameInput = document.getElementById('profile-name');

  if (nameEl) nameEl.textContent = user?.name || '—';
  if (emailEl) emailEl.textContent = user?.email || '—';
  if (roleEl) {
    const role = (user?.role || 'unknown').toLowerCase();
    const badgeClass = role === 'admin' ? 'badge-safe' : 'badge-unknown';
    roleEl.innerHTML = `<span class="badge ${badgeClass}">${role}</span>`;
  }
  if (createdEl) createdEl.textContent = formatProfileDate(user?.createdAt);
  if (nameInput && user?.name) nameInput.value = user.name;
}

async function initProfilePage() {
  const profileForm = document.getElementById('profile-update-form');
  const passwordForm = document.getElementById('password-update-form');
  if (!profileForm && !passwordForm) return;

  let user = getStoredUser();
  if (getAuthToken()) {
    try {
      if (typeof refreshCurrentUser === 'function') {
        const refreshed = await refreshCurrentUser();
        if (refreshed) user = refreshed;
      }
    } catch {
      // Fall back to stored user; auth.js handles session clearing on 401.
    }
  }

  if (!user || !getAuthToken()) {
    window.location.href = './login.html';
    return;
  }

  renderProfileDetails(user);
  if (typeof updateNavbar === 'function') updateNavbar(user);
  if (typeof renderDashboardWelcome === 'function') renderDashboardWelcome(user);

  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearProfileMessage('profile-update-message');

    const name = document.getElementById('profile-name')?.value.trim() || '';
    if (!name) {
      setProfileMessage('profile-update-message', 'Name is required.', 'error');
      return;
    }
    if (name.length < 2 || name.length > 100) {
      setProfileMessage('profile-update-message', 'Name must be between 2 and 100 characters.', 'error');
      return;
    }

    const submitBtn = profileForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name }),
      });
      const updatedUser = data.user || { ...user, name };
      setStoredUser(updatedUser);
      renderProfileDetails(updatedUser);
      if (typeof updateNavbar === 'function') updateNavbar(updatedUser);
      if (typeof renderDashboardWelcome === 'function') renderDashboardWelcome(updatedUser);
      setProfileMessage('profile-update-message', data.message || 'Profile updated successfully.', 'success');
    } catch (err) {
      setProfileMessage('profile-update-message', err.message || 'Failed to update profile.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  passwordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearProfileMessage('password-update-message');

    const currentPassword = document.getElementById('current-password')?.value || '';
    const newPassword = document.getElementById('new-password')?.value || '';
    const confirmNewPassword = document.getElementById('confirm-new-password')?.value || '';

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setProfileMessage('password-update-message', 'All password fields are required.', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setProfileMessage('password-update-message', 'New password and confirmation do not match.', 'error');
      return;
    }

    const submitBtn = passwordForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = await apiRequest('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      passwordForm.reset();
      // Keep the name field populated after password form reset is not needed; it's a different form.
      const currentUser = getStoredUser();
      if (currentUser?.name) {
        const nameInput = document.getElementById('profile-name');
        if (nameInput) nameInput.value = currentUser.name;
      }
      setProfileMessage('password-update-message', data.message || 'Password updated successfully.', 'success');
    } catch (err) {
      setProfileMessage('password-update-message', err.message || 'Failed to update password.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initProfilePage();
});
