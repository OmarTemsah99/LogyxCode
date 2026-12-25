import {
  DEFAULT_ACCENT_COLOR,
  MONO_FONT_OPTIONS,
  UI_FONT_OPTIONS,
  type MonoFontId,
  type UiFontId,
} from '@repo/types';

export const APPEARANCE_STORAGE_KEY = 'logyx:appearance';
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface AccentPreset {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
}

export interface FontPreset<TId extends string> {
  readonly id: TId;
  readonly label: string;
  readonly sample: string;
  readonly stack: string;
}

export interface AppearancePreferences {
  readonly accentColor: string;
  readonly uiFont: UiFontId;
  readonly monoFont: MonoFontId;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: 'violet', label: 'Violet', hex: '#6155f5' },
  { id: 'blue', label: 'Ocean', hex: '#2563eb' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'amber', label: 'Amber', hex: '#d97706' },
  { id: 'rose', label: 'Rose', hex: '#e11d48' },
  { id: 'slate', label: 'Graphite', hex: '#52525b' },
];

export const UI_FONT_PRESETS: readonly FontPreset<UiFontId>[] = [
  {
    id: 'space-grotesk',
    label: 'Space Grotesk',
    sample: 'Aa Bb 123',
    stack: 'var(--font-space-grotesk), ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'inter',
    label: 'Inter',
    sample: 'Aa Bb 123',
    stack: 'var(--font-inter), ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    sample: 'Aa Bb 123',
    stack: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'system',
    label: 'System UI',
    sample: 'Aa Bb 123',
    stack:
      'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
];

export const MONO_FONT_PRESETS: readonly FontPreset<MonoFontId>[] = [
  {
    id: 'fira-code',
    label: 'Fira Code',
    sample: 'const id = 42;',
    stack: 'var(--font-fira-code), ui-monospace, monospace',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    sample: 'const id = 42;',
    stack: 'var(--font-jetbrains-mono), ui-monospace, monospace',
  },
  {
    id: 'system-mono',
    label: 'System Mono',
    sample: 'const id = 42;',
    stack: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
];

export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!HEX_COLOR_RE.test(candidate)) {
    return null;
  }
  return candidate.toLowerCase();
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function computeAccessibleForeground(hex: string): '#f5f5fa' | '#181820' {
  const normalized = normalizeHexColor(hex) ?? DEFAULT_ACCENT_COLOR;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  const luminance =
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b);
  return luminance > 0.42 ? '#181820' : '#f5f5fa';
}

function resolveUiFontStack(id: UiFontId): string {
  return (
    UI_FONT_PRESETS.find((preset) => preset.id === id)?.stack ??
    UI_FONT_PRESETS[0]!.stack
  );
}

function resolveMonoFontStack(id: MonoFontId): string {
  return (
    MONO_FONT_PRESETS.find((preset) => preset.id === id)?.stack ??
    MONO_FONT_PRESETS[0]!.stack
  );
}

function isUiFontId(value: unknown): value is UiFontId {
  return (
    typeof value === 'string' &&
    (UI_FONT_OPTIONS as readonly string[]).includes(value)
  );
}

function isMonoFontId(value: unknown): value is MonoFontId {
  return (
    typeof value === 'string' &&
    (MONO_FONT_OPTIONS as readonly string[]).includes(value)
  );
}

export function applyAppearanceToDocument(
  prefs: AppearancePreferences,
  persistCache = true,
): void {
  if (typeof document === 'undefined') {
    return;
  }

  const accentColor = normalizeHexColor(prefs.accentColor) ?? DEFAULT_ACCENT_COLOR;
  const foreground = computeAccessibleForeground(accentColor);
  const uiFontStack = resolveUiFontStack(prefs.uiFont);
  const monoFontStack = resolveMonoFontStack(prefs.monoFont);

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--primary', accentColor);
  rootStyle.setProperty('--primary-foreground', foreground);
  rootStyle.setProperty('--ring', accentColor);
  rootStyle.setProperty('--sidebar-primary', accentColor);
  rootStyle.setProperty('--sidebar-primary-foreground', foreground);
  rootStyle.setProperty('--sidebar-ring', accentColor);
  rootStyle.setProperty('--app-font-sans', uiFontStack);
  rootStyle.setProperty('--app-font-mono', monoFontStack);
  rootStyle.setProperty('--bn-font-family', uiFontStack);

  if (persistCache && typeof window !== 'undefined') {
    try {
      const payload: AppearancePreferences = {
        accentColor,
        uiFont: prefs.uiFont,
        monoFont: prefs.monoFont,
      };
      window.localStorage.setItem(
        APPEARANCE_STORAGE_KEY,
        JSON.stringify(payload),
      );
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
}

export function readCachedAppearance(): AppearancePreferences | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof AppearancePreferences, unknown>>;
    const accentColor =
      typeof parsed.accentColor === 'string'
        ? normalizeHexColor(parsed.accentColor)
        : null;
    if (!accentColor || !isUiFontId(parsed.uiFont) || !isMonoFontId(parsed.monoFont)) {
      return null;
    }
    return {
      accentColor,
      uiFont: parsed.uiFont,
      monoFont: parsed.monoFont,
    };
  } catch {
    return null;
  }
}
