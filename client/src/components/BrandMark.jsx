export default function BrandMark({ className = "w-8 h-8" }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sc-gold" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <path d="M32 6 L54 14 V30 C54 42 45 51 32 58 C19 51 10 42 10 30 V14 Z" stroke="url(#sc-gold)" strokeWidth="2.5" fill="rgba(56,189,248,0.06)" />
      <path d="M16 28 C22 22 27 20 32 20 C39 20 45 24 49 31 C45 36 39 40 32 40 C26 40 21 37 17 33" stroke="url(#sc-gold)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="33" cy="30" r="4.5" stroke="url(#sc-gold)" strokeWidth="2.2" />
      <path d="M33 30 L39 44 L35 46" stroke="url(#sc-gold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 32 L10 36" stroke="url(#sc-gold)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
