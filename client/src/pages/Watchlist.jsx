import { useEffect, useState } from 'react';
import { Plus, Trash, Eye } from '@phosphor-icons/react';
import api from '../services/api';

export default function Watchlist() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [targetType, setTargetType] = useState('url');
  const [targetValue, setTargetValue] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(60);

  const load = async () => { setLoading(true); try { const r = await api.get('/watchlist'); setItems(r.data.data || []); } catch (e) { setError(e.response?.data?.message || 'Failed to load watchlist'); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const add = async (e) => { e.preventDefault(); setError(''); try { await api.post('/watchlist', { targetType, targetValue, intervalMinutes: Number(intervalMinutes) }); setTargetValue(''); await load(); } catch (e) { setError(e.response?.data?.message || 'Failed to add item'); } };
  const remove = async (id) => { try { await api.delete(`/watchlist/${id}`); setItems(items.filter(i => i._id !== id)); } catch (e) { setError(e.response?.data?.message || 'Delete failed'); } };
  const toggle = async (item) => { try { await api.patch(`/watchlist/${item._id}`, { isActive: !item.isActive }); await load(); } catch (e) { setError(e.response?.data?.message || 'Update failed'); } };

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Continuous Monitoring</p><h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Watchlist</h1><p className="text-[#94a3b8] mt-2">Monitor URLs and emails continuously. SafeClick rescans targets and sends alerts when risk changes.</p></div>
      <form onSubmit={add} className="sc-surface rounded-2xl p-6 grid md:grid-cols-4 gap-4 items-end">
        <label><span className="text-sm text-[#94a3b8]">Type</span><select value={targetType} onChange={e=>setTargetType(e.target.value)} className="mt-2 w-full px-4 py-3 rounded-xl sc-input"><option value="url">URL</option><option value="email">Email</option></select></label>
        <label className="md:col-span-2"><span className="text-sm text-[#94a3b8]">Target</span><input value={targetValue} onChange={e=>setTargetValue(e.target.value)} className="mt-2 w-full px-4 py-3 rounded-xl sc-input font-mono text-sm" placeholder={targetType==='url'?'https://example.com':'name@example.com'} required /></label>
        <button className="px-5 py-3 rounded-xl sc-btn-primary inline-flex items-center justify-center gap-2"><Plus size={18}/>Add monitor</button>
      </form>
      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171]" role="alert">{error}</div>}
      <div className="sc-surface rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[rgba(56,189,248,0.12)] font-medium flex items-center gap-2"><Eye size={18} className="text-[#38bdf8]"/> Monitored targets</div>
        {loading ? <p className="p-4 text-[#94a3b8]">Loading…</p> : items.length === 0 ? <p className="p-4 text-[#94a3b8]">No watchlist items yet.</p> : (
          <div className="overflow-auto"><table className="w-full text-sm"><thead className="text-[#94a3b8] bg-[rgba(56,189,248,0.04)] text-xs uppercase tracking-wider"><tr><th className="text-left p-4">Target</th><th className="text-left p-4">Type</th><th className="text-left p-4">Last verdict</th><th className="text-left p-4">Active</th><th className="p-4"></th></tr></thead><tbody>{items.map(i => (
            <tr key={i._id} className="border-t border-[rgba(56,189,248,0.08)] hover:bg-[rgba(56,189,248,0.03)]"><td className="p-4 font-mono text-xs break-all">{i.targetValue}</td><td className="p-4"><span className="sc-pill sc-pill-info font-mono text-[10px]">{i.targetType}</span></td><td className="p-4"><span className={`sc-pill ${i.lastVerdict==='safe'?'sc-pill-safe':i.lastVerdict==='suspicious'?'sc-pill-warn':(i.lastVerdict==='malicious'||i.lastVerdict==='breached')?'sc-pill-danger':'sc-pill-neutral'} font-mono text-[10px]`}>{i.lastVerdict}</span></td><td className="p-4"><button onClick={()=>toggle(i)} className={`sc-pill ${i.isActive ? 'sc-pill-safe' : 'sc-pill-neutral'} cursor-pointer`}>{i.isActive ? 'Active' : 'Paused'}</button></td><td className="p-4 text-right"><button onClick={()=>remove(i._id)} className="p-2 rounded-lg border border-[rgba(239,68,68,0.2)] hover:bg-[rgba(239,68,68,0.1)] text-[#f87171]" aria-label="Delete"><Trash size={16}/></button></td></tr>
          ))}</tbody></table></div>
        )}
      </div>
    </div>
  );
}
