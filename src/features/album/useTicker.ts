import { useEffect, useState } from 'react';

/**
 * Aktuelle Zeit, die zur nächsten Entwicklungszeit von selbst weiterspringt.
 * Mit `every` läuft sie zusätzlich im Takt mit – für sichtbare Uhren.
 */
export function useTicker(photos: readonly { developAt: number }[], every?: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const next = Math.min(...photos.filter((p) => p.developAt > now).map((p) => p.developAt));
    const wait = Math.min(next - Date.now(), every ?? Infinity);
    if (!Number.isFinite(wait)) return;
    const t = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, wait)));
    return () => clearTimeout(t);
  }, [photos, now, every]);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return now;
}
