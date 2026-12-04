import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, MagnifyingGlass, QrCode, EnvelopeSimple, ArrowRight, CheckCircle, Warning, ChartLineUp, LockKey, Globe, Lightning } from '@phosphor-icons/react';

function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { el.style.opacity = 1; el.style.transform = 'none'; return; }
    el.style.opacity = 0; el.style.transform = 'translateY(32px)';
    el.style.transition = 'opacity 700ms cubic-bezier(0.22,1,0.36,1), transform 700ms cubic-bezier(0.22,1,0.36,1)';
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.style.opacity = 1; el.style.transform = 'translateY(0)'; obs.disconnect(); } }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return ref;
}

function RiskGauge({ score = 92 }) {
  const r = 54; const c = 2 * Math.PI * r; const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 70 ? '#ef4444' : score >= 35 ? '#f59e0b' : '#10b981';
  return (
    <div className="relative w-36 h-36 mx-auto">
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(56,189,248,0.1)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)', filter: `drop-shadow(0 0 8px ${color}80)` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold font-mono" style={{ color }}>{score}</span>
        <span className="text-[10px] uppercase tracking-widest text-[#94a3b8]">Risk</span>
      </div>
    </div>
  );
}

function TaglineReveal() {
  const text = 'Scan threats before they reach your team, your users, or your data.';
  const words = text.split(' ');
  const ref = useRef(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setActive(words.length); return; }
    let triggered = false;
    const onScroll = () => {
      const rect = el.getBoundingClientRect();
      const trigger = window.innerHeight * 0.75;
      if (rect.top < trigger && rect.bottom > 0) {
        triggered = true;
        const progress = Math.min(1, Math.max(0, (trigger - rect.top) / (rect.height * 0.8)));
        setActive(Math.ceil(progress * words.length));
      } else if (!triggered) setActive(0);
    };
    let ticking = false;
    const handler = () => { if (!ticking) { requestAnimationFrame(() => { onScroll(); ticking = false; }); ticking = true; } };
    window.addEventListener('scroll', handler, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', handler);
  }, [words.length]);
  return (
    <section ref={ref} className="py-24 sm:py-32 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[rgba(14,165,233,0.03)] to-transparent pointer-events-none"></div>
      <div className="max-w-[1200px] mx-auto">
        <p className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.1] tracking-tight max-w-[680px] font-['Geist']">
          {words.map((w, i) => (
            <span key={i} style={{ color: i < active ? '#e6edf7' : 'rgba(148,163,184,0.25)', transition: 'color 500ms cubic-bezier(0.22,1,0.36,1)', textShadow: i < active ? '0 0 40px rgba(56,189,248,0.15)' : 'none' }}>{w} </span>
          ))}
        </p>
      </div>
    </section>
  );
}

function Feature({ icon: Icon, title, desc, badge, accent = '#38bdf8' }) {
  const ref = useReveal();
  return (
    <div ref={ref} className="sc-surface sc-card-hover rounded-2xl p-6 relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-32 h-32 opacity-20 group-hover:opacity-30 sc-transition" style={{ background: `radial-gradient(circle at top right, ${accent}, transparent 70%)` }}></div>
      <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-5 border" style={{ background: `${accent}15`, borderColor: `${accent}30`, color: accent }}><Icon size={24} weight="duotone" /></div>
      <h3 className="text-xl font-semibold mb-2 font-['Geist']">{title}</h3>
      <p className="text-[#94a3b8] text-sm leading-6 mb-4">{desc}</p>
      {badge && <span className="sc-pill sc-pill-info font-mono text-[10px]">{badge}</span>}
    </div>
  );
}

