import { useState } from 'react';
import { QrCode, UploadSimple, Warning, ShieldWarning } from '@phosphor-icons/react';
import api from '../services/api';
import RiskGauge from '../components/RiskGauge';

export default function QrScanner() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [ticketMsg, setTicketMsg] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault(); if (!file) return;
    setLoading(true); setError(''); setResult(null); setTicketMsg('');
    try {
      const fd = new FormData(); fd.append('qrImage', file);
      const r = await api.post('/scans/qr', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(r.data);
    } catch (err) { setError(err.response?.data?.message || 'QR scan failed'); }
    finally { setLoading(false); }
  };

  const escalate = async () => {
    const recordId = result?.recordId;
    if (!recordId) { setTicketMsg('Scan record not available for escalation.'); return; }
    try {
      await api.post('/tickets', { scanId: recordId, category: 'qr-threat', title: `Escalated QR scan: ${(result?.scan?.decodedContent || 'QR').slice(0, 80)}`, description: `Escalated from QR scanner. Verdict: ${result?.verdict}` });
      setTicketMsg('Incident ticket created successfully.');
    } catch (err) { setTicketMsg(err.response?.data?.message || 'Failed to create ticket'); }
  };

  const scan = result?.scan;
  const verdict = result?.verdict || scan?.riskLevel || 'unknown';
  const pill = verdict === 'safe' ? 'sc-pill-safe' : verdict === 'suspicious' ? 'sc-pill-warn' : (verdict==='malicious'||verdict==='breached') ? 'sc-pill-danger' : 'sc-pill-neutral';

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-2">Payload Decoder</p>
        <h1 className="text-3xl sm:text-4xl font-semibold font-['Geist']">QR Code Analysis</h1>
        <p className="text-[#94a3b8] mt-2 max-w-[680px]">Upload a QR code image. SafeClick decodes it and analyzes embedded URLs for threats.</p>
      </div>

      <form onSubmit={onSubmit} className="sc-surface rounded-2xl p-6 space-y-4">
        <label className="block">
          <span className="text-sm text-[#94a3b8] mb-2 block">QR image (PNG, JPG, WEBP)</span>
          <div className="sc-input rounded-xl p-4 flex items-center gap-4 cursor-pointer">
            <UploadSimple size={20} className="text-[#38bdf8]" />
            <span className="text-sm text-[#94a3b8] font-mono truncate">{file ? file.name : 'Choose an image file...'}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)} className="sr-only" required />
          </div>
        </label>
        <div className="flex flex-wrap gap-2 text-xs text-[#94a3b8]">
          <span className="sc-pill sc-pill-neutral">Max 5MB</span><span className="sc-pill sc-pill-neutral">PNG / JPEG / WEBP</span><span className="sc-pill sc-pill-info">SSRF-safe URL analysis</span>
        </div>
        <button disabled={loading} className="px-6 py-3.5 rounded-xl sc-btn-primary inline-flex items-center gap-2"><QrCode size={18} weight="bold"/>{loading ? 'Scanning…' : 'Scan QR code'}</button>
        {loading && <div className="sc-scan-bar"><span className="sr-only">Scanning</span></div>}
      </form>

      {error && <div className="sc-surface rounded-xl p-4 text-[#f87171] border-[rgba(239,68,68,0.25)]" role="alert">{error}</div>}

      {scan && (
        <div className="sc-surface rounded-2xl p-6 sm:p-8 space-y-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[rgba(56,189,248,0.4)] to-transparent"></div>
          <div className="flex flex-col lg:flex-row gap-8 items-start">
            <div className="flex flex-col items-center gap-3">
              <RiskGauge score={result?.riskScore ?? scan.urlAnalysis?.score ?? 0} />
              <span className={`sc-pill ${pill} font-mono`}>{verdict.toUpperCase()}</span>
            </div>
            <div className="flex-1 space-y-4 w-full">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Decoded type</p><p className="font-medium">{scan.type}</p></div>
                <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Status</p><p className="font-medium">{scan.status || 'completed'}</p></div>
              </div>
              <div className="sc-surface-2 rounded-xl p-4"><p className="text-[10px] uppercase tracking-wider text-[#94a3b8] mb-1">Decoded content</p><p className="font-mono text-sm break-all text-[#e6edf7]">{scan.decodedContent}</p></div>
              <p className="text-[#94a3b8]">{scan.message}</p>
              {scan.urlAnalysis && <div className="flex flex-wrap gap-2"><span className="sc-pill sc-pill-info font-mono">URL score: {scan.urlAnalysis.score}</span><span className={`sc-pill ${scan.urlAnalysis.riskLevel==='safe'?'sc-pill-safe':scan.urlAnalysis.riskLevel==='suspicious'?'sc-pill-warn':'sc-pill-danger'}`}>{scan.urlAnalysis.riskLabel || scan.urlAnalysis.riskLevel}</span></div>}
              {scan.warning && <div className="text-[#7dd3fc] text-sm flex items-start gap-2"><ShieldWarning size={16} className="mt-0.5 shrink-0"/>{scan.warning}</div>}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2 border-t border-[rgba(56,189,248,0.1)]">
            <button onClick={escalate} className="px-4 py-2.5 rounded-lg border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.08)] text-[#f87171] text-sm font-medium sc-transition hover:bg-[rgba(239,68,68,0.15)] inline-flex items-center gap-2"><Warning size={16}/>Escalate to Incident Ticket</button>
            {ticketMsg && <span className="text-sm text-[#94a3b8] self-center">{ticketMsg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
