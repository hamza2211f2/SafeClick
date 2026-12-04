import { useEffect, useState } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { UsersThree, Scroll, ShieldCheck, Warning, ChartLineUp, Database, MagnifyingGlass } from '@phosphor-icons/react';
import api from '../services/api';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

const verdictPill = (v) => v === 'safe' ? 'sc-pill-safe' : v === 'suspicious' ? 'sc-pill-warn' : (v === 'malicious' || v === 'breached') ? 'sc-pill-danger' : 'sc-pill-neutral';
const tabs = ['System Overview', 'Global Scan History', 'User & Role Management', 'Security Audit Logs'];

export default function Admin() {
  const [tab, setTab] = useState(tabs[0]);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [scans, setScans] = useState([]);
  const [scanPg, setScanPg] = useState({ page: 1, pages: 1, total: 0 });
  const [scanFilters, setScanFilters] = useState({ type: '', verdict: '', search: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadBase = async () => {
    setLoading(true); setError('');
    try {
      const [s, u, a] = await Promise.all([api.get('/admin/stats'), api.get('/admin/users?page=1&limit=20'), api.get('/admin/audit-logs?page=1&limit=20')]);
      setStats(s.data.stats); setUsers(u.data.data || []); setLogs(a.data.data || []);
    } catch (e) { setError(e.response?.data?.message || 'Failed to load admin data'); }
    finally { setLoading(false); }
  };

  const loadScans = async (page = 1) => {
    try {
      const p = new URLSearchParams({ page: String(page), limit: '15' });
      if (scanFilters.type) p.set('type', scanFilters.type);
      if (scanFilters.verdict) p.set('verdict', scanFilters.verdict);
      if (scanFilters.search) p.set('search', scanFilters.search);
      const r = await api.get(`/admin/scans?${p.toString()}`);
      setScans(r.data.data || []);
      setScanPg(r.data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (e) { setError(e.response?.data?.message || 'Failed to load global scans'); }
  };

  useEffect(() => { loadBase(); }, []);
  useEffect(() => { if (tab === 'Global Scan History') loadScans(1); }, [tab]); // eslint-disable-line

  const updateUser = async (id, patch) => { try { await api.patch(`/admin/users/${id}`, patch); await loadBase(); } catch (e) { setError(e.response?.data?.message || 'User update failed'); } };
  const deleteUser = async (id) => { if (!confirm('Delete this user?')) return; try { await api.delete(`/admin/users/${id}`); await loadBase(); } catch (e) { setError(e.response?.data?.message || 'Delete failed'); } };

  const verdictData = stats?.scansByVerdict || {};
  const doughnut = { labels: ['Safe','Suspicious','Malicious','Breached','Unknown'], datasets: [{ data: [verdictData.safe||0,verdictData.suspicious||0,verdictData.malicious||0,verdictData.breached||0,verdictData.unknown||0], backgroundColor: ['#10b981','#f59e0b','#ef4444','#fb7185','#64748b'], borderColor: 'rgba(13,20,38,0.8)', borderWidth: 3 }] };
  const typeData = stats?.scansByType || {};
  const bar = { labels: ['URL','QR','Email'], datasets: [{ label: 'Scans', data: [typeData.url||0,typeData.qr||0,typeData.email||0], backgroundColor: ['#38bdf8','#38bdf8','#10b981'], borderRadius: 8 }] };
  const chartOpts = { plugins: { legend: { labels: { color: '#94a3b8', usePointStyle: true } } }, scales: { x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(56,189,248,0.08)' } }, y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(56,189,248,0.08)' }, beginAtZero: true } }, maintainAspectRatio: false };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Super Admin</p>
        <h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Admin Console</h1>
        <p className="text-[#94a3b8] mt-2">System analytics, global scan visibility, user management, and audit trails.</p>
      </div>
      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171] border-[rgba(239,68,68,0.25)]" role="alert">{error}</div>}

      <div className="sc-surface rounded-2xl p-2 flex flex-wrap gap-2">
        {tabs.map(t => <button key={t} onClick={()=>setTab(t)} className={`px-4 py-2.5 rounded-xl text-sm font-medium sc-transition ${tab===t ? 'bg-[rgba(56,189,248,0.14)] text-[#e6edf7] border border-[rgba(56,189,248,0.25)] shadow-[0_0_20px_rgba(14,165,233,0.08)]' : 'text-[#94a3b8] hover:text-[#e6edf7] hover:bg-[rgba(56,189,248,0.05)] border border-transparent'}`}>{t}</button>)}
      </div>

      {tab === 'System Overview' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[{l:'Users',v:stats?.totalUsers,i:UsersThree,c:'#38bdf8'},{l:'Scans',v:stats?.totalScans,i:Database,c:'#38bdf8'},{l:'Tickets',v:stats?.totalTickets,i:Warning,c:'#f59e0b'},{l:'Active watchlists',v:stats?.activeWatchlists,i:ChartLineUp,c:'#10b981'}].map(k=>{const I=k.i; return <div key={k.l} className="sc-surface sc-card-hover rounded-2xl p-5 relative overflow-hidden"><div className="absolute top-0 right-0 w-20 h-20" style={{background:`radial-gradient(circle at top right, ${k.c}22, transparent 70%)`}}></div><div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 border" style={{background:`${k.c}15`,borderColor:`${k.c}30`,color:k.c}}><I size={20} weight="duotone"/></div><p className="text-sm text-[#94a3b8]">{k.l}</p><p className="text-3xl font-mono font-semibold mt-1">{k.v ?? 0}</p></div>;})}
          </div>
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="sc-surface rounded-2xl p-6"><h2 className="font-semibold font-['Geist'] mb-4">Global verdict distribution</h2><div className="h-72 flex items-center justify-center"><Doughnut data={doughnut} options={{ plugins: { legend: { position:'bottom', labels:{ color:'#94a3b8', usePointStyle:true } } }, maintainAspectRatio:false }} /></div></div>
            <div className="sc-surface rounded-2xl p-6"><h2 className="font-semibold font-['Geist'] mb-4">Scan type volume</h2><div className="h-72"><Bar data={bar} options={chartOpts} /></div></div>
          </div>
        </div>
      )}

      {tab === 'Global Scan History' && (
        <div className="sc-surface rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-[rgba(56,189,248,0.12)] flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
            <div><h2 className="font-semibold font-['Geist'] flex items-center gap-2"><MagnifyingGlass size={18} className="text-[#38bdf8]"/>Global Scan History</h2><p className="text-xs text-[#94a3b8] mt-1">All user scans across the platform</p></div>
            <div className="flex flex-wrap gap-2">
              <input placeholder="Search target" value={scanFilters.search} onChange={e=>setScanFilters({...scanFilters,search:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm" />
              <select value={scanFilters.type} onChange={e=>setScanFilters({...scanFilters,type:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm"><option value="">All types</option><option value="url">URL</option><option value="qr">QR</option><option value="email">Email</option></select>
              <select value={scanFilters.verdict} onChange={e=>setScanFilters({...scanFilters,verdict:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm"><option value="">All verdicts</option><option value="safe">Safe</option><option value="suspicious">Suspicious</option><option value="malicious">Malicious</option><option value="breached">Breached</option><option value="unknown">Unknown</option></select>
              <button onClick={()=>loadScans(1)} className="px-4 py-2 rounded-lg sc-btn-primary text-sm">Apply</button>
            </div>
          </div>
          {scans.length === 0 ? <p className="p-6 text-[#94a3b8]">No scan records found.</p> : (
            <div className="overflow-auto"><table className="w-full text-sm"><thead className="bg-[rgba(56,189,248,0.04)] text-[#94a3b8] text-xs uppercase tracking-wider"><tr><th className="text-left p-4">User</th><th className="text-left p-4">Type</th><th className="text-left p-4">Target</th><th className="text-left p-4">Verdict</th><th className="text-left p-4">Risk</th><th className="text-left p-4">Date</th></tr></thead><tbody>
              {scans.map(s => <tr key={s._id} className="border-t border-[rgba(56,189,248,0.08)] hover:bg-[rgba(56,189,248,0.03)]"><td className="p-4"><p className="font-medium text-[#e6edf7]">{s.user?.name || 'Guest'}</p><p className="text-xs text-[#94a3b8] font-mono">{s.user?.email || '—'}</p></td><td className="p-4"><span className="sc-pill sc-pill-info font-mono text-[10px]">{s.type}</span></td><td className="p-4 font-mono text-xs break-all max-w-[300px]">{s.target}</td><td className="p-4"><span className={`sc-pill ${verdictPill(s.verdict)} font-mono text-[10px]`}>{s.verdict}</span></td><td className="p-4 font-mono">{s.riskScore}</td><td className="p-4 text-xs text-[#94a3b8] font-mono">{new Date(s.createdAt).toLocaleString()}</td></tr>)}
            </tbody></table></div>
          )}
          <div className="p-4 border-t border-[rgba(56,189,248,0.12)] flex items-center justify-between text-sm text-[#94a3b8]">
            <span className="font-mono text-xs">Total: {scanPg.total}</span>
            <div className="flex gap-2 items-center">
              <button disabled={scanPg.page <= 1} onClick={()=>loadScans(scanPg.page-1)} className="px-3 py-2 rounded-lg border border-[rgba(56,189,248,0.16)] disabled:opacity-40">Prev</button>
              <span className="px-2 py-2 font-mono text-xs">Page {scanPg.page} / {scanPg.pages}</span>
              <button disabled={scanPg.page >= scanPg.pages} onClick={()=>loadScans(scanPg.page+1)} className="px-3 py-2 rounded-lg border border-[rgba(56,189,248,0.16)] disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'User & Role Management' && (
        <div className="sc-surface rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-[rgba(56,189,248,0.12)]"><h2 className="font-semibold font-['Geist'] flex items-center gap-2"><UsersThree size={18} className="text-[#38bdf8]"/>User directory</h2></div>
          {loading ? <p className="p-6 text-[#94a3b8]">Loading…</p> : (
            <div className="overflow-auto"><table className="w-full text-sm"><thead className="bg-[rgba(56,189,248,0.04)] text-[#94a3b8] text-xs uppercase tracking-wider"><tr><th className="text-left p-4">Name</th><th className="text-left p-4">Email</th><th className="text-left p-4">Role</th><th className="text-left p-4">Status</th><th className="p-4">Actions</th></tr></thead><tbody>
              {users.map(u => <tr key={u._id} className="border-t border-[rgba(56,189,248,0.08)] hover:bg-[rgba(56,189,248,0.03)]"><td className="p-4 font-medium">{u.name}</td><td className="p-4 font-mono text-xs text-[#94a3b8]">{u.email}</td><td className="p-4"><select value={u.role} onChange={e=>updateUser(u._id,{role:e.target.value})} className="sc-input rounded-lg px-3 py-2 text-sm"><option value="user">user</option><option value="analyst">analyst</option><option value="super_admin">super_admin</option></select></td><td className="p-4"><button onClick={()=>updateUser(u._id,{isActive:!u.isActive})} className={`sc-pill ${u.isActive ? 'sc-pill-safe' : 'sc-pill-danger'} cursor-pointer`}>{u.isActive ? 'Active' : 'Disabled'}</button></td><td className="p-4 text-right"><button onClick={()=>deleteUser(u._id)} className="px-3 py-2 rounded-lg border border-[rgba(239,68,68,0.3)] text-xs text-[#f87171] hover:bg-[rgba(239,68,68,0.1)] sc-transition">Delete</button></td></tr>)}
            </tbody></table></div>
          )}
        </div>
      )}

      {tab === 'Security Audit Logs' && (
        <div className="sc-surface rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-[rgba(56,189,248,0.12)]"><h2 className="font-semibold font-['Geist'] flex items-center gap-2"><Scroll size={18} className="text-[#38bdf8]"/>Security audit logs</h2></div>
          {loading ? <p className="p-6 text-[#94a3b8]">Loading…</p> : logs.length===0 ? <p className="p-6 text-[#94a3b8]">No audit logs.</p> : (
            <div className="divide-y divide-[rgba(56,189,248,0.08)]">{logs.map(l => <div key={l._id} className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-[rgba(56,189,248,0.02)] sc-transition"><div className="flex items-start gap-3"><div className="w-2 h-2 rounded-full bg-[#38bdf8] mt-2 shadow-[0_0_8px_rgba(56,189,248,0.6)]"></div><div><p className="font-medium text-[#e6edf7] font-mono text-sm">{l.action}</p><p className="text-[#94a3b8] text-xs mt-0.5">{l.actor?.email || 'system'} • {l.targetEntity} {l.targetId}</p></div></div><span className="text-xs text-[#94a3b8] font-mono">{new Date(l.createdAt).toLocaleString()}</span></div>)}</div>
          )}
        </div>
      )}
    </div>
  );
}
