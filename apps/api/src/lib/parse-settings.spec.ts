import { describe, it, expect } from '@jest/globals';
import { parseUserSettings } from './parse-settings';
import { defaultSettings } from '@repo/types';

describe('parseUserSettings', () => {
  it('should return default settings for null or undefined', () => {
    expect(parseUserSettings(null)).toEqual(defaultSettings);
    expect(parseUserSettings(undefined)).toEqual(defaultSettings);
  });

  it('should return default settings for invalid JSON string', () => {
    expect(parseUserSettings('invalid-json')).toEqual(defaultSettings);
    expect(parseUserSettings('{ "theme": "invalid" ')).toEqual(defaultSettings);
  });

  it('should parse valid JSON string', () => {
    const validSettings = {
      theme: 'dark',
      accentColor: '#6155f5',
      uiFont: 'space-grotesk',
      monoFont: 'fira-code',
      sidebarCollapsed: true,
      projectOrder: { '1': ['a', 'b'] },
    };
    expect(parseUserSettings(JSON.stringify(validSettings))).toEqual(
      validSettings,
    );
  });

  it('should return default settings for valid JSON string but invalid schema', () => {
    const invalidSettings = {
      theme: 'blue', // invalid enum
    };
    expect(parseUserSettings(JSON.stringify(invalidSettings))).toEqual(
      defaultSettings,
    );
  });

  it('should parse valid object', () => {
    const validSettings = {
      theme: 'light',
      accentColor: '#6155f5',
      uiFont: 'space-grotesk',
      monoFont: 'fira-code',
      sidebarCollapsed: false,
      projectOrder: {},
    };
    expect(parseUserSettings(validSettings)).toEqual(validSettings);
  });

  it('should handle partial objects and fill defaults via Zod', () => {
    const partialSettings = {
      theme: 'dark',
    };
    const result = parseUserSettings(partialSettings);
    expect(result.theme).toBe('dark');
    expect(result.sidebarCollapsed).toBe(defaultSettings.sidebarCollapsed);
    expect(result.projectOrder).toEqual(defaultSettings.projectOrder);
  });

  it('should return default settings for invalid objects', () => {
    expect(parseUserSettings({ theme: 123 })).toEqual(defaultSettings);
    expect(parseUserSettings([])).toEqual(defaultSettings);
    expect(parseUserSettings(123)).toEqual(defaultSettings);
  });
});
