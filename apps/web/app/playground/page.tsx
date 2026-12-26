'use client';

import React, { useState } from 'react';
import {
  Dices,
  Eye,
  EyeOff,
  MousePointerClick,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';

import { AvatarPickerDialog } from '@/components/mascot/AvatarPickerDialog';
import { LogyMascot, type LogyMood } from '@/components/mascot/LogyMascot';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  MASCOT_AVATARS,
  findMascotPresetByUri,
  getMascotAvatarBySeed,
  getRandomMascotAvatar,
  resolveUserAvatar,
} from '@/lib/mascot-avatars';
import { cn } from '@/lib/utils';

const ALL_MOODS: readonly {
  mood: LogyMood;
  label: string;
  ascii: string;
  desc: string;
}[] = [
  {
    mood: 'idle',
    label: 'Idle',
    ascii: '>_ {/}',
    desc: '3D cursor parallax tilt + living micro-orbit',
  },
  {
    mood: 'loading',
    label: 'Loading',
    ascii: '◌ ◌',
    desc: 'Detached spheres snap in clockwise + solidify links',
  },
  {
    mood: 'thinking',
    label: 'Thinking',
    ascii: '~ ?',
    desc: '3D L⇄R hemisphere gyroscope + callosum pulses',
  },
  {
    mood: 'disconnected',
    label: 'Disconnected',
    ascii: '! ×',
    desc: 'Spheres drift apart in zero-G & neural links snap',
  },
  {
    mood: 'happy',
    label: 'Happy',
    ascii: '^ ^',
    desc: 'Elastic radial supernova wave + hopping carets',
  },
  {
    mood: 'password-hidden',
    label: 'Password Cover',
    ascii: '= =',
    desc: 'Inner spheres contract inward as iris shutter',
  },
  {
    mood: 'password-peek',
    label: 'Password Peek',
    ascii: '- o',
    desc: 'Left iris clamped shut, right ring opens to scan',
  },
  {
    mood: 'dizzy',
    label: 'Dizzy',
    ascii: '~ ~',
    desc: '3+ pokes • 3D Figure-8 see-saw + orbiting halo',
  },
  {
    mood: 'overclock',
    label: 'Overclock',
    ascii: '+ +',
    desc: '5+ pokes • Split-core plasma channel + shockwaves',
  },
  {
    mood: 'sleeping',
    label: 'Sleeping',
    ascii: '- -',
    desc: 'Slack tethers + slow zero-gravity nebula drift',
  },
  {
    mood: 'guarded',
    label: 'Guarded',
    ascii: '> <',
    desc: 'Outer nodes snap into 360° octagonal Aegis shield',
  },
  {
    mood: 'error',
    label: 'Error',
    ascii: '× ×',
    desc: 'Magnetic fault repulsion + jagged link fracture',
  },
];

