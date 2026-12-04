import { useState } from 'react';
import { EnvelopeSimple, WarningCircle, ShieldWarning, Warning } from '@phosphor-icons/react';
import api from '../services/api';
import RiskGauge from '../components/RiskGauge';

export default function BreachChecker() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [ticketMsg, setTicketMsg] = useState('');

  const samples = ['pwned@example.com', 'safe.user@safeclick.io', 'admin@safeclick.io'];

  const runCheck = async (target) => {
    const e = target ?? email;
    if (!e) return;
    setLoading(true); setError(''); setResult(null); setTicketMsg('');
    try { const r = await api.post('/scans/email', { email: e }); setResult(r.data); }
    catch (err) { setError(err.response?.data?.message || 'Breach check failed'); }
    finally { setLoading(false); }
  };

  const onSubmit = async (e) => { e.preventDefault(); await runCheck(); };

  const escalate = async () => {
    const recordId = result?.recordId;
    if (!recordId) { setTicketMsg('Scan record not available for escalation.'); return; }
    try {
      await api.post('/tickets', { scanId: recordId, category: 'credential-exposure', title: `Breached email: ${(result?.scan?.email || email).slice(0, 80)}`, description: `Escalated from breach checker. Verdict: ${result?.verdict}, breaches: ${result?.scan?.breachCount ?? 0}` });
      setTicketMsg('Incident ticket created successfully.');
    } catch (err) { setTicketMsg(err.response?.data?.message || 'Failed to create ticket'); }
  };

  const scan = result?.scan;
  const verdict = result?.verdict || (scan?.breached ? 'breached' : 'safe');
  const pill = verdict === 'safe' ? 'sc-pill-safe' : verdict === 'breached' ? 'sc-pill-danger' : verdict === 'suspicious' ? 'sc-pill-warn' : 'sc-pill-neutral';

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono text-[#10b981] uppercase tracking-widest mb-2">Breach Intelligence</p>
        <h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Email Breach Checker</h1>
        <p className="text-[#94a3b8] mt-2 max-w-[680px]">Check whether an email address has appeared in known data breaches via HIBP, XposedOrNot, and LeakCheck fallback chain.</p>
      </div>

      <div className="sc-surface rounded-2xl p-6 space-y-4">
        <form onSubmit={onSubmit} className="flex flex-col md:flex-row gap-4">
          <label className="flex-1 relative">
            <span className="sr-only">Email</span>
            <EnvelopeSimple size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
            <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" className="sc-input w-full pl-11 pr-4 py-3.5 rounded-xl font-mono text-sm" required />
          </label>
          <button disabled={loading} className="px-6 py-3.5 rounded-xl sc-btn-primary inline-flex items-center justify-center gap-2"><EnvelopeSimple size={18} weight="bold"/>{loading ? 'Checking…' : 'Check email'}</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {samples.map(s => <button key={s} type="button" onClick={()=>{ setEmail(s); runCheck(s); }} className="sc-pill sc-pill-neutral hover:border-[rgba(56,189,248,0.3)] hover:text-[#7dd3fc] sc-transition cursor-pointer font-mono text-[10px]">{s}</button>)}
        </div>
        {loading && <div className="sc-scan-bar"><span className="sr-only">Checking</span></div>}
      </div>

      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171] border-[rgba(239,68,68,0.25)]" role="alert">{error}</div>}

      {scan && (
        <div className="sc-surface rounded-2xl p-6 sm:p-8 space-y-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[rgba(16,185,129,0.4)] to-transparent"></div>
          <div className="flex flex-col lg:flex-row gap-8 items-start">
            <div className="flex flex-col items-center gap-3">
              <RiskGauge score={result?.riskScore ?? (scan.breached ? 70 : 0)} label="Exposure" />
              <span className={`sc-pill ${pill} font-mono`}>{(scan.riskLabel || verdict).toUpperCase()}</span>
            </div>
            <div className="flex-1 space-y-4 w-full">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Breaches</p><p className="text-2xl font-mono font-semibold">{scan.breachCount ?? 0}</p></div>
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Source</p><p className="text-sm">{scan.source}</p></div>
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Status</p><p className="text-sm">{scan.status}</p></div>
              </div>
              <p className="text-[#94a3b8]">{scan.message}</p>
            </div>
          </div>
          {Array.isArray(scan.breaches) && scan.breaches.length > 0 && (
            <div>
              <p className="text-sm font-medium mb-3 flex items-center gap-2"><ShieldWarning size={18} className="text-[#f59e0b]"/>Breach records</p>
              <div className="space-y-2">{scan.breaches.map((b, i) => (
                <div key={i} className="sc-surface-2 rounded-xl p-4 flex items-start gap-3 border border-[rgba(239,68,68,0.12)]">
                  <WarningCircle size={18} className="text-[#f87171] mt-0.5 shrink-0" />
                  <div><p className="font-medium">{b.title || b.name}</p><p className="text-xs text-[#94a3b8] font-mono">{b.domain || 'Unknown domain'} {b.breachDate ? `• ${b.breachDate}` : ''}</p></div>
                </div>
              ))}</div>
            </div>
          )}
          <div className="flex flex-wrap gap-3 pt-2 border-t border-[rgba(56,189,248,0.1)]">
            <button onClick={escalate} className="px-4 py-2.5 rounded-lg border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.08)] text-[#f87171] text-sm font-medium sc-transition hover:bg-[rgba(239,68,68,0.15)] inline-flex items-center gap-2"><Warning size={16}/>Escalate to Incident Ticket</button>
            {ticketMsg && <span className="text-sm text-[#94a3b8] self-center">{ticketMsg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
