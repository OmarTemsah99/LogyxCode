// Measured full-track kick grid for Mixkit #1168 ("Coffee or Tea", trimmed from 5.90s).
// Beat 0 = 0.000s (atmospheric intro), Beat 6 = 3.430s (real kick[0] = 3.420s).
export const BPM = 104.953;
export const PERIOD = 0.57168;
export const BEAT0 = 0.0;
export const B = (n: number): number => BEAT0 + n * PERIOD;
export const TOTAL_BEATS = 83;
export const DURATION = Number((B(TOTAL_BEATS) + 0.55).toFixed(3));

export function clamp(x: number, a = 0, b = 1): number {
  return Math.min(b, Math.max(a, x));
}

export function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

export function seg(t: number, a: number, b: number): number {
  if (b <= a) return t >= b ? 1 : 0;
  return clamp((t - a) / (b - a));
}

export function ease(x: number): number {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutExpo(x: number): number {
  const c = clamp(x);
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function easeInOutQuart(x: number): number {
  const c = clamp(x);
  return c < 0.5 ? 8 * c * c * c * c : 1 - Math.pow(-2 * c + 2, 4) / 2;
}

export function spring(t: number, w = 14, z = 0.82): number {
  if (t <= 0) return 0;
  if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - z * z);
  return (
    1 -
    Math.exp(-z * w * t) *
      (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
  );
}

export type KeyframeEntry = readonly [
  time: number,
  value: number,
  easeFn?: (x: number) => number,
];

export function kf(keys: readonly KeyframeEntry[]): (t: number) => number {
  return (t: number): number => {
    const first = keys[0];
    if (!first) return 0;
    if (t <= first[0]) return first[1];
    for (let i = 1; i < keys.length; i += 1) {
      const prev = keys[i - 1]!;
      const curr = keys[i]!;
      if (t <= curr[0]) {
        const e = curr[2] ?? ease;
        return lerp(prev[1], curr[1], e((t - prev[0]) / (curr[0] - prev[0])));
      }
    }
    return keys[keys.length - 1]![1];
  };
}

export function rng(seed: number): () => number {
  let s = seed | 0;
  return (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes a natural human typing slice for `text` inside `[start, end]`,
 * inserting brief thinking pauses after punctuation and subtle cadence variance.
 */
export function humanTypedText(
  text: string,
  t: number,
  start: number,
  end: number,
  seed: number,
): string {
  if (t <= start) return '';
  if (t >= end) return text;
  const rand = rng(seed);
  const weights: number[] = [];
  let total = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    let w = 0.72 + rand() * 0.56;
    if (ch === ' ') w *= 1.25;
    if (ch === ',' || ch === '?' || ch === '—') w *= 2.6;
    weights.push(w);
    total += w;
  }
  const target = seg(t, start, end) * total;
  let acc = 0;
  let count = 0;
  for (let i = 0; i < weights.length; i += 1) {
    acc += weights[i]!;
    if (acc <= target) {
      count = i + 1;
    } else {
      break;
    }
  }
  return text.slice(0, count);
}

export function sceneOpacity(
  t: number,
  start: number,
  end: number,
  fadeIn = 0.3,
  fadeOut = 0.3,
): number {
  if (t < start || t > end) return 0;
  const oIn = fadeIn <= 0 ? 1 : seg(t, start, start + fadeIn);
  const oOut = fadeOut <= 0 ? 1 : 1 - seg(t, end - fadeOut, end);
  return Math.min(oIn, oOut);
}

export function formatTimecode(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t - Math.floor(t)) * 30);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
}
