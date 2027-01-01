/**
 * Kurze Töne, live erzeugt. Kein Klang trägt eine Information allein – was man
 * hört, sieht man auch.
 */
let on = true;
let ctx: AudioContext | null = null;

export const setSfx = (v: boolean) => {
  on = v;
};

function audio(): AudioContext | null {
  if (!on || typeof AudioContext === 'undefined') return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(from: number, to: number, dur: number, vol = 0.16, type: OscillatorType = 'sine', delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, freq: number, vol = 0.2) {
  const a = audio();
  if (!a) return;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = a.createBufferSource();
  const f = a.createBiquadFilter();
  const g = a.createGain();
  s.buffer = buf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start();
}

export const sfx = {
  /** Ein Tropfen. Höher = weiter oben. */
  drop: (pitch = 0.5) => tone(260 + pitch * 620, 520 + pitch * 1100, 0.11, 0.14),
  tap: () => tone(190, 120, 0.06, 0.12, 'triangle'),
  slap: () => {
    noise(0.18, 900, 0.5);
    tone(140, 46, 0.28, 0.4, 'triangle');
  },
  flood: () => {
    noise(1.1, 420, 0.5);
    tone(320, 60, 0.9, 0.2);
  },
  good: () => [392, 523, 784].forEach((f, i) => tone(f, f * 1.01, 0.18, 0.13, 'triangle', i * 0.075)),
  bad: () => [233, 174].forEach((f, i) => tone(f, f * 0.94, 0.24, 0.14, 'triangle', i * 0.13)),
  beep: (last = false) => tone(last ? 1180 : 740, last ? 1180 : 740, last ? 0.3 : 0.08, 0.12, 'triangle'),
  shutter: () => {
    noise(0.05, 3200, 0.5);
    setTimeout(() => noise(0.07, 1700, 0.4), 70);
  },
};
