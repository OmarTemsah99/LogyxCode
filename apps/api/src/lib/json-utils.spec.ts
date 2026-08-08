import { describe, it, expect } from '@jest/globals';
import { sanitizeJson } from './json-utils.js';

describe('json-utils', () => {
  describe('sanitizeJson', () => {
    it('should return null or undefined as is', () => {
      expect(sanitizeJson(null)).toBeNull();
      expect(sanitizeJson(undefined)).toBeUndefined();
    });

    it('should convert undefined in arrays to null', () => {
      const input = {
        type: 'table',
        props: {
          columnWidths: [undefined, undefined, 100],
        },
      };
      const result = sanitizeJson(input);
      expect(result).toEqual({
        type: 'table',
        props: {
          columnWidths: [null, null, 100],
        },
      });
    });

    it('should remove undefined object properties', () => {
      const input = {
        a: 1,
        b: undefined,
        c: [1, undefined],
      };
      const result = sanitizeJson(input);
      expect(result).toEqual({
        a: 1,
        c: [1, null],
      });
    });
  });
});
