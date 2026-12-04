import { useEffect, useState } from 'react';
import { ShieldStar, Plus } from '@phosphor-icons/react';
import api from '../services/api';

export default function Analyst() {
  const [indicators, setIndicators] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ pattern: '', indicatorType: 'domain', severity: 'medium', description: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [i, t] = await Promise.all([api.get('/indicators'), api.get('/tickets?page=1&limit=20&scope=all')]);
      setIndicators(i.data.data || []);
      setTickets(t.data.data || []);
    } catch (e) { setError(e.response?.data?.message || 'Failed to load analyst data'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const addIndicator = async (e) => { e.preventDefault(); setError(''); try { await api.post('/indicators', form); setForm({ pattern: '', indicatorType: 'domain', severity: 'medium', description: '' }); await load(); } catch (e) { setError(e.response?.data?.message || 'Failed to create indicator'); } };
  const updateTicket = async (id, status) => { try { await api.patch(`/tickets/${id}`, { status }); await load(); } catch (e) { setError(e.response?.data?.message || 'Failed to update ticket'); } };
  const sevPill = (s) => s==='critical'||s==='high' ? 'sc-pill-danger' : s==='medium' ? 'sc-pill-warn' : 'sc-pill-info';

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Threat Intelligence</p><h1 className="text-3xl sm:text-4xl font-semibold font-['Geist'] flex items-center gap-3"><ShieldStar size={32} weight="duotone" className="text-[#38bdf8]"/>Analyst Workspace</h1><p className="text-[#94a3b8] mt-2">Manage threat indicators and triage incident tickets.</p></div>
      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171]" role="alert">{error}</div>}
      <form onSubmit={addIndicator} className="sc-surface rounded-2xl p-6 grid md:grid-cols-4 gap-4 items-end">
        <label><span className="text-sm text-[#94a3b8]">Pattern</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input font-mono text-sm" value={form.pattern} onChange={e=>setForm({...form,pattern:e.target.value})} required /></label>
        <label><span className="text-sm text-[#94a3b8]">Type</span><select className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.indicatorType} onChange={e=>setForm({...form,indicatorType:e.target.value})}><option value="domain">Domain</option><option value="keyword">Keyword</option><option value="tld">TLD</option><option value="ip">IP</option></select></label>
        <label><span className="text-sm text-[#94a3b8]">Severity</span><select className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.severity} onChange={e=>setForm({...form,severity:e.target.value})}><option>low</option><option>medium</option><option>high</option><option>critical</option></select></label>
        <button className="px-5 py-3 rounded-xl sc-btn-primary inline-flex items-center justify-center gap-2"><Plus size={18}/>Add indicator</button>
        <label className="md:col-span-4"><span className="text-sm text-[#94a3b8]">Description</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /></label>
      </form>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="sc-surface rounded-2xl overflow-hidden"><div className="p-4 border-b border-[rgba(56,189,248,0.12)] font-medium">Threat indicators</div>{loading ? <p className="p-4 text-[#94a3b8]">Loading…</p> : indicators.length===0 ? <p className="p-4 text-[#94a3b8]">No indicators.</p> : <div className="divide-y divide-[rgba(56,189,248,0.08)]">{indicators.map(i => <div key={i._id} className="p-4 flex items-start justify-between gap-3"><div><p className="font-mono text-sm text-[#e6edf7]">{i.pattern}</p><p className="text-xs text-[#94a3b8] mt-1">{i.description || 'No description'}</p></div><div className="flex gap-2 shrink-0"><span className="sc-pill sc-pill-neutral font-mono text-[10px]">{i.indicatorType}</span><span className={`sc-pill ${sevPill(i.severity)} font-mono text-[10px]`}>{i.severity}</span></div></div>)}</div>}</div>
        <div className="sc-surface rounded-2xl overflow-hidden"><div className="p-4 border-b border-[rgba(56,189,248,0.12)] font-medium text-[#f8fafc]">All tickets</div>{loading ? <p className="p-4 text-[#94a3b8]">Loading…</p> : tickets.length===0 ? <p className="p-4 text-[#94a3b8]">No tickets.</p> : <div className="divide-y divide-[rgba(56,189,248,0.08)]">{tickets.map(t => (
          <div key={t._id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-[#f8fafc] leading-snug break-words">{t.title}</p>
                <span className={`sc-pill ${t.status==='resolved'?'sc-pill-safe':t.status==='investigating'?'sc-pill-warn':'sc-pill-danger'} font-mono text-[10px] uppercase`}>{t.status}</span>
                <span className="sc-pill sc-pill-neutral font-mono text-[10px]">{t.category}</span>
              </div>
              <p className="text-xs text-[#cbd5e1]"><span className="text-[#94a3b8]">Target:</span> <span className="font-mono text-[#e2e8f0] break-all">{t.scan?.target || '—'}</span></p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#94a3b8]">
                <span><span className="text-[#64748b]">Reporter:</span> <span className="text-[#cbd5e1]">{t.reportedBy?.name || 'Unknown'}</span>{t.reportedBy?.email ? <span className="text-[#94a3b8]"> ({t.reportedBy.email})</span> : null}</span>
                <span><span className="text-[#64748b]">Created:</span> <span className="text-[#cbd5e1] font-mono">{t.createdAt ? new Date(t.createdAt).toLocaleString() : '—'}</span></span>
              </div>
            </div>
            <div className="flex gap-2 shrink-0 self-start">
              <button onClick={()=>updateTicket(t._id,'investigating')} className="px-3 py-2 rounded-lg border border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.1)] text-[#fbbf24] text-xs font-medium sc-transition hover:bg-[rgba(245,158,11,0.18)]">Investigate</button>
              <button onClick={()=>updateTicket(t._id,'resolved')} className="px-3 py-2 rounded-lg border border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.1)] text-[#34d399] text-xs font-medium sc-transition hover:bg-[rgba(16,185,129,0.18)]">Resolve</button>
            </div>
          </div>
        ))}</div>}</div>
      </div>
    </div>
  );
}
