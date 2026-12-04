import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, MagnifyingGlass, QrCode, EnvelopeSimple, Warning, LockKey, Globe, Lightning, Eye } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import RiskGauge from '../components/RiskGauge';

const SCENARIOS = [
  { id: 'phish', label: 'Phishing Link', score: 92, verdict: 'MALICIOUS', verdictClass: 'sc-pill-danger', target: 'http://paypal-secure-login.tk/verify', signals: ['Brand impersonation', 'Suspicious TLD (.tk)', 'Phishing keywords', 'Missing HTTPS', 'Threat indicator match'], meta: [{ icon: LockKey, text: 'TLS Missing', color: '#f59e0b' }, { icon: Globe, text: '3 Redirects', color: '#38bdf8' }], note: '5 signals detected: High-confidence phishing pattern with active threat indicator match.' },
  { id: 'safe', label: 'Verified Domain', score: 4, verdict: 'SAFE', verdictClass: 'sc-pill-safe', target: 'https://www.apple.com', signals: ['Valid TLS certificate', 'Trusted domain reputation', 'No redirect anomalies', 'No threat indicators'], meta: [{ icon: LockKey, text: 'TLS Valid', color: '#10b981' }, { icon: Globe, text: '0 Redirects', color: '#10b981' }], note: 'No malicious indicators detected. Certificate chain and domain reputation are clean.' },
  { id: 'breach', label: 'Leaked Email', score: 78, verdict: 'BREACHED', verdictClass: 'sc-pill-danger', target: 'user@example.com', signals: ['Found in 3 breaches', 'Password exposure', 'Email address exposed', 'Recommend credential rotation'], meta: [{ icon: Warning, text: '3 Breaches', color: '#ef4444' }, { icon: ShieldCheck, text: 'Action Needed', color: '#f59e0b' }], note: 'Credential exposure confirmed across known breach datasets. Immediate password rotation advised.' },
];

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => { const mq = window.matchMedia('(prefers-reduced-motion: reduce)'); setReduced(mq.matches); const h = e => setReduced(e.matches); mq.addEventListener?.('change', h); return () => mq.removeEventListener?.('change', h); }, []);
  return reduced;
}

function useReveal(threshold = 0.15) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setVisible(true); return; }
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, visible];
}

