import { useEffect, useMemo, useState } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Filler } from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { ShieldCheck, Warning, ClockCounterClockwise, Users, TrendUp, Pulse } from '@phosphor-icons/react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Filler);

const verdictPill = (v) => v === 'safe' ? 'sc-pill-safe' : v === 'suspicious' ? 'sc-pill-warn' : (v === 'malicious' || v === 'breached') ? 'sc-pill-danger' : 'sc-pill-neutral';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [scans, setScans] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ type: '', verdict: '', search: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (page = 1) => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (filters.type) params.set('type', filters.type);
      if (filters.verdict) params.set('verdict', filters.verdict);
      if (filters.search) params.set('search', filters.search);
      const [scanRes, adminRes] = await Promise.all([
        api.get(`/scans?${params.toString()}`),
        user.role === 'super_admin' ? api.get('/admin/stats').catch(()=>null) : Promise.resolve(null),
      ]);
      setScans(scanRes.data.data || []);
      setPagination(scanRes.data.pagination || { page: 1, pages: 1, total: 0 });
      if (adminRes?.data?.stats) setStats(adminRes.data.stats);
      else {
        const counts = { safe:0,suspicious:0,malicious:0,breached:0,unknown:0 };
        for (const s of (scanRes.data.data||[])) counts[s.verdict] = (counts[s.verdict]||0)+1;
        setStats({ scansByVerdict: counts, scansByType: { url:0,qr:0,email:0 }, totalScans: scanRes.data.pagination?.total || 0, totalUsers: 0, openTickets: 0, activeWatchlists: 0 });
      }
    } catch (e) { setError(e.response?.data?.message || 'Failed to load dashboard'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(1); }, []); // eslint-disable-line

  const verdictData = stats?.scansByVerdict || {};
  const doughnut = {
    labels: ['Safe', 'Suspicious', 'Malicious', 'Breached', 'Unknown'],
    datasets: [{ data: [verdictData.safe||0, verdictData.suspicious||0, verdictData.malicious||0, verdictData.breached||0, verdictData.unknown||0], backgroundColor: ['#10b981','#f59e0b','#ef4444','#fb7185','#64748b'], borderColor: 'rgba(13,20,38,0.8)', borderWidth: 3, hoverOffset: 6 }]
  };

  const activity = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate()-i); days.push(d.toISOString().slice(0,10)); }
    const counts = Object.fromEntries(days.map(d => [d, 0]));
    for (const s of scans) { const k = new Date(s.createdAt).toISOString().slice(0,10); if (counts[k] !== undefined) counts[k]++; }
    return { labels: days.map(d => d.slice(5)), values: days.map(d => counts[d]) };
  }, [scans]);

  const lineData = {
    labels: activity.labels,
    datasets: [{
      label: 'Scans', data: activity.values, fill: true, tension: 0.4,
      borderColor: '#38bdf8', pointBackgroundColor: '#38bdf8', pointBorderColor: '#0b1224', pointRadius: 4,
      backgroundColor: (ctx) => { const g = ctx.chart.ctx.createLinearGradient(0,0,0,240); g.addColorStop(0,'rgba(56,189,248,0.35)'); g.addColorStop(1,'rgba(56,189,248,0.01)'); return g; }
    }]
  };
  const chartOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#94a3b8', usePointStyle: true } } }, scales: { x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(56,189,248,0.08)' } }, y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(56,189,248,0.08)' }, beginAtZero: true } } };

  const kpis = [
    { label: 'Total scans', value: stats?.totalScans ?? 0, icon: ShieldCheck, color: '#38bdf8', trend: '+Live' },
    { label: 'Open tickets', value: stats?.openTickets ?? '—', icon: Warning, color: '#f59e0b', trend: 'Triage' },
    { label: 'Active watchlists', value: stats?.activeWatchlists ?? '—', icon: ClockCounterClockwise, color: '#38bdf8', trend: 'Monitoring' },
    { label: 'Total users', value: stats?.totalUsers ?? '—', icon: Users, color: '#10b981', trend: 'RBAC' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Security Operations</p>
          <h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Command Dashboard</h1>
          <p className="text-[#94a3b8] mt-2">Welcome back, {user.name}. Monitor scan activity, threat trends, and recent results.</p>
        </div>
        <div className="sc-pill sc-pill-info font-mono"><span className="sc-live-dot" style={{width:6,height:6}}></span> LIVE FEED</div>
      </div>

      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171] border-[rgba(239,68,68,0.25)]" role="alert">{error}</div>}

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(k => { const Icon = k.icon; return (
          <div key={k.label} className="sc-surface sc-card-hover rounded-2xl p-5 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24" style={{ background: `radial-gradient(circle at top right, ${k.color}22, transparent 70%)` }}></div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center border" style={{ background: `${k.color}15`, borderColor: `${k.color}30`, color: k.color }}><Icon size={20} weight="duotone"/></div>
              <span className="text-[10px] font-mono text-[#94a3b8] flex items-center gap-1"><TrendUp size={12} style={{color:k.color}}/>{k.trend}</span>
            </div>
            <p className="text-sm text-[#94a3b8]">{k.label}</p>
            <p className="text-3xl font-semibold font-mono mt-1" style={{ color: '#e6edf7' }}>{k.value}</p>
          </div>
        ); })}
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 sc-surface rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-1 font-['Geist']">Verdict distribution</h2>
          <p className="text-xs text-[#94a3b8] mb-4">Threat classification breakdown</p>
          <div className="h-64 flex items-center justify-center"><Doughnut data={doughnut} options={{ plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', usePointStyle: true, padding: 12 } } }, maintainAspectRatio: false }} /></div>
        </div>
        <div className="lg:col-span-3 sc-surface rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-1 font-['Geist']">Scan activity</h2>
          <p className="text-xs text-[#94a3b8] mb-4">Recent scan volume (current page window)</p>
          <div className="h-64"><Line data={lineData} options={chartOpts} /></div>
        </div>
      </div>

      <div className="sc-surface rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[rgba(56,189,248,0.12)] flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
          <div><h2 className="font-semibold font-['Geist'] flex items-center gap-2"><Pulse size={18} className="text-[#38bdf8]"/>Scan history</h2><p className="text-xs text-[#94a3b8] mt-1">Server-side paginated records with filters</p></div>
          <div className="flex flex-wrap gap-2">
            <input placeholder="Search target" value={filters.search} onChange={e=>setFilters({...filters, search:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm w-full sm:w-auto" />
            <select value={filters.type} onChange={e=>setFilters({...filters, type:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm"><option value="">All types</option><option value="url">URL</option><option value="qr">QR</option><option value="email">Email</option></select>
            <select value={filters.verdict} onChange={e=>setFilters({...filters, verdict:e.target.value})} className="sc-input px-3 py-2 rounded-lg text-sm"><option value="">All verdicts</option><option value="safe">Safe</option><option value="suspicious">Suspicious</option><option value="malicious">Malicious</option><option value="breached">Breached</option><option value="unknown">Unknown</option></select>
            <button onClick={()=>load(1)} className="px-4 py-2 rounded-lg sc-btn-primary text-sm">Apply</button>
          </div>
        </div>
        {loading ? <p className="p-6 text-[#94a3b8]">Loading scan records…</p> : scans.length === 0 ? <p className="p-6 text-[#94a3b8]">No scans found.</p> : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-[rgba(56,189,248,0.04)] text-[#94a3b8] text-xs uppercase tracking-wider"><tr><th className="text-left p-4">Target</th><th className="text-left p-4">Type</th><th className="text-left p-4">Verdict</th><th className="text-left p-4">Risk</th><th className="text-left p-4">Date</th></tr></thead>
              <tbody>{scans.map(s => <tr key={s._id} className="border-t border-[rgba(56,189,248,0.08)] hover:bg-[rgba(56,189,248,0.03)] sc-transition"><td className="p-4 font-mono text-xs break-all max-w-[360px] text-[#e6edf7]">{s.target}</td><td className="p-4"><span className="sc-pill sc-pill-info font-mono text-[10px]">{s.type}</span></td><td className="p-4"><span className={`sc-pill ${verdictPill(s.verdict)} font-mono text-[10px]`}>{s.verdict}</span></td><td className="p-4 font-mono">{s.riskScore}</td><td className="p-4 text-[#94a3b8] text-xs font-mono">{new Date(s.createdAt).toLocaleString()}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        <div className="p-4 border-t border-[rgba(56,189,248,0.12)] flex items-center justify-between text-sm text-[#94a3b8]">
          <span className="font-mono text-xs">Total: {pagination.total}</span>
          <div className="flex gap-2 items-center">
            <button disabled={pagination.page <= 1} onClick={()=>load(pagination.page - 1)} className="px-3 py-2 rounded-lg border border-[rgba(56,189,248,0.16)] disabled:opacity-40 hover:bg-[rgba(56,189,248,0.05)] sc-transition">Prev</button>
            <span className="px-2 py-2 font-mono text-xs">Page {pagination.page} / {pagination.pages}</span>
            <button disabled={pagination.page >= pagination.pages} onClick={()=>load(pagination.page + 1)} className="px-3 py-2 rounded-lg border border-[rgba(56,189,248,0.16)] disabled:opacity-40 hover:bg-[rgba(56,189,248,0.05)] sc-transition">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
