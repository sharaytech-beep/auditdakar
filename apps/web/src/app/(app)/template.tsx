import type { ReactNode } from 'react';

/** Rejoué à chaque changement d'écran : courte entrée en fondu. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="entree-courte">{children}</div>;
}