function Reveal({ children, className = '', delay = 0 }) {
  const [ref, visible] = useReveal();
  return <div ref={ref} className={className} style={{ opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(28px)', transition: `opacity 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms, transform 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms` }}>{children}</div>;
}

function Counter({ value, suffix = '' }) {
  const [ref, visible] = useReveal();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setN(value); return; }
    let start; const dur = 1200;
    const step = (t) => { if (!start) start = t; const p = Math.min(1, (t - start) / dur); setN(Math.floor(p * value)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, [visible, value]);
  return <span ref={ref}>{n}{suffix}</span>;
}

export default function Home() {
  const { user } = useAuth();
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const cardRef = useRef(null);
  const scenario = SCENARIOS[active];

  useEffect(() => {
    if (reduced || paused) return;
    const t = setInterval(() => setActive(a => (a + 1) % SCENARIOS.length), 4000);
    return () => clearInterval(t);
  }, [reduced, paused]);

  const onMove = (e) => {
    if (reduced || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: y * -8, y: x * 10 });
  };
  const onLeave = () => setTilt({ x: 0, y: 0 });

  return (
    <div className="relative">
      <section className="pt-10 pb-20 sm:pt-16 sm:pb-24 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-[45%] h-[60%] bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.14),transparent_70%)] pointer-events-none"></div>
        <div className="absolute top-10 right-0 w-[35%] h-[50%] bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.1),transparent_70%)] pointer-events-none"></div>

        <div className="max-w-[1280px] mx-auto grid lg:grid-cols-2 gap-12 lg:gap-10 items-center relative">
          <Reveal className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[rgba(56,189,248,0.25)] bg-[rgba(56,189,248,0.06)] text-[11px] font-mono tracking-[0.15em] text-[#38bdf8] mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
              CYBER THREAT ENGINE
            </div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-semibold leading-[0.98] tracking-tight max-w-[680px] font-['Geist']">
              <span className="block text-[#e6edf7]">Guard every</span>
              <span className="block text-[#e6edf7]">click with</span>
              <span className="block" style={{ background: 'linear-gradient(135deg, #7dd3fc 0%, #38bdf8 45%, #0ea5e9 100%)', WebkitBackgroundClip: 'text', color: 'transparent' }}>cyber precision.</span>
            </h1>
            <p className="mt-6 text-lg leading-7 text-[#94a3b8] max-w-[560px]">SafeClick inspects URLs, QR payloads, and breach exposure with SSRF-hardened analysis, real-time intelligence, and role-based incident command.</p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link to="/scanner" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl sc-btn-primary text-sm font-semibold">Start scanning <ArrowRight size={18} weight="bold" /></Link>
              {user ? (
                <Link to="/dashboard" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[rgba(56,189,248,0.25)] bg-[rgba(11,18,36,0.5)] text-[#e6edf7] font-semibold text-sm sc-transition hover:border-[rgba(56,189,248,0.45)] hover:bg-[rgba(56,189,248,0.06)]">Open Dashboard</Link>
              ) : (
                <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[rgba(56,189,248,0.25)] bg-[rgba(11,18,36,0.5)] text-[#e6edf7] font-semibold text-sm sc-transition hover:border-[rgba(56,189,248,0.45)] hover:bg-[rgba(56,189,248,0.06)]">Sign in</Link>
              )}
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#94a3b8]">
              <span className="flex items-center gap-2"><ShieldCheck size={18} weight="fill" className="text-[#10b981]" /> SSRF-hardened</span>
              <span className="flex items-center gap-2"><LockKey size={18} weight="fill" className="text-[#38bdf8]" /> TLS inspection</span>
              <span className="flex items-center gap-2"><Lightning size={18} weight="fill" className="text-[#f59e0b]" /> Real-time alerts</span>
            </div>
          </Reveal>

          <Reveal delay={150} className="relative">
            <div ref={cardRef} onMouseMove={onMove} onMouseLeave={onLeave} onMouseEnter={() => setPaused(true)} onMouseOut={() => setPaused(false)} className="relative mx-auto max-w-[520px]" style={{ perspective: '1000px' }}>
              <div className="absolute -inset-6 bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.12),transparent_70%)] pointer-events-none"></div>
              <div className="sc-surface rounded-2xl p-6 sm:p-7 relative overflow-hidden" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transition: 'transform 200ms cubic-bezier(0.22,1,0.36,1)' }}>
                <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[rgba(56,189,248,0.5)] to-transparent"></div>

                <div className="flex items-center justify-between mb-5 gap-3">
                  <div>
                    <p className="text-[10px] font-mono text-[#38bdf8] uppercase tracking-[0.2em]">Live Threat Verdict</p>
                    <p className="text-lg font-semibold font-['Geist'] mt-0.5">Scan Intelligence</p>
                  </div>
                  <span className={`sc-pill ${scenario.verdictClass} font-mono text-[10px]`}><span className={`w-1.5 h-1.5 rounded-full ${scenario.score > 50 ? 'bg-[#ef4444] animate-pulse' : 'bg-[#10b981]'}`}></span>{scenario.verdict}</span>
                </div>

                <div className="flex flex-wrap gap-2 mb-5">
                  {SCENARIOS.map((s, i) => (
                    <button key={s.id} onClick={() => { setActive(i); setPaused(true); }} className={`px-3 py-1.5 rounded-full text-[11px] font-mono sc-transition border ${i === active ? 'bg-[rgba(56,189,248,0.15)] border-[rgba(56,189,248,0.4)] text-[#7dd3fc]' : 'bg-transparent border-[rgba(56,189,248,0.12)] text-[#94a3b8] hover:border-[rgba(56,189,248,0.3)]'}`}>{s.label}</button>
                  ))}
                </div>

                <div className="grid sm:grid-cols-2 gap-5 items-center">
                  <div className="flex justify-center"><RiskGauge score={scenario.score} /></div>
                  <div className="space-y-3">
                    <div className="sc-surface-2 rounded-xl p-3"><p className="text-[10px] text-[#94a3b8] uppercase tracking-wider mb-1">Target</p><p className="font-mono text-xs text-[#e6edf7] break-all">{scenario.target}</p></div>
                    <div className="flex flex-wrap gap-1.5">{scenario.signals.slice(0,3).map(s => <span key={s} className={`sc-pill ${scenario.score > 50 ? 'sc-pill-danger' : 'sc-pill-safe'} text-[10px]`}>{s}</span>)}</div>
                    <div className="flex gap-3 text-[10px] font-mono text-[#94a3b8]">{scenario.meta.map(m => { const I=m.icon; return <span key={m.text} className="flex items-center gap-1"><I size={12} style={{color:m.color}}/>{m.text}</span>; })}</div>
                  </div>
                </div>
                <div className="mt-4 sc-surface-2 rounded-xl p-3 flex items-start gap-2 border border-[rgba(56,189,248,0.08)]">
                  <Eye size={16} className="text-[#38bdf8] mt-0.5 shrink-0" />
                  <p className="text-xs text-[#94a3b8]">{scenario.note}</p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="py-12 border-y border-[rgba(56,189,248,0.08)]">
        <div className="max-w-[1280px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {[{ v: 8, s: '', l: 'Security Collections' }, { v: 3, s: '-Tier', l: 'RBAC Control' }, { v: 20, s: '+', l: 'Automated Tests' }, { v: 100, s: '%', l: 'SSRF Protected' }].map((st, i) => (
            <Reveal key={st.l} delay={i * 100} className="text-center">
              <p className="text-3xl sm:text-4xl font-bold font-['Geist'] text-[#e6edf7]"><Counter value={st.v} suffix={st.s} /></p>
              <p className="text-xs font-mono text-[#94a3b8] mt-1 tracking-wider uppercase">{st.l}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="py-24 relative">
        <div className="max-w-[1280px] mx-auto">
          <Reveal>
            <p className="text-xs font-mono text-[#38bdf8] tracking-[0.25em] uppercase mb-3">Defense Capabilities</p>
            <h2 className="text-4xl sm:text-5xl font-semibold tracking-tight font-['Geist'] max-w-[680px]">Protection built with precision</h2>
            <p className="mt-4 text-lg text-[#94a3b8] max-w-[600px]">Three core engines. One command center. Every scan explained with evidence you can act on.</p>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-6 mt-12">
            {[
              { icon: MagnifyingGlass, tag: 'Threat Scan', title: 'URL & SSRF Shield', desc: 'Lexical analysis, redirect tracing, TLS inspection, DNS safety, and threat indicator matching before any destination is trusted.' },
              { icon: QrCode, tag: 'Payload Vault', title: 'QR Decoder', desc: 'Safely decode QR payloads and route embedded URLs through the same hardened analysis pipeline with visual threat reports.' },
              { icon: EnvelopeSimple, tag: 'Breach Watch', title: 'Breach Intelligence', desc: 'Check email exposure through HIBP with automatic XposedOrNot fallback and clear remediation guidance.' },
            ].map((c, i) => { const I=c.icon; return (
              <Reveal key={c.title} delay={i*100}>
                <div className="sc-surface sc-card-hover rounded-2xl p-6 relative overflow-hidden group h-full">
                  <div className="absolute top-0 right-0 w-28 h-28 opacity-15 group-hover:opacity-25 sc-transition" style={{ background: 'radial-gradient(circle at top right, rgba(56,189,248,0.45), transparent 70%)' }}></div>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-5 border border-[rgba(56,189,248,0.25)] bg-[rgba(56,189,248,0.08)] text-[#38bdf8]"><I size={24} weight="duotone" /></div>
                  <p className="text-[10px] font-mono tracking-[0.2em] text-[#38bdf8]/80 uppercase mb-2">{c.tag}</p>
                  <h3 className="text-xl font-semibold mb-2 font-['Geist']">{c.title}</h3>
                  <p className="text-[#94a3b8] text-sm leading-6">{c.desc}</p>
                </div>
              </Reveal>
            ); })}
          </div>
        </div>
      </section>

      <section className="py-16 pb-24">
        <Reveal>
          <div className="max-w-[1280px] mx-auto sc-surface rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_left,rgba(14,165,233,0.14),transparent_60%)] pointer-events-none"></div>
            <div className="relative">
              <p className="text-xs font-mono text-[#38bdf8] tracking-[0.25em] uppercase mb-3">Begin Your Watch</p>
              <h2 className="text-3xl sm:text-4xl font-semibold font-['Geist']">Your command center awaits</h2>
              <p className="mt-3 text-[#94a3b8] max-w-[600px]">Scan a link, decode a QR, or check a breach. Every result comes with evidence, not guesswork.</p>
            </div>
            <Link to="/scanner" className="relative inline-flex items-center gap-2 px-6 py-3.5 rounded-xl sc-btn-primary text-sm font-semibold shrink-0">Start scanning <ArrowRight size={18} weight="bold" /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
