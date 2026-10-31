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

const ALL_MOODS: readonly { mood: LogyMood; label: string; desc: string }[] = [
  {
    mood: 'idle',
    label: 'Idle (>_ {/} / | |)',
    desc: 'Tracks cursor, blinks & subtle synapse pulse',
  },
  {
    mood: 'loading',
    label: 'Loading (◌ ◌)',
    desc: 'Eye spinners + sequential 0→28 node fill',
  },
  {
    mood: 'thinking',
    label: 'Thinking (~ ?)',
    desc: 'Thought wave + L⇄R hemisphere ping-pong',
  },
  {
    mood: 'happy',
    label: 'Happy (^ ^)',
    desc: 'Hopping carets + concentric cortex ripple',
  },
  {
    mood: 'password-hidden',
    label: 'Password Cover (= =)',
    desc: 'Clamped bars + X-lattice privacy web',
  },
  {
    mood: 'password-peek',
    label: 'Password Peek (- o)',
    desc: 'Left socket shielded + right eye scanning',
  },
  {
    mood: 'dizzy',
    label: 'Dizzy (~ ~)',
    desc: '3+ pokes • Tildes + orbiting ring vortex',
  },
  {
    mood: 'overclock',
    label: 'Overclock (+ +)',
    desc: '5+ pokes • Spinning + & all 28 nodes firing',
  },
  {
    mood: 'sleeping',
    label: 'Sleeping (- -)',
    desc: 'Drifting dashes + floating zZ tokens',
  },
  {
    mood: 'guarded',
    label: 'Guarded (> <)',
    desc: 'Pinching brackets + outer cortex shield',
  },
  {
    mood: 'error',
    label: 'Error (× ×)',
    desc: 'Flashing × × + alternating fault nodes',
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
    <div className="space-y-10 pb-16">
      {/* Hero Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge className="bg-primary/15 text-primary border-primary/30 font-mono text-xs">
              INTERACTIVE SANDBOX
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Logy v1.0 • 12 Personas • 10 Moods
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Meet <span className="text-primary">Logy</span> — Neural Brain-Bot
            &amp; Avatar Lab
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl">
            Test every mascot mood, cursor-tracking physics, rapid-poke easter
            eggs, auth password peek/cover reactions, and deterministic mascot
            profile pictures in one place.
          </p>
        </div>

        <Button
          onClick={() => setPickerOpen(true)}
          className="gap-2 shrink-0"
          data-testid="open-avatar-picker-lab-btn"
        >
          <Sparkles className="h-4 w-4" />
          Open Avatar Picker Modal
        </Button>
      </div>

      {/* Row 1: Mascot Stage + Live Auth Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Module 1: Interactive Stage & Mood Controller */}
        <Card className="lg:col-span-7 border-primary/20 bg-card/60 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>1. Interactive Mascot Stage &amp; Physics</span>
              <Badge variant="outline" className="font-mono text-xs">
                Mood: {stageMood}
              </Badge>
            </CardTitle>
            <CardDescription>
              Move your cursor around the stage or click Logy rapidly (1x, 3x,
              5x) to trigger poke escalation gags.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Stage Canvas */}
            <div className="relative flex flex-col items-center justify-center min-h-[260px] rounded-2xl border border-primary/15 bg-zinc-950/60 p-8 overflow-hidden">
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
              <p className="mt-4 font-mono text-xs text-muted-foreground text-center">
                {pokeLog}
              </p>
            </div>

            {/* Mood Selector Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Select Mood Preset
                </Label>
                <button
                  type="button"
                  onClick={() => setClassicCodeEyes((prev) => !prev)}
                  className="font-mono text-[11px] text-primary underline cursor-pointer"
                  data-testid="toggle-classic-code-eyes"
                >
                  Idle Eyes:{' '}
                  {classicCodeEyes ? '>_ {/} Native Code' : '|  | Minimal Pipe'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALL_MOODS.map((item) => (
                  <Button
                    key={item.mood}
                    type="button"
                    size="sm"
                    variant={stageMood === item.mood ? 'solid' : 'outline'}
                    onClick={() => setStageMood(item.mood)}
                    className="h-auto py-2 px-2.5 flex flex-col items-start text-left gap-0.5"
                    data-testid={`stage-mood-${item.mood}`}
                  >
                    <span className="font-mono text-[11px] font-bold leading-tight">
                      {item.label}
                    </span>
                    <span className="text-[10px] opacity-75 font-normal line-clamp-1">
                      {item.desc}
                    </span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Controls: Size + Speech Override + Cursor Tracking */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/50">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <Label>Mascot Size ({stageSize}px)</Label>
                  <button
                    type="button"
                    onClick={() => setTrackCursor((prev) => !prev)}
                    className="font-mono text-[11px] text-primary underline cursor-pointer"
                  >
                    Cursor Track: {trackCursor ? 'ON' : 'OFF'}
                  </button>
                </div>
                <Slider
                  value={[stageSize]}
                  min={56}
                  max={200}
                  step={4}
                  onValueChange={(vals) => setStageSize(vals[0] ?? 148)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-bubble" className="text-xs">
                  Custom Speech Bubble Override
                </Label>
                <Input
                  id="custom-bubble"
                  placeholder="Type custom speech bubble text..."
                  value={customBubble}
                  onChange={(e) => setCustomBubble(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Module 2: Live Auth Reaction Simulator */}
        <Card className="lg:col-span-5 border-primary/20 bg-card/60 backdrop-blur-md">
          <CardHeader>
            <CardTitle>2. Auth Form Reaction Simulator</CardTitle>
            <CardDescription>
              Type an email to see eye-tracking, focus Password to see privacy
              shield `[# #]`, and click the eye icon to test cheeky peek `[o #]`.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col items-center justify-center rounded-xl border border-border/60 bg-background/60 pt-10 pb-4">
              <LogyMascot
                mood={authMood}
                size={96}
                lookAtOffset={authLookOffset}
                speechText={authSpeech}
              />
            </div>

            <div className="space-y-3">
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

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSimError(true);
                    setSimSuccess(false);
                  }}
                >
                  Simulate Error (x_x)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSimSuccess(true);
                    setSimError(false);
                  }}
                >
                  Simulate Login (^_^)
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
            <div>
              <CardTitle>
                3. Custom Mascot Profile Pictures &amp; Auto-Assignment Lab
              </CardTitle>
              <CardDescription>
                Every user without a custom photo is automatically assigned a
                deterministic Logy persona from their email/ID, or can choose
                any persona from the picker.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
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
        <CardContent className="space-y-6">
          {/* Deterministic Seed Tester + Live UI Context Previews */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-xl border border-border/60 bg-background/50 p-4">
            <div className="lg:col-span-5 space-y-2">
              <Label htmlFor="seed-input" className="text-xs font-semibold">
                Test Auto-Assigned Seed (User Email / ID / Name)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="seed-input"
                  value={seedInput}
                  onChange={(e) => {
                    setSeedInput(e.target.value);
                    setManualAvatarUri(null);
                  }}
                  placeholder="Type any email or username..."
                />
                {manualAvatarUri && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setManualAvatarUri(null)}
                  >
                    Reset to Seed
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Active Persona:{' '}
                <strong className="text-foreground">{activePreset.name}</strong>{' '}
                ({activePreset.tagline})
              </p>
            </div>

            {/* Simulated UI Previews (Sidebar NavUser, Kanban Assignee, Comment) */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Preview A: Sidebar NavUser Pill */}
              <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-card p-2.5">
                <Avatar className="h-9 w-9 rounded-lg">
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
              <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card p-2.5">
                <div className="space-y-0.5">
                  <Badge
                    variant="secondary"
                    className="text-[9px] font-mono px-1.5 py-0"
                  >
                    HIGH
                  </Badge>
                  <p className="text-xs font-medium">Kanban Assignee</p>
                </div>
                <Avatar className="h-7 w-7 rounded-full ring-2 ring-primary/30">
                  <AvatarImage src={activeAvatarUri} alt={activePreset.name} />
                  <AvatarFallback>LY</AvatarFallback>
                </Avatar>
              </div>

              {/* Preview C: Profile Hero Badge */}
              <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-card p-2.5">
                <Avatar className="h-10 w-10 rounded-xl ring-2 ring-primary/30">
                  <AvatarImage src={activeAvatarUri} alt={activePreset.name} />
                  <AvatarFallback>LY</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px] px-1.5 py-0">
                    <UserCheck className="mr-1 h-2.5 w-2.5" />
                    {activePreset.badge}
                  </Badge>
                  <p className="truncate text-[11px] text-muted-foreground mt-0.5">
                    Profile Hero
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* All 12 Mascot Personas Showcase */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {MASCOT_AVATARS.map((preset) => {
              const isCurrent = activeAvatarUri === preset.dataUri;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setManualAvatarUri(preset.dataUri)}
                  className={`group flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/30 shadow-md'
                      : 'border-border/60 bg-background/40 hover:border-primary/40'
                  }`}
                >
                  <Avatar className="h-16 w-16 rounded-2xl transition-transform duration-200 group-hover:scale-105 shadow">
                    <AvatarImage src={preset.dataUri} alt={preset.name} />
                    <AvatarFallback>LY</AvatarFallback>
                  </Avatar>
                  <div className="space-y-0.5">
                    <Badge
                      variant="outline"
                      className="font-mono text-[9px] px-1.5 py-0"
                    >
                      {preset.badge}
                    </Badge>
                    <p className="text-xs font-semibold text-foreground pt-0.5">
                      {preset.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground line-clamp-2">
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
          <h2 className="text-xl font-bold tracking-tight">
            4. Contextual Empty &amp; Error State Previews
          </h2>
          <p className="text-sm text-muted-foreground">
            How Logy appears inside the Document Editor empty state, Empty Trash
            Bin, 403 Access Restricted, and Connection Error screens.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-border/60 bg-card/50">
            <CardContent className="flex flex-col items-center text-center p-6 space-y-3">
              <LogyMascot mood="idle" size={76} enableIdleSleep />
              <h3 className="font-semibold text-sm">Editor Empty State</h3>
              <p className="text-xs text-muted-foreground">
                Tracks cursor while waiting for you to open or create a doc, and
                dozes off after 20s of inactivity.
              </p>
              <Badge variant="secondary" className="font-mono text-[10px]">
                <MousePointerClick className="mr-1 h-3 w-3" /> Pokeable
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50">
            <CardContent className="flex flex-col items-center text-center p-6 space-y-3">
              <LogyMascot mood="happy" size={76} />
              <h3 className="font-semibold text-sm">Empty Trash Bin</h3>
              <p className="text-xs text-muted-foreground">
                Celebrates a clean workspace when the trash bin has zero deleted
                items.
              </p>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: happy (^_^)
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50">
            <CardContent className="flex flex-col items-center text-center p-6 space-y-3">
              <LogyMascot mood="guarded" size={76} />
              <h3 className="font-semibold text-sm">403 Access Restricted</h3>
              <p className="text-xs text-muted-foreground">
                Guards restricted workspace resources with a stern visor and
                holographic shield.
              </p>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: guarded (&gt;_&lt;)
              </Badge>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/50">
            <CardContent className="flex flex-col items-center text-center p-6 space-y-3">
              <LogyMascot mood="error" size={76} />
              <h3 className="font-semibold text-sm">Connection Error</h3>
              <p className="text-xs text-muted-foreground">
                Reacts to offline or failed GraphQL queries with a `x_x` visor
                and retry prompt.
              </p>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Mood: error (x_x)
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
