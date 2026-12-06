import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import Login from '../pages/Login';

const loginMock = vi.fn();
const authState = { user: null, loading: false, login: (...args) => loginMock(...args) };

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

describe('Login page', () => {
  beforeEach(() => {
    loginMock.mockReset();
    authState.user = null;
  });

  test('renders login form fields and submit action', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /create one/i })).toHaveAttribute('href', '/register');
  });

  test('shows validation/auth feedback when login fails', async () => {
    loginMock.mockRejectedValueOnce({ response: { data: { message: 'Invalid email or password' } } });
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'user@safeclick.io');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass1!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(loginMock).toHaveBeenCalledWith('user@safeclick.io', 'WrongPass1!');
  });
});
