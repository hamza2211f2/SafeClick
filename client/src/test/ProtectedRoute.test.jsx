import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ProtectedRoute from '../components/ProtectedRoute';

const authState = { user: null, loading: false };
vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

function renderRoutes(initialPath = '/private', allowedRoles) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
        <Route
          path="/private"
          element={
            <ProtectedRoute allowedRoles={allowedRoles}>
              <div>Private Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
  });

  test('redirects unauthenticated user to login', () => {
    renderRoutes('/private');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Private Content')).not.toBeInTheDocument();
  });

  test('redirects unauthorized role to dashboard', () => {
    authState.user = { id: 'u1', role: 'user', name: 'User' };
    renderRoutes('/private', ['super_admin']);
    expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
  });

  test('renders protected content for allowed role', () => {
    authState.user = { id: 'a1', role: 'super_admin', name: 'Admin' };
    renderRoutes('/private', ['super_admin']);
    expect(screen.getByText('Private Content')).toBeInTheDocument();
  });
});
