import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Bell, List, X, SignOut, Gauge, MagnifyingGlass, QrCode, EnvelopeSimple, Eye, Ticket, ShieldStar, UsersThree, Pulse } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { getSocket, connectSocket } from '../services/socket';
import BrandMark from './BrandMark';

const navItemClass = ({ isActive }) => `flex items-center gap-2 px-3 py-2 rounded-lg text-sm sc-transition ${isActive ? 'bg-[rgba(56,189,248,0.1)] text-[#e6edf7] border border-[rgba(56,189,248,0.25)] shadow-[0_0_20px_rgba(14,165,233,0.15)]' : 'text-[#94a3b8] hover:text-[#e6edf7] hover:bg-[rgba(56,189,248,0.05)]'}`;
const roleLabel = (role) => ({ super_admin: 'SUPER ADMIN', analyst: 'ANALYST', user: 'USER' }[role] || 'USER');
const roleClass = (role) => role === 'super_admin' ? 'text-[#f87171] bg-[rgba(239,68,68,0.12)] border-[rgba(239,68,68,0.25)]' : role === 'analyst' ? 'text-[#7dd3fc] bg-[rgba(56,189,248,0.12)] border-[rgba(56,189,248,0.25)]' : 'text-[#cbd5e1] bg-[rgba(168,162,158,0.1)] border-[rgba(168,162,158,0.2)]';

