/**
 * @jest-environment jsdom
 */
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearanceToDocument,
  computeAccessibleForeground,
  normalizeHexColor,
  readCachedAppearance,
} from './appearance';

describe('appearance utilities', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('style');
  });

  it('normalizes valid hex colors and rejects invalid values', () => {
    expect(normalizeHexColor('#6155F5')).toBe('#6155f5');
    expect(normalizeHexColor(' 2563EB ')).toBe('#2563eb');
    expect(normalizeHexColor('#fff')).toBeNull();
    expect(normalizeHexColor('not-a-color')).toBeNull();
    expect(normalizeHexColor('')).toBeNull();
  });

  it('computes high-contrast foreground colors based on luminance', () => {
    expect(computeAccessibleForeground('#6155f5')).toBe('#f5f5fa');
    expect(computeAccessibleForeground('#1e293b')).toBe('#f5f5fa');
    expect(computeAccessibleForeground('#facc15')).toBe('#181820');
    expect(computeAccessibleForeground('#bef264')).toBe('#181820');
  });

  it('applies CSS custom properties to documentElement and caches preferences', () => {
    applyAppearanceToDocument({
      accentColor: '#FACC15',
      uiFont: 'inter',
      monoFont: 'jetbrains-mono',
    });

    const style = document.documentElement.style;
    expect(style.getPropertyValue('--primary')).toBe('#facc15');
    expect(style.getPropertyValue('--primary-foreground')).toBe('#181820');
    expect(style.getPropertyValue('--app-font-sans')).toContain('--font-inter');
    expect(style.getPropertyValue('--app-font-mono')).toContain(
      '--font-jetbrains-mono',
    );
    expect(style.getPropertyValue('--bn-font-family')).toContain('--font-inter');

    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBeTruthy();
    expect(readCachedAppearance()).toEqual({
      accentColor: '#facc15',
      uiFont: 'inter',
      monoFont: 'jetbrains-mono',
    });
  });

  it('returns null when cached appearance is missing or malformed', () => {
    expect(readCachedAppearance()).toBeNull();
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, '{bad-json');
    expect(readCachedAppearance()).toBeNull();
    window.localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        accentColor: '#6155f5',
        uiFont: 'unknown-font',
        monoFont: 'fira-code',
      }),
    );
    expect(readCachedAppearance()).toBeNull();
  });
});
