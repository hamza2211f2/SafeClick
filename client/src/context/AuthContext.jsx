import { createContext, useContext, useEffect, useState } from 'react';
import api, { setAccessToken, getAccessToken } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const boot = async () => {
      const token = getAccessToken();
      if (!token) { setLoading(false); return; }
      try {
        const res = await api.get('/auth/me');
        setUser(res.data.user);
        connectSocket({ userId: res.data.user.id, role: res.data.user.role });
      } catch {
        setAccessToken(null);
        setUser(null);
      } finally { setLoading(false); }
    };
    boot();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const token = res.data.accessToken || res.data.token;
    setAccessToken(token);
    setUser(res.data.user);
    connectSocket({ userId: res.data.user.id, role: res.data.user.role });
    return res.data;
  };

  const register = async (name, email, password) => {
    const res = await api.post('/auth/register', { name, email, password });
    const token = res.data.accessToken || res.data.token;
    setAccessToken(token);
    setUser(res.data.user);
    connectSocket({ userId: res.data.user.id, role: res.data.user.role });
    return res.data;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    setAccessToken(null);
    setUser(null);
    disconnectSocket();
  };

  return <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
