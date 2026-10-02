export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand" aria-label="ASTRA">
    <svg className="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M20 2.5 24.1 15.9 37.5 20 24.1 24.1 20 37.5 15.9 24.1 2.5 20 15.9 15.9 20 2.5Z" fill="currentColor" />
      <path d="M20 12.5v15M12.5 20h15" stroke="#09111b" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="31.5" cy="8.5" r="1.5" fill="currentColor" opacity=".65" />
    </svg>
    {!compact && <span>ASTRA</span>}
  </div>;
}
