import { useState } from 'react';
import { MagnifyingGlass, ShieldWarning, Lightning, Globe, LockKey, ArrowRight, Warning } from '@phosphor-icons/react';
import api from '../services/api';
import RiskGauge from '../components/RiskGauge';

const verdictPill = (v) => v === 'safe' ? 'sc-pill-safe' : v === 'suspicious' ? 'sc-pill-warn' : (v === 'malicious' || v === 'breached') ? 'sc-pill-danger' : 'sc-pill-neutral';
const verdictLabel = (v) => ({ safe:'SAFE', suspicious:'SUSPICIOUS', malicious:'MALICIOUS', unknown:'UNKNOWN' }[v] || String(v||'unknown').toUpperCase());

export default function Scanner() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [ticketMsg, setTicketMsg] = useState('');

  const samples = [
    { label: 'Test Phishing URL', value: 'http://paypal-login-secure-verify.tk/signin' },
    { label: 'Test Safe Domain', value: 'https://example.com' },
    { label: 'Test SSRF Block', value: 'http://127.0.0.1/admin' },
  ];

  const runScan = async (target) => {
    const u = target ?? url;
    if (!u) return;
    setLoading(true); setError(''); setResult(null); setTicketMsg('');
    try { const r = await api.post('/scans/url', { url: u }); setResult(r.data); }
    catch (err) { setError(err.response?.data?.message || 'Scan failed'); }
    finally { setLoading(false); }
  };

  const onSubmit = async (e) => { e.preventDefault(); await runScan(); };

  const escalate = async () => {
    const recordId = result?.recordId;
    if (!recordId) { setTicketMsg('Scan record not available for escalation.'); return; }
    try {
      await api.post('/tickets', { scanId: recordId, category: 'threat-escalation', title: `Escalated URL scan: ${(result?.scan?.url || url).slice(0, 80)}`, description: `Automated escalation from URL scanner. Verdict: ${result?.verdict}, score: ${result?.riskScore}` });
      setTicketMsg('Incident ticket created successfully.');
    } catch (err) { setTicketMsg(err.response?.data?.message || 'Failed to create ticket'); }
  };

  const scan = result?.scan;
  const verdict = result?.verdict || scan?.riskLevel || 'unknown';
  const reasons = scan?.reasons || [];
  const redirectChain = scan?.redirectChain || [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Threat Scanner</p>
        <h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">URL Deep Inspection</h1>
        <p className="text-[#94a3b8] mt-2 max-w-[680px]">Analyze links for phishing, malicious redirects, SSL issues, and active threat indicators.</p>
      </div>

      <div className="sc-surface rounded-2xl p-6 space-y-4">
        <form onSubmit={onSubmit} className="flex flex-col md:flex-row gap-4">
          <label className="flex-1 relative">
            <span className="sr-only">URL to scan</span>
            <Globe size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
            <input value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com/login" className="sc-input w-full pl-11 pr-4 py-3.5 rounded-xl font-mono text-sm" required />
          </label>
          <button disabled={loading} className="px-6 py-3.5 rounded-xl sc-btn-primary inline-flex items-center justify-center gap-2"><MagnifyingGlass size={18} weight="bold"/>{loading ? 'Scanning…' : 'Scan URL'}</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {samples.map(s => <button key={s.label} type="button" onClick={()=>{ setUrl(s.value); runScan(s.value); }} className="sc-pill sc-pill-neutral hover:border-[rgba(56,189,248,0.3)] hover:text-[#7dd3fc] sc-transition cursor-pointer">{s.label}</button>)}
        </div>
        {loading && <div className="sc-scan-bar"><span className="sr-only">Scanning</span></div>}
      </div>

      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171] border-[rgba(239,68,68,0.25)]" role="alert">{error}</div>}

      {scan && (
        <div className="sc-surface rounded-2xl p-6 sm:p-8 space-y-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[rgba(56,189,248,0.4)] to-transparent"></div>
          <div className="flex flex-col lg:flex-row gap-8 items-start">
            <div className="flex flex-col items-center gap-3">
              <RiskGauge score={scan.score ?? result.riskScore ?? 0} />
              <span className={`sc-pill ${verdictPill(verdict)} font-mono`}>{verdictLabel(verdict)}</span>
            </div>
            <div className="flex-1 space-y-4 w-full">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">HTTP Status</p><p className="text-lg font-mono">{scan.httpStatus ?? 'N/A'}</p></div>
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">SSL/TLS</p><p className="text-sm font-medium flex items-center gap-2"><LockKey size={16} className={scan.ssl?.valid ? 'text-[#10b981]' : 'text-[#f59e0b]'}/>{scan.ssl?.checked ? (scan.ssl.valid ? 'Valid' : 'Issue') : 'Not checked'}</p></div>
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">DNS</p><p className="text-sm font-medium">{scan.dnsResolved ? <span className="text-[#10b981]">Resolved</span> : <span className="text-[#f59e0b]">Unresolved</span>}</p></div>
              </div>
              <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Target</p><p className="font-mono text-sm break-all text-[#e6edf7]">{scan.finalUrl || scan.url}</p></div>
              <p className="text-[#94a3b8]">{scan.summary}</p>
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-3 flex items-center gap-2"><ShieldWarning size={18} className="text-[#f59e0b]"/>Signal breakdown</p>
            <div className="flex flex-wrap gap-2">
              {reasons.length === 0 && <span className="sc-pill sc-pill-safe">No significant signals</span>}
              {reasons.map((r, i) => <span key={i} className={`sc-pill ${/malicious|phishing|impersonation|private|credential/i.test(r) ? 'sc-pill-danger' : /suspicious|warning|expired|failed|redirect|dns/i.test(r) ? 'sc-pill-warn' : 'sc-pill-info'}`}>{r}</span>)}
            </div>
          </div>

          {redirectChain.length > 1 && (
            <div>
              <p className="text-sm font-medium mb-3 flex items-center gap-2"><ArrowRight size={18} className="text-[#38bdf8]"/>Redirect chain</p>
              <div className="space-y-2">
                {redirectChain.map((u, i) => <div key={i} className="flex items-center gap-3 text-xs font-mono text-[#94a3b8]"><span className="w-6 h-6 rounded-full bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.2)] flex items-center justify-center text-[#38bdf8] shrink-0">{i+1}</span><span className="break-all">{u}</span></div>)}
              </div>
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
