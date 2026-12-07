/**
 * The app's loading mark: the 365 Connect tile with a thin arc circling it.
 * Used wherever a whole screen is waiting (a screen's code or its first data).
 */
export function BrandLoader({ size = 64, label = 'Loading' }: { size?: number; label?: string }) {
  const ring = size + 22;
  return (
    <div role="status" aria-label={label} className="relative flex items-center justify-center" style={{ width: ring, height: ring }}>
      <svg className="brand-arc absolute inset-0" width={ring} height={ring} viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="46" fill="none" stroke="#E5E7EB" strokeWidth="3" />
        <circle cx="50" cy="50" r="46" fill="none" stroke="#2563EB" strokeWidth="3.5" strokeLinecap="round"
          strokeDasharray="72 217" />
      </svg>
      <div className="rounded-[16px] bg-[#0A1628] shadow-[0_6px_20px_rgba(10,22,40,0.18)] flex flex-col items-center justify-center"
        style={{ width: size, height: size }}>
        <span className="text-white font-extrabold leading-none" style={{ fontSize: size * 0.34 }}>365</span>
        <span className="text-[#FFD700] font-bold leading-none tracking-[0.14em] mt-[3px]" style={{ fontSize: size * 0.105 }}>CONNECT</span>
      </div>
    </div>
  );
}
