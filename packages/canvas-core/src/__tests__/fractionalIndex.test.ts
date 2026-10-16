import { describe, expect, it } from '@jest/globals';
import {
  compareFractionalIndex,
  generateKeyBetween,
  generateNKeysBetween,
} from '../ordering/fractionalIndex.js';

describe('fractionalIndex ordering', () => {
  it('should generate default initial key and monotonically increasing keys', () => {
    const first = generateKeyBetween(null, null);
    expect(first).toBe('a0');

    const second = generateKeyBetween(first, null);
    const third = generateKeyBetween(second, null);
    expect(compareFractionalIndex(first, second)).toBe(-1);
    expect(compareFractionalIndex(second, third)).toBe(-1);
  });

  it('should generate keys before an existing key and between two close keys', () => {
    const k1 = 'a0';
    const before = generateKeyBetween(null, k1);
    expect(before < k1).toBe(true);

    const mid1 = generateKeyBetween(before, k1);
    const mid2 = generateKeyBetween(before, mid1);
    expect(before < mid2 && mid2 < mid1 && mid1 < k1).toBe(true);
  });

  it('should generate N keys in strictly ascending order', () => {
    const keys = generateNKeysBetween('a0', 'b0', 5);
    expect(keys).toHaveLength(5);
    for (let i = 1; i < keys.length; i += 1) {
      expect(keys[i - 1]! < keys[i]!).toBe(true);
    }
    expect('a0' < keys[0]!).toBe(true);
    expect(keys[keys.length - 1]! < 'b0').toBe(true);
  });

  it('should throw when prev >= next', () => {
    expect(() => generateKeyBetween('b0', 'a0')).toThrow();
    expect(() => generateKeyBetween('a0', 'a0')).toThrow();
  });
});
