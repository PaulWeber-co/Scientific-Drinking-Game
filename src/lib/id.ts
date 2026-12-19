const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1

/**
 * Gut vorlesbarer Lobby-Code. Sechs Zeichen, weil der Code der einzige
 * Schlüssel zur Lobby ist: vier Zeichen (rund eine Million Codes) ließen
 * sich in kurzer Zeit durchprobieren.
 */
export function lobbyCode(length = 6): string {
  let out = '';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function uid(prefix = ''): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return prefix + Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
}

const LOWER = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Zufallszeichen aus Kleinbuchstaben und Ziffern – für Kennungen, die in
 * einem Datenbankpfad stehen und nicht zu erraten sein sollen
 * (16 Zeichen ≈ 80 Bit).
 */
export function randomString(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => LOWER[b % LOWER.length]).join('');
}

/** Stabile Geräte-ID, damit Reloads nicht als neuer Spieler zählen. */
export function deviceId(): string {
  const KEY = 'sdg.device-id';
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = uid('d_');
    localStorage.setItem(KEY, id);
  }
  return id;
}
