/**
 * Der Einladungslink trägt den Code und den Namen der einladenden Person.
 *
 * Der Name steht hinter dem `#`: Dieser Teil einer Adresse verlässt den
 * Browser nie, kein Server sieht ihn. Er sorgt nur dafür, dass oben „Paul
 * lädt dich ein" steht statt einer Begrüßung, die nichts erklärt.
 */

const MAX_NAME = 24;

export interface Invite {
  code: string;
  from: string | null;
}

export function inviteLink(appUrl: string, code: string, name: string): string {
  const from = name.trim().slice(0, MAX_NAME);
  return `${appUrl}#/lobby?code=${code}${from ? `&von=${encodeURIComponent(from)}` : ''}`;
}

/** Liest eine Einladung aus dem Ziel, das jemand vor dem Einrichten aufrufen wollte. */
export function readInvite(target: unknown): Invite | null {
  if (typeof target !== 'string') return null;
  const [path, query = ''] = target.split('?');
  if (path !== '/lobby') return null;
  const params = new URLSearchParams(query);
  const code = (params.get('code') ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return null;
  // Den Namen kann jeder in den Link schreiben: nur Text, nur kurz.
  const from = (params.get('von') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  return { code, from: from || null };
}
