import { DEFAULT_TARGET_BAC } from '../../engine/constants';
import type { Profile } from '../../engine/types';
import { AVATAR_COLORS, type AvatarColor } from '../../components/ui/Avatar';

export type GuestMode = 'alcohol' | 'dry' | 'driver';

/** Getränk eines neuen Gastes – änderbar über „Werte ändern". */
export const GUEST_DRINK = 'beer-pils';

/**
 * Ein Gast, von dem nur der Name bekannt ist. Bewusst kein Spread aus dem
 * eigenen Profil: Ein Gast erbt nichts vom Host. Die Standardwerte liegen
 * eher niedrig – lieber ein Schluck zu wenig angesagt als einer zu viel.
 */
export function guestProfile(name: string, color: AvatarColor, mode: GuestMode = 'alcohol'): Profile {
  return {
    name,
    color,
    sex: 'female',
    age: 25,
    weightKg: 65,
    heightCm: undefined,
    stomach: 'light',
    targetBac: DEFAULT_TARGET_BAC,
    alcoholFree: mode !== 'alcohol',
    designatedDriver: mode === 'driver',
  };
}

export function guestMode(profile: Profile): GuestMode {
  return profile.designatedDriver ? 'driver' : profile.alcoholFree ? 'dry' : 'alcohol';
}

/** Jeder neue Gast bekommt automatisch eine noch freie Avatarfarbe. */
export function freeColor(taken: readonly AvatarColor[]): AvatarColor {
  return AVATAR_COLORS.find((c) => !taken.includes(c)) ?? AVATAR_COLORS[taken.length % AVATAR_COLORS.length];
}

const MAX_NAME = 16;

/** „Lisa, Tobi, Mia" sind drei Leute. */
export function splitNames(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((n) => n.trim().slice(0, MAX_NAME).trim())
    .filter(Boolean);
}

export const removeQuestion = (name: string) =>
  `${name} entfernen? Dabei gehen alle für ${name} eingetragenen Getränke verloren.`;
