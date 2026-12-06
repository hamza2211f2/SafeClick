import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import Home from '../pages/Home';

const authState = { user: null, loading: false };
vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

describe('Home page', () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
  });

  test('renders hero heading and primary CTA', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    expect(screen.getByText(/Guard every/i)).toBeInTheDocument();
    expect(screen.getByText(/cyber precision/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /start scanning/i })[0]).toHaveAttribute('href', '/scanner');
    expect(screen.getAllByRole('link', { name: /sign in/i }).length).toBeGreaterThan(0);
  });

  test('shows dashboard CTA for authenticated user', () => {
    authState.user = { id: 'u1', name: 'User', role: 'user' };
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /open dashboard/i })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByRole('link', { name: /^sign in$/i })).not.toBeInTheDocument();
  });
});
