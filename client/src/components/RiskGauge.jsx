export default function RiskGauge({ score = 0, size = 140, label = 'Risk Score' }) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 52; const c = 2 * Math.PI * r; const pct = s / 100;
  const color = s >= 70 ? '#ef4444' : s >= 35 ? '#f59e0b' : '#10b981';
  const glow = s >= 70 ? 'rgba(239,68,68,0.35)' : s >= 35 ? 'rgba(245,158,11,0.35)' : 'rgba(16,185,129,0.35)';
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(56,189,248,0.1)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)', filter: `drop-shadow(0 0 6px ${glow})` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold font-mono" style={{ color, textShadow: `0 0 20px ${glow}` }}>{s}</span>
        <span className="text-[10px] uppercase tracking-widest text-[#94a3b8] mt-1">{label}</span>
      </div>
    </div>
  );
}
