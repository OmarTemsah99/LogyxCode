import { describe, expect, it } from '@jest/globals';
import { DateTimeScalar } from './date-time.scalar.js';
import { Kind, type ValueNode } from 'graphql';

describe('DateTimeScalar', () => {
  const scalar = new DateTimeScalar();

  describe('serialize', () => {
    it('should return ISO string for Date instance', () => {
      const date = new Date('2026-06-17T12:25:15.871Z');
      expect(scalar.serialize(date)).toBe(date.toISOString());
    });

    it('should return ISO string for timestamp string from Prisma 8', () => {
      const timestamp = '2026-06-17 12:25:15.871';
      const result = scalar.serialize(timestamp);
      expect(result).toBeDefined();
      expect(new Date(result!).getTime()).not.toBeNaN();
    });

    it('should return null for null or undefined value', () => {
      expect(scalar.serialize(null)).toBeNull();
      expect(scalar.serialize(undefined)).toBeNull();
    });

    it('should return null for invalid date string', () => {
      expect(scalar.serialize('not-a-date')).toBeNull();
    });
  });

  describe('parseValue', () => {
    it('should return Date for valid ISO string', () => {
      const iso = '2026-06-17T12:25:15.871Z';
      const parsed = scalar.parseValue(iso);
      expect(parsed).toBeInstanceOf(Date);
      expect(parsed.toISOString()).toBe(iso);
    });

    it('should return Date if already a Date instance', () => {
      const date = new Date();
      expect(scalar.parseValue(date)).toBe(date);
    });

    it('should throw for invalid date string', () => {
      expect(() => scalar.parseValue('invalid')).toThrow('Invalid DateTime');
    });
  });

  describe('parseLiteral', () => {
    it('should parse StringValue ast node', () => {
      const ast = {
        kind: Kind.STRING,
        value: '2026-06-17T12:25:15.871Z',
      } as unknown as ValueNode;
      const parsed = scalar.parseLiteral(ast);
      expect(parsed).toBeInstanceOf(Date);
    });

    it('should return null for non-string/int ast node', () => {
      const ast = { kind: Kind.BOOLEAN, value: true } as unknown as ValueNode;
      expect(scalar.parseLiteral(ast)).toBeNull();
    });
  });
});