export default function Landing() {
  const heroRef = useReveal();
  return (
    <div className="relative">
      <section className="pt-12 pb-20 sm:pt-20 sm:pb-28 relative overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[60%] bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.18),transparent_70%)] pointer-events-none"></div>
        <div className="absolute top-[10%] right-[-10%] w-[40%] h-[50%] bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.12),transparent_70%)] pointer-events-none"></div>
        <div ref={heroRef} className="max-w-[1200px] mx-auto grid lg:grid-cols-2 gap-12 items-center relative">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[rgba(56,189,248,0.25)] bg-[rgba(56,189,248,0.08)] text-xs font-mono text-[#7dd3fc] mb-6">
              <span className="sc-live-dot" style={{width:6,height:6}}></span> THREAT INTELLIGENCE COMMAND CENTER
            </div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-semibold leading-[1.02] tracking-tight max-w-[680px] font-['Geist']">
              <span className="text-[#e6edf7]">Know what is safe </span>
              <span style={{ background: 'linear-gradient(135deg, #38bdf8 0%, #38bdf8 100%)', WebkitBackgroundClip: 'text', color: 'transparent' }}>before you click</span>
            </h1>
            <p className="mt-6 text-lg leading-7 text-[#94a3b8] max-w-[680px]">SafeClick scans URLs, QR codes, and email exposures with live threat intelligence, SSRF-hardened analysis, and role-based incident workflows for teams that cannot afford guesswork.</p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl sc-btn-primary text-sm">Start scanning <ArrowRight size={18} weight="bold" /></Link>
              <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[rgba(56,189,248,0.2)] bg-[rgba(13,20,38,0.5)] text-[#e6edf7] font-semibold text-sm sc-transition hover:border-[rgba(56,189,248,0.4)] hover:bg-[rgba(56,189,248,0.05)]">Sign in</Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#94a3b8]">
              <span className="flex items-center gap-2"><CheckCircle size={18} weight="fill" className="text-[#10b981]" /> SSRF-hardened scanning</span>
              <span className="flex items-center gap-2"><CheckCircle size={18} weight="fill" className="text-[#10b981]" /> Live breach intelligence</span>
              <span className="flex items-center gap-2"><CheckCircle size={18} weight="fill" className="text-[#10b981]" /> RBAC + Audit trails</span>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 bg-[radial-gradient(ellipse_at_center,rgba(239,68,68,0.12),transparent_70%)] blur-2xl pointer-events-none"></div>
            <div className="sc-surface rounded-2xl p-6 sm:p-8 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#ef4444]/50 to-transparent"></div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs font-mono text-[#94a3b8] uppercase tracking-wider">Live threat assessment</p>
                  <p className="text-xl font-semibold font-['Geist'] mt-1">Scan verdict</p>
                </div>
                <span className="sc-pill sc-pill-danger font-mono"><span className="w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-pulse"></span>MALICIOUS</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-6 items-center">
                <RiskGauge score={92} />
                <div className="space-y-3">
                  <div className="sc-surface-2 rounded-xl p-3"><p className="text-[10px] text-[#94a3b8] uppercase tracking-wider mb-1">Target</p><p className="font-mono text-xs text-[#e6edf7] break-all">http://paypal-login-secure.tk/signin</p></div>
                  <div className="flex flex-wrap gap-2">
                    <span className="sc-pill sc-pill-danger">Phishing</span>
                    <span className="sc-pill sc-pill-warn">Suspicious TLD</span>
                    <span className="sc-pill sc-pill-info">SSRF Guard OK</span>
                  </div>
                  <div className="flex gap-2 text-[10px] font-mono text-[#94a3b8]"><span className="flex items-center gap-1"><LockKey size={12} className="text-[#f59e0b]"/>No TLS</span><span className="flex items-center gap-1"><Globe size={12} className="text-[#38bdf8]"/>3 redirects</span></div>
                </div>
              </div>
              <div className="mt-5 sc-surface-2 rounded-xl p-4 flex items-start gap-3 border border-[rgba(239,68,68,0.15)]">
                <Warning size={20} weight="fill" className="text-[#f59e0b] mt-0.5 shrink-0" />
                <p className="text-sm text-[#94a3b8]"><span className="text-[#e6edf7] font-medium">5 signals detected:</span> Brand impersonation, suspicious TLD, phishing keywords, missing HTTPS, and active threat indicator match.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <TaglineReveal />

      <section className="py-20 relative">
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-12">
            <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-3">Defense capabilities</p>
            <h2 className="text-4xl sm:text-5xl font-semibold tracking-tight font-['Geist']">One platform for every scan that matters</h2>
            <p className="mt-4 text-lg text-[#94a3b8]">Protect users from malicious links, suspicious QR codes, and exposed credentials with workflows built for real security teams.</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <Feature icon={MagnifyingGlass} title="URL Deep Inspection" desc="Analyze links with lexical rules, SSL checks, redirect tracing, DNS safety, and active threat indicators before anyone clicks." badge="SSRF-HARDENED" accent="#38bdf8" />
            <Feature icon={QrCode} title="QR Payload Decoder" desc="Decode QR images safely and inspect embedded URLs or text without exposing users to dangerous destinations." badge="IMAGE SANDBOX" accent="#38bdf8" />
            <Feature icon={EnvelopeSimple} title="Breach Intelligence" desc="Check email exposure through HIBP with automatic XposedOrNot fallback and clear remediation guidance." badge="HIBP + XON" accent="#10b981" />
            <Feature icon={ChartLineUp} title="Live Monitoring" desc="Track watchlist targets, receive real-time alerts, and keep threat visibility current through background rescans." badge="SOCKET.IO" accent="#f59e0b" />
            <Feature icon={ShieldCheck} title="Role-Based Workflows" desc="Give users, analysts, and admins the right tools with JWT auth, refresh rotation, and audited actions." badge="3-TIER RBAC" accent="#38bdf8" />
            <Feature icon={Warning} title="Incident Escalation" desc="Turn risky scans into tracked tickets, assign analysts, and resolve threats with a clear audit trail." badge="AUDIT TRAIL" accent="#ef4444" />
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-[1200px] mx-auto sc-surface rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_left,rgba(14,165,233,0.1),transparent_60%)] pointer-events-none"></div>
          <div className="relative">
            <p className="text-xs font-mono text-[#38bdf8] uppercase tracking-widest mb-3">Get started</p>
            <h2 className="text-3xl sm:text-4xl font-semibold font-['Geist'] max-w-[680px]">Start scanning with confidence</h2>
            <p className="mt-3 text-[#94a3b8] max-w-[680px]">Create an account, run your first scan, and see risk clearly before it becomes an incident.</p>
          </div>
          <Link to="/register" className="relative inline-flex items-center gap-2 px-6 py-3.5 rounded-xl sc-btn-primary text-sm shrink-0">Create free account <ArrowRight size={18} weight="bold" /></Link>
        </div>
      </section>
    </div>
  );
}
