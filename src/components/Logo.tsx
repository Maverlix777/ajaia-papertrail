export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="#4f46c8" />
      <path d="M9 8.5h9.2L23 13.3V23.5H9z" fill="#fffdf8" />
      <path d="M18.2 8.5v4.8H23" fill="#c9c1f7" />
      <path d="M12 17h8M12 20.2h5" stroke="#4f46c8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <LogoMark />
      <span className="brand-name">Papertrail</span>
    </span>
  );
}
