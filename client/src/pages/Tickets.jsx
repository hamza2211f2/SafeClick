import { useEffect, useState } from 'react';
import { Ticket, Plus } from '@phosphor-icons/react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Tickets() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ scanId: '', category: 'phishing', title: '', description: '' });
  const [statusFilter, setStatusFilter] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: '1', limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (['analyst','super_admin'].includes(user.role)) params.set('scope', 'all');
      const [t, s] = await Promise.all([api.get(`/tickets?${params}`), api.get('/scans?page=1&limit=20')]);
      setTickets(t.data.data || []);
      setScans(s.data.data || []);
    } catch (e) { setError(e.response?.data?.message || 'Failed to load tickets'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [statusFilter]); // eslint-disable-line

  const create = async (e) => { e.preventDefault(); setError(''); try { await api.post('/tickets', form); setForm({ scanId: '', category: 'phishing', title: '', description: '' }); await load(); } catch (e) { setError(e.response?.data?.message || 'Failed to create ticket'); } };
  const updateStatus = async (id, status) => { try { await api.patch(`/tickets/${id}`, { status }); await load(); } catch (e) { setError(e.response?.data?.message || 'Update failed'); } };
  const canManage = ['analyst','super_admin'].includes(user.role);
  const statusPill = (s) => s==='resolved' ? 'sc-pill-safe' : s==='investigating' ? 'sc-pill-warn' : s==='rejected' ? 'sc-pill-neutral' : 'sc-pill-danger';

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-mono text-[#f59e0b] uppercase tracking-widest mb-2">Incident Response</p><h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Incident Tickets</h1><p className="text-[#94a3b8] mt-2">Report suspicious scans, track investigations, and resolve incidents.</p></div>
      <form onSubmit={create} className="sc-surface rounded-2xl p-6 grid md:grid-cols-2 gap-4">
        <label className="md:col-span-2"><span className="text-sm text-[#94a3b8]">Related scan</span><select className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.scanId} onChange={e=>setForm({...form, scanId:e.target.value})} required><option value="">Select a scan</option>{scans.map(s => <option key={s._id} value={s._id}>{s.type} • {s.target?.slice(0,60)} • {s.verdict}</option>)}</select></label>
        <label><span className="text-sm text-[#94a3b8]">Category</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.category} onChange={e=>setForm({...form, category:e.target.value})} required /></label>
        <label><span className="text-sm text-[#94a3b8]">Title</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.title} onChange={e=>setForm({...form, title:e.target.value})} required /></label>
        <label className="md:col-span-2"><span className="text-sm text-[#94a3b8]">Description</span><textarea className="mt-2 w-full px-4 py-3 rounded-xl sc-input" rows={3} value={form.description} onChange={e=>setForm({...form, description:e.target.value})} /></label>
        <div className="md:col-span-2"><button className="px-5 py-3 rounded-xl sc-btn-primary inline-flex items-center gap-2"><Plus size={18}/>Create ticket</button></div>
      </form>
      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171]" role="alert">{error}</div>}
      <div className="sc-surface rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[rgba(56,189,248,0.12)] flex flex-wrap gap-3 items-center justify-between"><div className="flex items-center gap-2 font-medium"><Ticket size={18} className="text-[#38bdf8]"/> Tickets</div><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg sc-input text-sm"><option value="">All statuses</option><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></select></div>
        {loading ? <p className="p-4 text-[#94a3b8]">Loading…</p> : tickets.length === 0 ? <p className="p-4 text-[#94a3b8]">No tickets found.</p> : (
          <div className="divide-y divide-[rgba(56,189,248,0.08)]">{tickets.map(t => (
            <div key={t._id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start gap-4 justify-between hover:bg-[rgba(56,189,248,0.02)] sc-transition">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-[#f8fafc] text-base leading-snug break-words">{t.title}</p>
                  <span className={`sc-pill ${statusPill(t.status)} font-mono text-[10px] uppercase`}>{t.status}</span>
                  <span className="sc-pill sc-pill-neutral font-mono text-[10px]">{t.category}</span>
                </div>
                <p className="text-sm text-[#cbd5e1]"><span className="text-[#94a3b8]">Target:</span> <span className="font-mono text-[#e2e8f0] break-all">{t.scan?.target || '—'}</span></p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#94a3b8]">
                  <span><span className="text-[#64748b]">Reporter:</span> <span className="text-[#cbd5e1]">{t.reportedBy?.name || 'Unknown'}</span>{t.reportedBy?.email ? <span className="text-[#94a3b8]"> ({t.reportedBy.email})</span> : null}</span>
                  <span><span className="text-[#64748b]">Created:</span> <span className="text-[#cbd5e1] font-mono">{t.createdAt ? new Date(t.createdAt).toLocaleString() : '—'}</span></span>
                </div>
              </div>
              {canManage && <div className="flex gap-2 shrink-0 self-start lg:self-center"><button onClick={()=>updateStatus(t._id,'investigating')} className="px-3 py-2 rounded-lg border border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.1)] text-[#fbbf24] text-xs font-medium sc-transition hover:bg-[rgba(245,158,11,0.18)]">Investigate</button><button onClick={()=>updateStatus(t._id,'resolved')} className="px-3 py-2 rounded-lg border border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.1)] text-[#34d399] text-xs font-medium sc-transition hover:bg-[rgba(16,185,129,0.18)]">Resolve</button></div>}
            </div>
          ))}</div>
        )}
      </div>
    </div>
  );
}
