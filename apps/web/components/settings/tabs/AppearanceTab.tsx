'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import {
  DEFAULT_ACCENT_COLOR,
  type MonoFontId,
  type UiFontId,
} from '@repo/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ACCENT_PRESETS,
  MONO_FONT_PRESETS,
  UI_FONT_PRESETS,
  applyAppearanceToDocument,
  computeAccessibleForeground,
  normalizeHexColor,
} from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useRegisterSettingsDirty } from '../settings-dirty-context';

type ThemeOptionId = 'light' | 'dark' | 'system';

interface ThemeOption {
  readonly id: ThemeOptionId;
  readonly label: string;
  readonly description: string;
  readonly icon: typeof Sun;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'High-clarity bright workspace',
    icon: Sun,
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Low-glare developer dark surface',
    icon: Moon,
  },
  {
    id: 'system',
    label: 'System',
    description: 'Matches OS appearance automatically',
    icon: Monitor,
  },
];

function ThemePreview({ id }: { readonly id: ThemeOptionId }): React.ReactElement {
  if (id === 'light') {
    return (
      <div className="grid h-16 grid-cols-[28%_1fr] overflow-hidden rounded-md border border-[#dcdce4] bg-[#f4f4f7] p-1.5 gap-1.5">
        <div className="rounded-sm bg-[#ededf2] border border-[#d5d5df]" />
        <div className="space-y-1.5 p-1">
          <div className="h-2 w-2/3 rounded-full bg-zinc-400/70" />
          <div className="h-1.5 w-full rounded-full bg-zinc-300" />
          <div className="h-1.5 w-4/5 rounded-full bg-primary/60" />
        </div>
      </div>
    );
  }

  if (id === 'dark') {
    return (
      <div className="grid h-16 grid-cols-[28%_1fr] overflow-hidden rounded-md border border-[#2d2d3a] bg-[#141418] p-1.5 gap-1.5">
        <div className="rounded-sm bg-[#18181e] border border-[#282834]" />
        <div className="space-y-1.5 p-1">
          <div className="h-2 w-2/3 rounded-full bg-zinc-500" />
          <div className="h-1.5 w-full rounded-full bg-zinc-700" />
          <div className="h-1.5 w-4/5 rounded-full bg-primary/70" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid h-16 grid-cols-2 overflow-hidden rounded-md border border-border">
      <div className="bg-[#f4f4f7] p-2 space-y-1.5">
        <div className="h-2 w-3/4 rounded-full bg-zinc-400/70" />
        <div className="h-1.5 w-full rounded-full bg-zinc-300" />
      </div>
      <div className="bg-[#141418] p-2 space-y-1.5">
        <div className="h-2 w-3/4 rounded-full bg-zinc-500" />
        <div className="h-1.5 w-full rounded-full bg-zinc-700" />
      </div>
    </div>
  );
}

export function AppearanceTab(): React.ReactElement {
  const { theme, setTheme } = useTheme();
  const accentColor = useSettingsStore((s) => s.settings.accentColor);
  const uiFont = useSettingsStore((s) => s.settings.uiFont);
  const monoFont = useSettingsStore((s) => s.settings.monoFont);
  const updateSetting = useSettingsStore((s) => s.updateSetting);

  const [mounted, setMounted] = useState(false);
  const [hexDraft, setHexDraft] = useState(accentColor);
  const colorDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingColorCommit = (): void => {
    if (colorDebounceRef.current !== null) {
      clearTimeout(colorDebounceRef.current);
      colorDebounceRef.current = null;
    }
  };

  useEffect(() => {
    setMounted(true);
    return () => {
      clearPendingColorCommit();
    };
  }, []);

  useEffect(() => {
    setHexDraft(accentColor);
  }, [accentColor]);

  const activeTheme = mounted ? (theme ?? 'system') : 'system';
  const trimmedHexDraft = hexDraft.trim();
  const normalizedDraft = normalizeHexColor(hexDraft);
  const hexValidationError =
    trimmedHexDraft.length > 0 && normalizedDraft === null
      ? 'Enter a valid 6-digit hex color (e.g. #6155f5).'
      : null;
  const isCustomColorDirty =
    normalizedDraft !== null &&
    normalizedDraft !== accentColor.toLowerCase();
  const isHexDraftDirty =
    trimmedHexDraft.toLowerCase() !== accentColor.toLowerCase();
  const isAccentCustomized =
    accentColor.toLowerCase() !== DEFAULT_ACCENT_COLOR;
  const isTypographyCustomized =
    uiFont !== 'space-grotesk' || monoFont !== 'fira-code';

  const commitAccentColor = (hex: string): void => {
    clearPendingColorCommit();
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    setHexDraft(normalized);
    applyAppearanceToDocument({ accentColor: normalized, uiFont, monoFont });
    void updateSetting('accentColor', normalized);
  };

  const handleSaveHexDraft = async (): Promise<void> => {
    if (!normalizedDraft) {
      toast.error('Enter a valid 6-digit hex color (e.g. #6155f5).');
      return;
    }
    commitAccentColor(normalizedDraft);
  };

  const handleResetHexDraft = (): void => {
    clearPendingColorCommit();
    setHexDraft(accentColor);
    applyAppearanceToDocument({ accentColor, uiFont, monoFont }, false);
  };

  useRegisterSettingsDirty('appearance', {
    isDirty: isHexDraftDirty,
    onSave: handleSaveHexDraft,
    onReset: handleResetHexDraft,
  });

  const handleColorPickerChange = (rawHex: string): void => {
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) return;
    setHexDraft(normalized);
    applyAppearanceToDocument(
      { accentColor: normalized, uiFont, monoFont },
      false,
    );
    clearPendingColorCommit();
    colorDebounceRef.current = setTimeout(() => {
      colorDebounceRef.current = null;
      const latestSettings = useSettingsStore.getState().settings;
      applyAppearanceToDocument({
        accentColor: normalized,
        uiFont: latestSettings.uiFont,
        monoFont: latestSettings.monoFont,
      });
      void updateSetting('accentColor', normalized);
    }, 150);
  };

  const commitUiFont = (nextFont: UiFontId): void => {
    applyAppearanceToDocument({ accentColor, uiFont: nextFont, monoFont });
    void updateSetting('uiFont', nextFont);
  };

  const commitMonoFont = (nextFont: MonoFontId): void => {
    applyAppearanceToDocument({ accentColor, uiFont, monoFont: nextFont });
    void updateSetting('monoFont', nextFont);
  };

  const handleResetTypography = (): void => {
    applyAppearanceToDocument({
      accentColor,
      uiFont: 'space-grotesk',
      monoFont: 'fira-code',
    });
    void updateSetting('uiFont', 'space-grotesk');
    void updateSetting('monoFont', 'fira-code');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Theme</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Choose how LogyxCode renders across documents, canvas boards, and
            sidebars.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Theme preference"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = activeTheme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setTheme(option.id)}
                className={cn(
                  'flex flex-col gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
                  isSelected
                    ? 'border-primary bg-card ring-1 ring-primary/35'
                    : 'border-border/60 bg-card/70 dark:bg-card/55 hover:bg-foreground/5',
                )}
              >
                <ThemePreview id={option.id} />
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{option.label}</span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {option.description}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Accent Color
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Personalize primary buttons, active indicators, and focus rings.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!isAccentCustomized}
            aria-hidden={!isAccentCustomized}
            tabIndex={isAccentCustomized ? undefined : -1}
            className={cn(
              'h-8 shrink-0 text-muted-foreground hover:text-foreground',
              !isAccentCustomized && 'invisible pointer-events-none',
            )}
            onClick={() => commitAccentColor(DEFAULT_ACCENT_COLOR)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        </div>

        <div
          role="radiogroup"
          aria-label="Accent color"
          className="grid grid-cols-2 sm:grid-cols-3 gap-2"
        >
          {ACCENT_PRESETS.map((preset) => {
            const isSelected =
              accentColor.toLowerCase() === preset.hex.toLowerCase();
            const checkColor = computeAccessibleForeground(preset.hex);
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={preset.label}
                onClick={() => commitAccentColor(preset.hex)}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer',
                  isSelected
                    ? 'border-primary bg-background ring-1 ring-primary/35'
                    : 'border-border/60 bg-background/50 hover:bg-foreground/5',
                )}
              >
                <span
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border/60"
                  style={{ backgroundColor: preset.hex }}
                >
                  {isSelected && (
                    <Check
                      className="h-3 w-3"
                      style={{ color: checkColor }}
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="truncate text-xs font-medium text-foreground">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 border-t border-border/50 pt-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs text-muted-foreground shrink-0">
              Custom Hex Color
            </span>
            <div className="flex items-center gap-2 sm:justify-end">
              <input
                type="color"
                aria-label="Custom accent color picker"
                value={normalizedDraft ?? DEFAULT_ACCENT_COLOR}
                onChange={(e) => handleColorPickerChange(e.target.value)}
                className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-border/70 bg-transparent p-0.5"
              />
              <Input
                aria-label="Custom accent hex color"
                aria-invalid={hexValidationError !== null}
                aria-describedby={
                  hexValidationError ? 'custom-accent-hex-error' : undefined
                }
                value={hexDraft}
                maxLength={7}
                onChange={(e) => setHexDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isCustomColorDirty && normalizedDraft) {
                    commitAccentColor(normalizedDraft);
                  }
                }}
                placeholder="#6155f5"
                className="h-8 w-28 font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0"
                disabled={!isCustomColorDirty}
                onClick={() => {
                  if (normalizedDraft) {
                    commitAccentColor(normalizedDraft);
                  }
                }}
              >
                Apply
              </Button>
            </div>
          </div>
          <div className="min-h-[1rem] sm:text-right">
            {hexValidationError && (
              <p
                id="custom-accent-hex-error"
                role="alert"
                className="text-[11px] font-medium text-destructive"
              >
                {hexValidationError}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Typography
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose bundled offline-ready fonts for interface text and code.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!isTypographyCustomized}
            aria-hidden={!isTypographyCustomized}
            tabIndex={isTypographyCustomized ? undefined : -1}
            className={cn(
              'h-8 shrink-0 text-muted-foreground hover:text-foreground',
              !isTypographyCustomized && 'invisible pointer-events-none',
            )}
            onClick={handleResetTypography}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Interface &amp; Docs
          </div>
          <div
            role="radiogroup"
            aria-label="Interface font"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {UI_FONT_PRESETS.map((preset) => {
              const isSelected = uiFont === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => commitUiFont(preset.id)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-primary bg-background ring-1 ring-primary/35'
                      : 'border-border/60 bg-background/50 hover:bg-foreground/5',
                  )}
                >
                  <div className="min-w-0">
                    <div
                      className="text-sm font-semibold text-foreground leading-tight"
                      style={{ fontFamily: preset.stack }}
                    >
                      {preset.sample}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground mt-0.5">
                      {preset.label}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-border/50 pt-3">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Code &amp; Monospace
          </div>
          <div
            role="radiogroup"
            aria-label="Code font"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            {MONO_FONT_PRESETS.map((preset) => {
              const isSelected = monoFont === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => commitMonoFont(preset.id)}
                  className={cn(
                    'flex flex-col gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-primary bg-background ring-1 ring-primary/35'
                      : 'border-border/60 bg-background/50 hover:bg-foreground/5',
                  )}
                >
                  <div
                    className="truncate text-xs font-medium text-foreground"
                    style={{ fontFamily: preset.stack }}
                  >
                    {preset.sample}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-muted-foreground">
                      {preset.label}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
