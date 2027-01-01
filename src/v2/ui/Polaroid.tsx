import type { ReactNode } from 'react';

/** Das einzige Ding mit Papier, Schatten und Handschrift. Bleibt aus Pegel 1. */
export function Polaroid({ children, caption, className = '', turn = 0 }: { children: ReactNode; caption: string; className?: string; turn?: number }) {
  return (
    <figure className={`polaroid ${className}`} style={{ rotate: `${turn}deg` }}>
      <div>{children}</div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
