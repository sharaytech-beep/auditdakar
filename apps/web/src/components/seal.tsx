import { useId } from 'react';

/** Cachet du dernier visa, avec la coche moutarde du logo. */
export function Seal({ className = '' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 200 200" aria-hidden className={`cachet ${className}`}>
      <defs>
        <path id={id} d="M100 100m-72 0a72 72 0 1 1 144 0a72 72 0 1 1-144 0" />
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="100" cy="100" r="95" strokeWidth="4" />
        <circle cx="100" cy="100" r="60" strokeWidth="1.5" />
        <path
          d="m74 102 18 19 36-42"
          stroke="#d4a017"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <text fill="currentColor" fontSize="15.5" fontWeight="600" letterSpacing="2">
        <textPath href={`#${id}`} textLength="440">
          FEUILLE VISÉE • FEUILLE VERROUILLÉE •
        </textPath>
      </text>
    </svg>
  );
}
