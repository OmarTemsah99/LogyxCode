const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;
const FIRST_DIGIT = DIGITS[0]!;
const LAST_DIGIT = DIGITS[BASE - 1]!;
const MID_DIGIT = DIGITS[Math.floor(BASE / 2)]!;

function midpoint(a: string, b: string | null): string {
  if (b !== null && a >= b) {
    throw new Error(`Invalid fractional index bounds: "${a}" >= "${b}"`);
  }

  let padIndex = 0;
  while (padIndex < a.length || (b !== null && padIndex < b.length)) {
    const digitA = padIndex < a.length ? DIGITS.indexOf(a[padIndex]!) : 0;
    const digitB =
      b !== null && padIndex < b.length ? DIGITS.indexOf(b[padIndex]!) : BASE;

    if (digitA === -1 || (b !== null && padIndex < b.length && digitB === -1)) {
      throw new Error('Fractional index contains unsupported characters');
    }

    if (digitB - digitA > 1) {
      const mid = Math.floor((digitA + digitB) / 2);
      return a.slice(0, padIndex) + DIGITS[mid]!;
    }
    padIndex += 1;
  }

  return a + MID_DIGIT;
}

export function generateKeyBetween(
  prev: string | null,
  next: string | null,
): string {
  if (prev !== null && next !== null && prev >= next) {
    throw new Error(`generateKeyBetween requires prev < next, got "${prev}" and "${next}"`);
  }

  if (prev === null && next === null) {
    return 'a0';
  }

  if (prev === null && next !== null) {
    for (let i = 0; i < next.length; i += 1) {
      const idx = DIGITS.indexOf(next[i]!);
      if (idx > 0) {
        const mid = Math.floor(idx / 2);
        if (mid > 0) {
          return next.slice(0, i) + DIGITS[mid]!;
        }
        return next.slice(0, i) + FIRST_DIGIT + MID_DIGIT;
      }
    }
    return next + FIRST_DIGIT;
  }

  if (prev !== null && next === null) {
    for (let i = 0; i < prev.length; i += 1) {
      const idx = DIGITS.indexOf(prev[i]!);
      if (idx < BASE - 1) {
        const mid = Math.floor((idx + BASE) / 2);
        return prev.slice(0, i) + DIGITS[mid]!;
      }
    }
    return prev + LAST_DIGIT + MID_DIGIT;
  }

  return midpoint(prev!, next);
}

export function generateNKeysBetween(
  prev: string | null,
  next: string | null,
  count: number,
): string[] {
  if (count <= 0) return [];
  if (count === 1) return [generateKeyBetween(prev, next)];

  const mid = Math.floor(count / 2);
  const centerKey = generateKeyBetween(prev, next);
  const left = generateNKeysBetween(prev, centerKey, mid);
  const right = generateNKeysBetween(centerKey, next, count - mid - 1);
  return [...left, centerKey, ...right];
}

export function compareFractionalIndex(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
