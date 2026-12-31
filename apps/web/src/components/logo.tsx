/** Le A d'audit, dont la barre est la coche du visa. Choisi le 31/12/2026. Même dessin que app/icon.svg. */
export const Logo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 512 512" aria-hidden className={className}>
    <rect width="512" height="512" rx="140" fill="#0f5e6b" />
    <path
      d="M0 140A140 140 0 0 1 140 0h232a140 140 0 0 1 140 140v52C333 270 166 270 0 205Z"
      fill="#fff"
      fillOpacity=".12"
    />
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M126 382 236 142q20-34 40 0l110 240" stroke="#fff" strokeWidth="54" />
      <path d="m210 320 35 36 50-62" stroke="#d4a017" strokeWidth="36" />
    </g>
  </svg>
);
