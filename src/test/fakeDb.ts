/**
 * Eine Realtime Database im Arbeitsspeicher – für Tests, die Firebase nur
 * lesen, schreiben und per Transaktion ändern (das Album, der Schlüsseltausch).
 *
 * Security Rules prüft sie nicht. Zwei Regeln, auf die der Code reagiert,
 * lassen sich nachstellen: `denyIfExists` lehnt das Schreiben auf einen
 * belegten Pfad ab (wie `!data.exists()`), `offline` lässt alles scheitern.
 */

type Tree = Record<string, unknown>;

export const fake = {
  root: {} as Tree,
  writes: [] as string[],
  offline: false,
  /** Pfad-Präfixe, die wie „nur anlegen" behandelt werden. */
  denyIfExists: [] as string[],
  reset() {
    this.root = {};
    this.writes = [];
    this.offline = false;
    this.denyIfExists = [];
  },
};

const parts = (path: string) => path.split('/').filter(Boolean);
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function getAt(path: string): unknown {
  let node: unknown = fake.root;
  for (const k of parts(path)) {
    if (!node || typeof node !== 'object') return null;
    node = (node as Tree)[k];
  }
  return node ?? null;
}

export function setAt(path: string, value: unknown): void {
  const keys = parts(path);
  let node = fake.root;
  for (const k of keys.slice(0, -1)) {
    if (!node[k] || typeof node[k] !== 'object') node[k] = {};
    node = node[k] as Tree;
  }
  const last = keys[keys.length - 1];
  if (value === null || value === undefined) delete node[last];
  else node[last] = clone(value);
}

const snap = (path: string) => {
  const v = clone(getAt(path));
  return { exists: () => v !== null && v !== undefined, val: () => v };
};

function guard(path: string): void {
  if (fake.offline) throw new Error('network unavailable');
  if (fake.denyIfExists.some((p) => path.startsWith(p)) && getAt(path) !== null) {
    throw new Error('PERMISSION_DENIED: Permission denied');
  }
}

export const firebaseMock = {
  ref: (_db: unknown, path: string) => ({ path }),
  get: async (r: { path: string }) => {
    if (fake.offline) throw new Error('network unavailable');
    return snap(r.path);
  },
  set: async (r: { path: string }, value: unknown) => {
    guard(r.path);
    fake.writes.push(`set ${r.path}`);
    setAt(r.path, value);
  },
  update: async (r: { path: string }, patch: Record<string, unknown>) => {
    for (const k of Object.keys(patch)) if (patch[k] !== null) guard(`${r.path}/${k}`);
    if (fake.offline) throw new Error('network unavailable');
    fake.writes.push(`update ${r.path}`);
    for (const [k, v] of Object.entries(patch)) setAt(`${r.path}/${k}`, v);
  },
  runTransaction: async (r: { path: string }, fn: (cur: unknown) => unknown) => {
    if (fake.offline) throw new Error('network unavailable');
    const next = fn(getAt(r.path));
    if (next === undefined) return { committed: false, snapshot: snap(r.path) };
    fake.writes.push(`transaction ${r.path}`);
    setAt(r.path, next);
    return { committed: true, snapshot: snap(r.path) };
  },
  serverTimestamp: () => Date.now(),
};

/** jsdom kennt `Blob.arrayBuffer` nicht – der FileReader geht. */
export function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(blob);
  });
}