function ScrollProgress() {
  const [w, setW] = useState(0);
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        setW(h > 0 ? (window.scrollY / h) * 100 : 0);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return <div className="sc-scroll-progress" style={{ width: `${w}%` }} />;
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    connectSocket({ userId: user.id, role: user.role });
    api.get('/notifications?limit=10').then(r => { setNotifs(r.data.data || []); setUnread(r.data.unreadCount || 0); }).catch(() => {});
    const s = getSocket();
    if (!s) return;
    const onNew = (n) => { setNotifs(prev => [n, ...prev].slice(0, 10)); setUnread(u => u + 1); };
    s.on('notification:new', onNew);
    s.on('watchlist:alert', onNew);
    s.on('ticket:updated', (p) => onNew({ id: p.ticketId + Date.now(), title: 'Ticket updated', message: `Ticket status: ${p.status}`, type: 'info', createdAt: new Date().toISOString() }));
    return () => { s.off('notification:new', onNew); s.off('watchlist:alert', onNew); };
  }, [user]);

  const markAllRead = async () => { try { await api.patch('/notifications/read-all'); setUnread(0); setNotifs(n => n.map(x => ({...x, isRead: true}))); } catch {} };
  const doLogout = async () => { await logout(); navigate('/'); };

  const links = user ? [
    { to: '/dashboard', label: 'Dashboard', icon: Gauge },
    { to: '/scanner', label: 'URL Scanner', icon: MagnifyingGlass },
    { to: '/qr-scanner', label: 'QR Scanner', icon: QrCode },
    { to: '/breach-checker', label: 'Breach Checker', icon: EnvelopeSimple },
    { to: '/watchlist', label: 'Watchlist', icon: Eye },
    { to: '/tickets', label: 'Tickets', icon: Ticket },
    ...((user.role === 'analyst' || user.role === 'super_admin') ? [{ to: '/analyst', label: 'Analyst', icon: ShieldStar }] : []),
    ...(user.role === 'super_admin' ? [{ to: '/admin', label: 'Admin', icon: UsersThree }] : []),
  ] : [];

  return (
    <div className="min-h-screen text-[#e6edf7]">
      <ScrollProgress />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 sc-surface px-3 py-2 rounded-lg z-50">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-[rgba(56,189,248,0.12)] bg-[rgba(7,12,24,0.76)] backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 font-semibold text-lg group" aria-label="SafeClick home">
            <div className="relative">
              <div className="absolute inset-0 bg-red-600/20 blur-lg rounded-full group-hover:bg-red-500/30 sc-transition"></div>
              <BrandMark className="relative w-8 h-8" />
            </div>
            <div className="leading-none">
              <span className="font-['Geist'] tracking-tight block">SafeClick</span>
              <span className="hidden sm:block text-[9px] font-mono tracking-[0.2em] text-[#38bdf8]/80 mt-0.5">CYBER COMMAND</span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {user ? (
              <>
                <span className={`hidden sm:inline-flex px-2.5 py-1 rounded-full text-[10px] font-mono tracking-wider border ${roleClass(user.role)}`}>{roleLabel(user.role)}</span>
                <div className="relative">
                  <button aria-label="Notifications" className="relative p-2.5 rounded-lg border border-[rgba(56,189,248,0.14)] bg-[rgba(11,18,36,0.6)] sc-transition hover:border-[rgba(56,189,248,0.35)] hover:shadow-[0_0_20px_rgba(14,165,233,0.2)]" onClick={() => setNotifOpen(v => !v)}>
                    <Bell size={20} className="text-[#94a3b8]" />
                    {unread > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#ef4444] text-white text-[10px] font-bold flex items-center justify-center shadow-[0_0_12px_rgba(239,68,68,0.6)]">{unread}</span>}
                  </button>
                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[90vw] sc-surface rounded-xl p-3 shadow-2xl z-50">
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-[rgba(56,189,248,0.12)]">
                        <span className="font-medium text-sm flex items-center gap-2"><Pulse size={16} className="text-[#38bdf8]"/>Notifications</span>
                        <button className="text-xs text-[#38bdf8] hover:text-[#7dd3fc]" onClick={markAllRead}>Mark all read</button>
                      </div>
                      <div className="space-y-2 max-h-80 overflow-auto">
                        {notifs.length === 0 && <p className="text-sm text-[#94a3b8] py-4 text-center">No notifications yet.</p>}
                        {notifs.map((n, i) => (
                          <div key={n.id || i} className={`p-3 rounded-lg border ${n.isRead ? 'border-[rgba(56,189,248,0.08)] bg-[rgba(15,23,42,0.4)]' : 'border-[rgba(56,189,248,0.25)] bg-[rgba(56,189,248,0.06)]'}`}>
                            <p className="text-sm font-medium text-[#e6edf7]">{n.title}</p>
                            <p className="text-xs text-[#94a3b8] mt-0.5">{n.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <button className="lg:hidden p-2.5 rounded-lg border border-[rgba(56,189,248,0.14)] bg-[rgba(11,18,36,0.6)]" onClick={() => setOpen(v=>!v)} aria-label="Toggle menu">{open ? <X size={20}/> : <List size={20}/>}</button>
                <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[rgba(56,189,248,0.12)]">
                  <div className="text-right hidden md:block"><p className="text-xs font-medium text-[#e6edf7]">{user.name}</p><p className="text-[10px] text-[#94a3b8] font-mono">{user.email}</p></div>
                  <button onClick={doLogout} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[rgba(56,189,248,0.14)] bg-[rgba(11,18,36,0.6)] text-sm text-[#94a3b8] sc-transition hover:text-[#e6edf7] hover:border-[rgba(239,68,68,0.3)] hover:bg-[rgba(239,68,68,0.08)]"><SignOut size={18}/> <span className="hidden md:inline">Logout</span></button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="px-3 py-2 text-sm text-[#94a3b8] hover:text-[#e6edf7] sc-transition">Log in</Link>
                <Link to="/register" className="px-4 py-2 rounded-lg sc-btn-primary text-sm">Get started</Link>
              </div>
            )}
          </div>
        </div>

        {user && (
          <nav className={`${open ? 'block' : 'hidden'} lg:block border-t border-[rgba(56,189,248,0.1)] lg:border-t-0 bg-[rgba(7,12,24,0.95)] lg:bg-transparent`}>
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 lg:py-0 lg:pb-3 flex flex-col lg:flex-row lg:items-center gap-1 lg:gap-1 overflow-x-auto">
              {links.map(l => { const Icon = l.icon; return <NavLink key={l.to} to={l.to} className={navItemClass} onClick={()=>setOpen(false)}><Icon size={18}/>{l.label}</NavLink>; })}
              <button onClick={doLogout} className="sm:hidden flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-[#94a3b8] hover:text-white"><SignOut size={18}/> Logout</button>
            </div>
          </nav>
        )}
      </header>
      <main id="main" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">{children}</main>
    </div>
  );
}