export default function MascotPlaygroundPage(): React.ReactElement {
  // 1. Stage state
  const [stageMood, setStageMood] = useState<LogyMood>('idle');
  const [stageSize, setStageSize] = useState<number>(156);
  const [trackCursor, setTrackCursor] = useState<boolean>(true);
  const [classicCodeEyes, setClassicCodeEyes] = useState<boolean>(true);
  const [customBubble, setCustomBubble] = useState<string>('');
  const [pokeLog, setPokeLog] = useState<string>(
    'Click Logy on the stage to test poke escalation (1x -> 3x -> 5x), or select Loading (◌ ◌) to watch the neural nodes connect!',
  );

  // 2. Auth simulator state
  const [simEmail, setSimEmail] = useState<string>('');
  const [simPassword, setSimPassword] = useState<string>('');
  const [simShowPassword, setSimShowPassword] = useState<boolean>(false);
  const [simFocusedField, setSimFocusedField] = useState<
    'email' | 'password' | null
  >(null);
  const [simError, setSimError] = useState<boolean>(false);
  const [simSuccess, setSimSuccess] = useState<boolean>(false);

  // 3. Avatar & Seed Lab state
  const [seedInput, setSeedInput] = useState<string>('omar@logyxcode.dev');
  const [manualAvatarUri, setManualAvatarUri] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);

  // Compute Auth Simulator mood & eye offset
  let authMood: LogyMood = 'idle';
  let authSpeech: string | null = null;
  if (simError) {
    authMood = 'error';
    authSpeech = 'Invalid credentials! Check your password.';
  } else if (simSuccess) {
    authMood = 'happy';
    authSpeech = 'Welcome back, Architect!';
  } else if (simFocusedField === 'password' || simPassword.length > 0) {
    if (simShowPassword) {
      authMood = 'password-peek';
      authSpeech = 'Ooh, plaintext? I am only peeking with one eye!';
    } else {
      authMood = 'password-hidden';
      authSpeech = 'Privacy visor locked. Not looking!';
    }
  } else if (simFocusedField === 'email' && simEmail.length > 0) {
    authMood = 'idle';
  }

  const emailLookRatio =
    simFocusedField === 'email'
      ? Math.min(1, Math.max(-1, (simEmail.length - 12) / 14))
      : 0;
  const authLookOffset =
    simFocusedField === 'email' ? { x: emailLookRatio, y: 0.35 } : null;

  const seededPreset = getMascotAvatarBySeed(seedInput);
  const activeAvatarUri = resolveUserAvatar(manualAvatarUri, seedInput);
  const activePreset = findMascotPresetByUri(activeAvatarUri) ?? seededPreset;

  return (
    <div className="space-y-8 sm:space-y-10 pb-16">
      {/* Hero Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-6">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-primary/15 text-primary border-primary/30 font-mono text-xs">
              INTERACTIVE SANDBOX
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Logy v2.0 • {MASCOT_AVATARS.length} Personas • 12 Live Kinematic
              Moods
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Meet <span className="text-primary">Logy</span> — Neural Brain-Bot
            &amp; Avatar Lab
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl">
            Every sphere and synaptic link is a live kinematic node—test 3D
            cursor parallax, rotating orbital spheres, zero-G sphere separation
            on disconnect, iris shutters, and custom WebP avatars.
          </p>
        </div>

        <Button
          onClick={() => setPickerOpen(true)}
          className="gap-2 w-full sm:w-auto shrink-0"
          data-testid="open-avatar-picker-lab-btn"
        >
          <Sparkles className="h-4 w-4" />
          Open Avatar Picker Modal
        </Button>
      </div>

      {/* Row 1: Mascot Stage + Live Auth Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Module 1: Interactive Stage & Mood Controller */}
        <Card className="lg:col-span-7 border-primary/20 bg-card/60 backdrop-blur-md flex flex-col">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base sm:text-lg">
              <span>1. Interactive Mascot Stage &amp; Physics</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setStageMood((prev) =>
                      prev === 'disconnected' ? 'idle' : 'disconnected',
                    )
                  }
                  className={cn(
                    'rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer',
                    stageMood === 'disconnected'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                      : 'border-orange-500/40 bg-orange-500/15 text-orange-400 hover:bg-orange-500/25',
                  )}
                  data-testid="toggle-disconnect-btn"
                >
                  {stageMood === 'disconnected'
                    ? '⚡ Reconnect Spheres'
                    : '🔌 Simulate Disconnect'}
                </button>
                <Badge variant="outline" className="font-mono text-xs shrink-0">
                  Mood: {stageMood}
                </Badge>
              </div>
            </CardTitle>
            <CardDescription>
              Move your cursor for 3D parallax, click Logy for radial shockwaves
              (1x, 3x, 5x), or trigger Disconnect to watch the spheres separate.
            </CardDescription>
          </CardHeader>
          <CardContent className="@container flex-1 flex flex-col justify-between gap-6">
            {/* Stage Canvas */}
            <div className="relative flex flex-col items-center justify-center min-h-[260px] sm:min-h-[290px] rounded-2xl border border-primary/15 bg-obsidian/85 dark:bg-obsidian/65 px-4 pt-12 pb-6 sm:px-8 overflow-hidden">
              <LogyMascot
                mood={stageMood}
                size={stageSize}
                trackCursor={trackCursor}
                useClassicCodeEyesInIdle={classicCodeEyes}
                speechText={customBubble.trim() || null}
                onPoke={(count, moodAfterPoke, quip) => {
                  setPokeLog(`Poke #${count} (${moodAfterPoke}): "${quip}"`);
                }}
              />
              <p className="mt-5 max-w-lg font-mono text-xs text-muted-foreground text-center leading-relaxed break-words">
                {pokeLog}
              </p>
            </div>

            {/* Mood Selector Grid */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Select Mood Preset
                </Label>
                <button
                  type="button"
                  onClick={() => setClassicCodeEyes((prev) => !prev)}
                  className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                  data-testid="toggle-classic-code-eyes"
                >
                  Idle Eyes:{' '}
                  {classicCodeEyes ? '>_ {/} Native Code' : '|  | Minimal Pipe'}
                </button>
              </div>
              <div className="grid grid-cols-1 @[350px]:grid-cols-2 @[520px]:grid-cols-3 gap-2.5">
                {ALL_MOODS.map((item) => {
                  const isSelected = stageMood === item.mood;
                  const asciiDisplay =
                    item.mood === 'idle'
                      ? classicCodeEyes
                        ? '>_ {/}'
                        : '|  |'
                      : item.ascii;

                  return (
                    <button
                      key={item.mood}
                      type="button"
                      onClick={() => setStageMood(item.mood)}
                      data-testid={`stage-mood-${item.mood}`}
                      className={cn(
                        'group relative flex flex-col justify-between gap-1.5 rounded-xl border p-2.5 sm:p-3 text-left transition-all cursor-pointer min-w-0 overflow-hidden outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                        isSelected
                          ? 'border-primary bg-primary text-primary-foreground shadow-md shadow-primary/25 ring-2 ring-primary/35'
                          : 'border-border/70 bg-background/45 hover:border-primary/40 hover:bg-accent/40 text-foreground',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                        <span className="font-mono text-xs font-bold truncate">
                          {item.label}
                        </span>
                        <span
                          className={cn(
                            'shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tracking-tight',
                            isSelected
                              ? 'bg-obsidian/25 text-primary-foreground'
                              : 'bg-muted/80 text-primary border border-border/60',
                          )}
                        >
                          {asciiDisplay}
                        </span>
                      </div>
                      <p
                        className={cn(
                          'text-[11px] leading-snug whitespace-normal break-words line-clamp-2',
                          isSelected
                            ? 'text-primary-foreground/90'
                            : 'text-muted-foreground',
                        )}
                      >
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Controls: Size + Speech Override + Cursor Tracking */}
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-4 pt-4 border-t border-border/50 items-end">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <Label className="font-semibold">
                    Mascot Size ({stageSize}px)
                  </Label>
                  <button
                    type="button"
                    onClick={() => setTrackCursor((prev) => !prev)}
                    className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                  >
                    Cursor Track: {trackCursor ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="flex h-9 items-center">
                  <Slider
                    value={[stageSize]}
                    min={56}
                    max={200}
                    step={4}
                    onValueChange={(vals) => setStageSize(vals[0] ?? 148)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="custom-bubble" className="text-xs font-semibold">
                  Custom Speech Bubble Override
                </Label>
                <Input
                  id="custom-bubble"
                  placeholder="Type custom speech bubble text..."
                  value={customBubble}
                  onChange={(e) => setCustomBubble(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Module 2: Live Auth Reaction Simulator */}
        <Card className="lg:col-span-5 border-primary/20 bg-card/60 backdrop-blur-md flex flex-col">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base sm:text-lg">
              <span>2. Auth Form Reaction Simulator</span>
              <Badge variant="outline" className="font-mono text-xs shrink-0">
                Mood: {authMood}
              </Badge>
            </CardTitle>
            <CardDescription>
              Type an email to see eye-tracking, focus Password to lock the
              privacy shutter (`= =`), and toggle the eye icon to test cheeky
              peek (`- o`).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-5">
            <div className="flex-1 flex flex-col items-center justify-center min-h-[210px] rounded-2xl border border-border/60 bg-obsidian/85 dark:bg-obsidian/65 px-4 pt-12 pb-6">
              <LogyMascot
                mood={authMood}
                size={112}
                lookAtOffset={authLookOffset}
                speechText={authSpeech}
              />
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="sim-email" className="text-xs font-semibold">
                  Email (Focus &amp; type to steer Logy&apos;s eyes)
                </Label>
                <Input
                  id="sim-email"
                  data-testid="sim-auth-email"
                  placeholder="architect@logyxcode.dev"
                  value={simEmail}
                  onFocus={() => {
                    setSimFocusedField('email');
                    setSimError(false);
                    setSimSuccess(false);
                  }}
                  onBlur={() => setSimFocusedField(null)}
                  onChange={(e) => {
                    setSimEmail(e.target.value);
                    setSimError(false);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-password" className="text-xs font-semibold">
                  Password (Focus to cover visor, toggle eye to peek)
                </Label>
                <div className="relative">
                  <Input
                    id="sim-password"
                    data-testid="sim-auth-password"
                    type={simShowPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={simPassword}
                    onFocus={() => {
                      setSimFocusedField('password');
                      setSimError(false);
                      setSimSuccess(false);
                    }}
                    onBlur={() => setSimFocusedField(null)}
                    onChange={(e) => {
                      setSimPassword(e.target.value);
                      setSimError(false);
                    }}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    data-testid="sim-auth-toggle-password"
                    onClick={() => setSimShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={
                      simShowPassword ? 'Hide password' : 'Show password'
                    }
                  >
                    {simShowPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs font-mono"
                  onClick={() => {
                    setSimError(true);
                    setSimSuccess(false);
                  }}
                >
                  Simulate Error (× ×)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 text-xs font-mono"
                  onClick={() => {
                    setSimSuccess(true);
                    setSimError(false);
                  }}
                >
                  Simulate Login (^ ^)
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Module 3: 12 Curated Mascot Profile Pictures & Deterministic Seed Lab */}
      <Card className="border-primary/20 bg-card/60 backdrop-blur-md">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">
                3. Custom Mascot Profile Pictures &amp; Auto-Assignment Lab
              </CardTitle>
              <CardDescription>
                Every user without a custom photo is automatically assigned a
                deterministic Logy persona from their email/ID, or can choose
                any persona from the picker.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const random = getRandomMascotAvatar(activeAvatarUri);
                  setManualAvatarUri(random.dataUri);
                }}
                className="gap-1.5"
              >
                <Dices className="h-4 w-4 text-primary" />
                Surprise Me
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setPickerOpen(true)}
                className="gap-1.5"
              >
                <Wand2 className="h-4 w-4" />
                Launch Picker Modal
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="@container space-y-6">
          {/* Deterministic Seed Tester + Live UI Context Previews */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-xl border border-border/60 bg-background/50 p-4">
            <div className="lg:col-span-5 space-y-2 min-w-0">
              <Label htmlFor="seed-input" className="text-xs font-semibold">
                Test Auto-Assigned Seed (User Email / ID / Name)
              </Label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <Input
                  id="seed-input"
                  value={seedInput}
                  onChange={(e) => {
                    setSeedInput(e.target.value);
                    setManualAvatarUri(null);
                  }}
                  placeholder="Type any email or username..."
                  className="min-w-0 flex-1"
                />
                {manualAvatarUri && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setManualAvatarUri(null)}
                    className="shrink-0"
                  >
                    Reset to Seed
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground break-words">
                Active Persona:{' '}
                <strong className="text-foreground">{activePreset.name}</strong>{' '}
                ({activePreset.tagline})
              </p>
            </div>

            {/* Simulated UI Previews (Sidebar NavUser, Kanban Assignee, Comment) */}
            <div className="lg:col-span-7 @container grid grid-cols-1 @[420px]:grid-cols-2 @[640px]:grid-cols-3 gap-3">
              {/* Preview A: Sidebar NavUser Pill */}
              <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-card p-2.5 min-w-0 overflow-hidden">
                <Avatar className="h-9 w-9 rounded-lg shrink-0">
                  <AvatarImage src={activeAvatarUri} alt={activePreset.name} />
                  <AvatarFallback>LY</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">
                    {seedInput.split('@')[0] || 'Developer'}
                  </p>
                  <p className="truncate font-mono text-[10px] text-primary">
                    Sidebar nav-user
                  </p>
                </div>
              </div>

              {/* Preview B: Kanban Ticket Card */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card p-2.5 min-w-0 overflow-hidden">
                <div className="space-y-0.5 min-w-0">
                  <Badge
                    variant="secondary"
                    className="text-[9px] font-mono px-1.5 py-0"
                  >
                    HIGH
                  </Badge>
                  <p className="truncate text-xs font-medium">
                    Kanban Assignee
                  </p>
                </div>
                <Avatar className="h-7 w-7 rounded-full ring-2 ring-primary/30 shrink-0">
                  <AvatarImage src={activeAvatarUri} alt={activePreset.name} />
                  <AvatarFallback>LY</AvatarFallback>
                </Avatar>
              </div>

              {/* Preview C: Profile Hero Badge */}
              <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-card p-2.5 min-w-0 overflow-hidden @[420px]:col-span-2 @[640px]:col-span-1">
                <Avatar className="h-10 w-10 rounded-xl ring-2 ring-primary/30 shrink-0">
                  <AvatarImage src={activeAvatarUri} alt={activePreset.name} />
                  <AvatarFallback>LY</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px] px-1.5 py-0 max-w-full truncate">
                    <UserCheck className="mr-1 h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{activePreset.badge}</span>
                  </Badge>
                  <p className="truncate text-[11px] text-muted-foreground mt-0.5">
                    Profile Hero
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* All Mascot Personas & Mood Presets Showcase */}
          <div className="grid grid-cols-2 @[440px]:grid-cols-3 @[660px]:grid-cols-5 gap-3">
            {MASCOT_AVATARS.map((preset) => {
              const isCurrent = activeAvatarUri === preset.dataUri;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setManualAvatarUri(preset.dataUri)}
                  className={cn(
                    'group flex flex-col items-center justify-between gap-2.5 rounded-xl border p-3 text-center transition-all cursor-pointer min-w-0 overflow-hidden',
                    isCurrent
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/30 shadow-md'
                      : 'border-border/60 bg-background/40 hover:border-primary/40 hover:bg-accent/30',
                  )}
                >
                  <Avatar className="h-16 w-16 rounded-2xl transition-transform duration-200 group-hover:scale-105 shadow shrink-0">
                    <AvatarImage src={preset.dataUri} alt={preset.name} />
                    <AvatarFallback>LY</AvatarFallback>
                  </Avatar>
                  <div className="space-y-1 w-full min-w-0">
                    <Badge
                      variant="outline"
                      className="font-mono text-[9px] px-1.5 py-0 max-w-full truncate"
                    >
                      {preset.badge}
                    </Badge>
                    <p className="text-xs font-semibold text-foreground truncate">
                      {preset.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground leading-snug line-clamp-2 break-words">
                      {preset.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Module 4: Contextual Empty & Error State Gallery */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight">
            4. Contextual Empty &amp; Error State Previews
          </h2>
          <p className="text-sm text-muted-foreground">
            How Logy appears inside the Document Editor empty state, Empty Trash
            Bin, 403 Access Restricted, and Connection Error screens.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <Card className="border-border/60 bg-card/50 h-full">
            <CardContent className="flex flex-col items-center justify-between text-center p-6 h-full gap-4">
              <div className="flex flex-col items-center gap-3">
                <LogyMascot mood="idle" size={76} enableIdleSleep />
                <h3 className="font-semibold text-sm">Editor Empty State</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tracks cursor while waiting for you to open or create a doc,
                  and dozes off after 20s of inactivity.
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                <MousePointerClick className="mr-1 h-3 w-3" /> Pokeable
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50 h-full">
            <CardContent className="flex flex-col items-center justify-between text-center p-6 h-full gap-4">
              <div className="flex flex-col items-center gap-3">
                <LogyMascot mood="happy" size={76} />
                <h3 className="font-semibold text-sm">Empty Trash Bin</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Celebrates a clean workspace when the trash bin has zero
                  deleted items.
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: happy (^ ^)
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50 h-full">
            <CardContent className="flex flex-col items-center justify-between text-center p-6 h-full gap-4">
              <div className="flex flex-col items-center gap-3">
                <LogyMascot mood="guarded" size={76} />
                <h3 className="font-semibold text-sm">403 Access Restricted</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Guards restricted workspace resources with pinching brackets
                  and an outer cortex shield.
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: guarded (&gt; &lt;)
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50 h-full">
            <CardContent className="flex flex-col items-center justify-between text-center p-6 h-full gap-4">
              <div className="flex flex-col items-center gap-3">
                <LogyMascot mood="disconnected" size={76} />
                <h3 className="font-semibold text-sm">
                  Offline / Disconnected
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Hemispheres split apart, neural links rupture into sparks, and
                  spheres float in zero-gravity until reconnected.
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: disconnected (! ×)
              </Badge>
            </CardContent>
          </Card>
        </div>
      </div>

      <AvatarPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        currentAvatar={activeAvatarUri}
        userSeed={seedInput}
        userName={seedInput}
        onAvatarUpdated={(newUri) => setManualAvatarUri(newUri)}
      />
    </div>
  );
}
