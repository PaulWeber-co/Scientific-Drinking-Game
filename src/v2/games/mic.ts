/**
 * Hört zu, wie laut es ist – sonst nichts. Der Ton wird weder aufgenommen noch
 * verschickt: Aus dem Mikrofon kommt hier nur eine Zahl pro Bild heraus.
 */
export interface Ear {
  /** Aktueller Schallpegel, 0 bis etwa 1. */
  level: () => number;
  close: () => void;
}

/** Gar nicht erst fragen, wo es nie klappt (eingebettet oder ohne HTTPS). */
export function micPossible(): boolean {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;
  const policy = (document as Document & { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy;
  return policy ? policy.allowsFeature('microphone') : window.top === window.self;
}

export async function openEar(): Promise<Ear | null> {
  if (!micPossible()) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const ctx = new AudioContext();
    await ctx.resume();
    const node = ctx.createAnalyser();
    node.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(node);
    const buf = new Float32Array(node.fftSize);
    return {
      level: () => {
        node.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        return Math.min(1, Math.sqrt(sum / buf.length) * 4);
      },
      close: () => {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      },
    };
  } catch {
    return null;
  }
}
