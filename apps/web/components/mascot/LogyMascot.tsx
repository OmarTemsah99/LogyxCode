'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import {
  LOGY_LEFT_HEMISPHERE_PATH,
  LOGY_RIGHT_HEMISPHERE_PATH,
  LOGY_CODE_PATHS,
} from '@/lib/mascot-avatars';

export type MascotMood =
  | 'idle'
  | 'loading'
  | 'thinking'
  | 'happy'
  | 'password-hidden'
  | 'password-peek'
  | 'error'
  | 'guarded'
  | 'sleeping'
  | 'dizzy'
  | 'overclock';

export type LogyMood = MascotMood;

export interface LogyMascotProps {
  /** Current emotional / functional state of the LogyxCode neural brain mascot */
  mood?: MascotMood;
  /** Pixel width/height of the mascot (default 96) */
  size?: number;
  /** Enable global mouse cursor eye-tracking inside the brain's eye sockets (default true) */
  trackCursor?: boolean;
  /** Optional explicit normalized look offset (-1..1) e.g. when tracking input text length */
  lookAtOffset?: { x: number; y: number } | null;
  /** Allow clicking/poking the logo mascot for reactions & developer quips (default true) */
  interactive?: boolean;
  /** Automatically enter sleep mode after 20s of pointer inactivity (default false) */
  enableIdleSleep?: boolean;
  /** Show the classic >_ {/} code symbols in idle mode instead of capsule/ASCII eyes (default false) */
  useClassicCodeEyesInIdle?: boolean;
  /** Optional speech bubble text override */
  speechText?: string | null;
  /** Additional wrapper className */
  className?: string;
  /** Callback fired when the user pokes/clicks the mascot */
  onPoke?: (pokeCount: number, activeMood: MascotMood, quip: string) => void;
}

const DEV_QUIPS = [
  '>_ Neural core online!',
  '// 0 bugs found (probably)',
  'git push --force? Never.',
  '{/} Synapses linked!',
  'LGTM! Ship it 🚀',
  'Ctrl+S is my cardio',
  'AES-256-GCM locked 🔒',
  'All 26 nodes firing ✨',
];

/**
 * Exact 1:1 coordinates of the circular neural spheres on LogyxCodeLogo (viewBox="0 0 40 40")
 * Ordered in a continuous loop around the Left and Right hemispheres so sequential
 * loading/connecting animations trace the real brain topology.
 */
export const BRAIN_NEURAL_SPHERES = [
  // Inner Left Eye Ring (surrounding Left Eye Socket at 15.5, 20.0)
  { id: 'nl-eye-tr', x: 18.4, y: 12.9, ring: 'inner-left' },
  { id: 'nl-eye-tl', x: 10.2, y: 16.3, ring: 'inner-left' },
  { id: 'nl-eye-bl', x: 10.2, y: 23.7, ring: 'inner-left' },
  { id: 'nl-eye-br', x: 18.4, y: 27.1, ring: 'inner-left' },

  // Inner Right Eye Ring (surrounding Right Eye Socket at 24.0, 20.0)
  { id: 'nr-eye-tl', x: 21.6, y: 12.9, ring: 'inner-right' },
  { id: 'nr-eye-tr', x: 29.8, y: 16.3, ring: 'inner-right' },
  { id: 'nr-eye-br', x: 29.8, y: 23.7, ring: 'inner-right' },
  { id: 'nr-eye-bl', x: 21.6, y: 27.1, ring: 'inner-right' },

  // Outer Left Cortex Spheres
  { id: 'nl-top', x: 14.8, y: 1.1, ring: 'outer-left' },
  { id: 'nl-upper', x: 12.4, y: 7.8, ring: 'outer-left' },
  { id: 'nl-ul', x: 8.0, y: 4.4, ring: 'outer-left' },
  { id: 'nl-ml', x: 4.2, y: 11.8, ring: 'outer-left' },
  { id: 'nl-mid-hub', x: 8.4, y: 20.0, ring: 'outer-left' },
  { id: 'nl-mid', x: 1.2, y: 20.0, ring: 'outer-left' },
  { id: 'nl-ll', x: 4.2, y: 28.2, ring: 'outer-left' },
  { id: 'nl-lower', x: 11.5, y: 31.7, ring: 'outer-left' },
  { id: 'nl-bl', x: 6.0, y: 34.0, ring: 'outer-left' },
  { id: 'nl-bot', x: 14.2, y: 38.8, ring: 'outer-left' },

  // Outer Right Cortex Spheres
  { id: 'nr-top', x: 25.2, y: 1.1, ring: 'outer-right' },
  { id: 'nr-upper', x: 27.6, y: 7.8, ring: 'outer-right' },
  { id: 'nr-ur', x: 32.0, y: 4.4, ring: 'outer-right' },
  { id: 'nr-mr', x: 35.8, y: 11.8, ring: 'outer-right' },
  { id: 'nr-mid-hub', x: 31.6, y: 20.0, ring: 'outer-right' },
  { id: 'nr-mid', x: 38.8, y: 20.0, ring: 'outer-right' },
  { id: 'nr-lr', x: 35.8, y: 28.2, ring: 'outer-right' },
  { id: 'nr-lower', x: 28.5, y: 31.7, ring: 'outer-right' },
  { id: 'nr-br', x: 34.0, y: 34.0, ring: 'outer-right' },
  { id: 'nr-bot', x: 25.8, y: 38.8, ring: 'outer-right' },
] as const;

/**
 * Sequential neural axon segments connecting the spheres around the eyes and cortex.
 * During `loading` / `thinking`, these segments progressively ignite one after another!
 */
export const BRAIN_AXON_SEGMENTS = [
  // 1. Left Eye Socket Neural Ring
  { from: [18.4, 12.9], to: [10.2, 16.3] },
  { from: [10.2, 16.3], to: [10.2, 23.7] },
  { from: [10.2, 23.7], to: [18.4, 27.1] },
  // 2. Cross-Hemisphere Corpus Callosum Bridges
  { from: [18.4, 12.9], to: [21.6, 12.9] },
  { from: [18.4, 27.1], to: [21.6, 27.1] },
  // 3. Right Eye Socket Neural Ring
  { from: [21.6, 12.9], to: [29.8, 16.3] },
  { from: [29.8, 16.3], to: [29.8, 23.7] },
  { from: [29.8, 23.7], to: [21.6, 27.1] },
  // 4. Upper Cortex Radiations
  { from: [18.4, 12.9], to: [12.4, 7.9] },
  { from: [12.4, 7.9], to: [14.8, 1.1] },
  { from: [12.4, 7.9], to: [8.1, 4.3] },
  { from: [21.6, 12.9], to: [27.6, 7.9] },
  { from: [27.6, 7.9], to: [25.2, 1.1] },
  { from: [27.6, 7.9], to: [31.9, 4.3] },
  // 5. Lateral Cortex Radiations
  { from: [10.2, 16.3], to: [4.2, 11.8] },
  { from: [4.2, 11.8], to: [1.2, 20.0] },
  { from: [1.2, 20.0], to: [4.2, 28.2] },
  { from: [29.8, 16.3], to: [35.8, 11.8] },
  { from: [35.8, 11.8], to: [38.8, 20.0] },
  { from: [38.8, 20.0], to: [35.8, 28.2] },
  // 6. Lower Cortex Radiations & Crown/Base Bridges
  { from: [10.2, 23.7], to: [11.5, 31.6] },
  { from: [11.5, 31.6], to: [6.0, 34.0] },
  { from: [11.5, 31.6], to: [14.2, 38.8] },
  { from: [29.8, 23.7], to: [28.5, 31.6] },
  { from: [28.5, 31.6], to: [34.0, 34.0] },
  { from: [28.5, 31.6], to: [25.8, 38.8] },
  { from: [14.8, 1.1], to: [25.2, 1.1] },
  { from: [14.2, 38.8], to: [25.8, 38.8] },
] as const;

// Eye socket centers in the 0..40 LogyxCodeLogo coordinate space
const LEFT_EYE_CENTER = { x: 15.3, y: 20.0 };
const RIGHT_EYE_CENTER = { x: 24.3, y: 20.0 };

export function LogyMascot({
  mood = 'idle',
  size = 96,
  trackCursor = true,
  lookAtOffset = null,
  interactive = true,
  enableIdleSleep = false,
  useClassicCodeEyesInIdle = true,
  speechText = null,
  className,
  onPoke,
}: LogyMascotProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const uid = React.useId().replace(/:/g, '');

  const [eyeOffset, setEyeOffset] = React.useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isBlinking, setIsBlinking] = React.useState(false);
  const [pokeCount, setPokeCount] = React.useState(0);
  const [pokeMood, setPokeMood] = React.useState<MascotMood | null>(null);
  const [quip, setQuip] = React.useState<string | null>(null);
  const [isAutoSleeping, setIsAutoSleeping] = React.useState(false);
  // Step counter for state-specific neural animations
  const [loadStep, setLoadStep] = React.useState(0);

  const pokeResetTimeoutRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const pokeWindowTimeoutRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const effectiveMood: MascotMood =
    pokeMood ?? (isAutoSleeping && mood === 'idle' ? 'sleeping' : mood);

  // State-specific neural animation ticker (loading, thinking, dizzy, happy, error, overclock)
  React.useEffect(() => {
    if (
      effectiveMood === 'idle' ||
      effectiveMood === 'sleeping' ||
      effectiveMood === 'password-hidden' ||
      effectiveMood === 'password-peek' ||
      effectiveMood === 'guarded'
    ) {
      setLoadStep(0);
      return;
    }

    const intervalMs =
      effectiveMood === 'overclock'
        ? 60
        : effectiveMood === 'dizzy'
          ? 90
          : effectiveMood === 'loading'
            ? 105
            : effectiveMood === 'thinking'
              ? 360
              : 320;

    const timer = setInterval(() => {
      setLoadStep((prev) => (prev + 1) % (BRAIN_AXON_SEGMENTS.length + 4));
    }, intervalMs);

    return () => clearInterval(timer);
  }, [effectiveMood]);

  // Natural periodic blink in idle/guarded states
  React.useEffect(() => {
    if (effectiveMood !== 'idle' && effectiveMood !== 'guarded') {
      setIsBlinking(false);
      return;
    }

    const interval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 140);
    }, 3200);

    return () => clearInterval(interval);
  }, [effectiveMood]);

  // Cursor eye-tracking inside the brain's natural eye chambers
  React.useEffect(() => {
    if (lookAtOffset) {
      setEyeOffset({
        x: Math.max(-1, Math.min(1, lookAtOffset.x)) * 1.9,
        y: Math.max(-1, Math.min(1, lookAtOffset.y)) * 1.5,
      });
      return;
    }

    if (
      !trackCursor ||
      effectiveMood === 'password-hidden' ||
      effectiveMood === 'sleeping'
    ) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;
      const maxDist = 240;
      const normX = Math.max(-1, Math.min(1, dx / maxDist));
      const normY = Math.max(-1, Math.min(1, dy / maxDist));
      setEyeOffset({ x: normX * 1.9, y: normY * 1.5 });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [trackCursor, lookAtOffset, effectiveMood]);

  // 20-second idle sleep detector
  React.useEffect(() => {
    if (!enableIdleSleep) {
      setIsAutoSleeping(false);
      return;
    }

    let sleepTimer: ReturnType<typeof setTimeout> | null = null;
    const resetSleepTimer = () => {
      setIsAutoSleeping(false);
      if (sleepTimer) clearTimeout(sleepTimer);
      sleepTimer = setTimeout(() => {
        setIsAutoSleeping(true);
      }, 20000);
    };

    resetSleepTimer();
    window.addEventListener('mousemove', resetSleepTimer, { passive: true });
    window.addEventListener('keydown', resetSleepTimer, { passive: true });

    return () => {
      if (sleepTimer) clearTimeout(sleepTimer);
      window.removeEventListener('mousemove', resetSleepTimer);
      window.removeEventListener('keydown', resetSleepTimer);
    };
  }, [enableIdleSleep]);

  // Cleanup poke timers
  React.useEffect(() => {
    return () => {
      if (pokeResetTimeoutRef.current)
        clearTimeout(pokeResetTimeoutRef.current);
      if (pokeWindowTimeoutRef.current)
        clearTimeout(pokeWindowTimeoutRef.current);
    };
  }, []);

  const handlePoke = () => {
    if (!interactive) return;

    setIsAutoSleeping(false);
    const nextCount = pokeCount + 1;
    setPokeCount(nextCount);

    let nextPokeMood: MascotMood = 'happy';
    let nextQuip =
      DEV_QUIPS[nextCount % DEV_QUIPS.length] ?? '>_ Neural core online!';

    if (nextCount >= 5) {
      nextPokeMood = 'overclock';
      nextQuip = 'OVERCLOCKED: All 26 nodes firing! ⚡';
    } else if (nextCount >= 3) {
      nextPokeMood = 'dizzy';
      nextQuip = '@_@ Stack overflow in hemisphere L!';
    }

    setPokeMood(nextPokeMood);
    setQuip(nextQuip);
    onPoke?.(nextCount, nextPokeMood, nextQuip);

    if (pokeResetTimeoutRef.current) clearTimeout(pokeResetTimeoutRef.current);
    if (pokeWindowTimeoutRef.current)
      clearTimeout(pokeWindowTimeoutRef.current);

    pokeResetTimeoutRef.current = setTimeout(() => {
      setPokeMood(null);
      setQuip(null);
    }, 2600);

    pokeWindowTimeoutRef.current = setTimeout(() => {
      setPokeCount(0);
    }, 4000);
  };

  // Dynamic color palette for the brain mesh, neural spheres, and eyes
  const palette = React.useMemo(() => {
    switch (effectiveMood) {
      case 'error':
        return {
          meshStart: '#FB7185',
          meshEnd: '#E11D48',
          eye: '#FFE4E6',
          nodeActive: '#FDA4AF',
          axon: '#F43F5E',
          glow: 'rgba(244, 63, 94, 0.25)',
        };
      case 'guarded':
        return {
          meshStart: '#FBBF24',
          meshEnd: '#D97706',
          eye: '#FEF3C7',
          nodeActive: '#FDE68A',
          axon: '#F59E0B',
          glow: 'rgba(245, 158, 11, 0.24)',
        };
      case 'overclock':
        return {
          meshStart: '#34D399',
          meshEnd: '#059669',
          eye: '#A7F3D0',
          nodeActive: '#6EE7B7',
          axon: '#10B981',
          glow: 'rgba(16, 185, 129, 0.28)',
        };
      case 'dizzy':
        return {
          meshStart: '#E879F9',
          meshEnd: '#9333EA',
          eye: '#FAE8FF',
          nodeActive: '#F0ABFC',
          axon: '#D946EF',
          glow: 'rgba(217, 70, 239, 0.25)',
        };
      case 'loading':
        return {
          meshStart: '#38BDF8',
          meshEnd: '#2563EB',
          eye: '#E0F2FE',
          nodeActive: '#38BDF8',
          axon: '#7DD3FC',
          glow: 'rgba(56, 189, 248, 0.26)',
        };
      case 'thinking':
        return {
          meshStart: '#A78BFA',
          meshEnd: '#4F46E5',
          eye: '#F3E8FF',
          nodeActive: '#C4B5FD',
          axon: '#A78BFA',
          glow: 'rgba(167, 139, 250, 0.26)',
        };
      case 'happy':
        return {
          meshStart: '#818CF8',
          meshEnd: '#4F46E5',
          eye: '#EEF2FF',
          nodeActive: '#A5B4FC',
          axon: '#818CF8',
          glow: 'rgba(99, 102, 241, 0.28)',
        };
      default:
        return {
          meshStart: '#818CF8',
          meshEnd: '#4F46E5',
          eye: '#FFFFFF',
          nodeActive: '#818CF8',
          axon: '#6366F1',
          glow: 'rgba(99, 102, 241, 0.20)',
        };
    }
  }, [effectiveMood]);

  const activeBubbleText = speechText ?? quip;

  // Render the expression inside a single eye socket (centered at 0,0 in local socket coords)
  const renderEyeExpression = (side: 'left' | 'right') => {
    const isLeft = side === 'left';

    // 1A. LOADING: Dual single-arc spinning ASCII loader rings (◌  ◌) inside each eye socket
    if (effectiveMood === 'loading') {
      return (
        <g
          data-testid={
            isLeft ? 'logy-eye-spinner-left' : 'logy-eye-spinner-right'
          }
        >
          <circle
            cx={0}
            cy={0}
            r={2.1}
            fill="none"
            stroke={palette.eye}
            strokeWidth={1.1}
            strokeLinecap="round"
            strokeDasharray="6.2 8.0"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 0 0"
              to="360 0 0"
              dur="0.85s"
              repeatCount="indefinite"
            />
          </circle>
        </g>
      );
    }

    // 1B. THINKING: Distinct ASCII (~  ?) thought-wave + bobbing question mark!
    if (effectiveMood === 'thinking') {
      return (
        <g
          data-testid={
            isLeft ? 'logy-eye-spinner-left' : 'logy-eye-spinner-right'
          }
        >
          {isLeft ? (
            <path
              d="M -2.2 0.2 C -1.2 -1.3, -0.4 -1.3, 0 0 C 0.4 1.3, 1.2 1.3, 2.2 -0.2"
              fill="none"
              stroke={palette.eye}
              strokeWidth={1.15}
              strokeLinecap="round"
            >
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 -0.45; 0 0.45; 0 -0.45"
                dur="1.1s"
                repeatCount="indefinite"
              />
            </path>
          ) : (
            <g>
              <path
                d="M -1.15 -1.15 C -1.15 -2.25, 1.25 -2.25, 1.25 -0.95 C 1.25 -0.15, 0 0.05, 0 0.85"
                fill="none"
                stroke={palette.eye}
                strokeWidth={1.15}
                strokeLinecap="round"
              />
              <circle cx={0} cy={1.95} r={0.55} fill={palette.eye} />
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0.45; 0 -0.45; 0 0.45"
                dur="1.1s"
                repeatCount="indefinite"
              />
            </g>
          )}
        </g>
      );
    }

    // 2. HAPPY: Pure geometric ASCII ^  ^ carets hopping inside the sockets
    if (effectiveMood === 'happy') {
      return (
        <path
          d="M -2.1 1.0 L 0 -1.5 L 2.1 1.0"
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0; 0 -0.75; 0 0"
            dur="0.7s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 3. PASSWORD-HIDDEN: Pure ASCII =  = closed shutter bars clamping shut
    if (effectiveMood === 'password-hidden') {
      return (
        <g>
          <line
            x1={-2.0}
            y1={-0.95}
            x2={2.0}
            y2={-0.95}
            stroke={palette.eye}
            strokeWidth={1.05}
            strokeLinecap="round"
          />
          <line
            x1={-2.0}
            y1={0.95}
            x2={2.0}
            y2={0.95}
            stroke={palette.eye}
            strokeWidth={1.05}
            strokeLinecap="round"
          />
        </g>
      );
    }

    // 4. PASSWORD-PEEK: Pure ASCII -  o (Left eye closed -, Right eye open ring o scanning)
    if (effectiveMood === 'password-peek') {
      if (isLeft) {
        return (
          <line
            x1={-2.1}
            y1={0}
            x2={2.1}
            y2={0}
            stroke={palette.eye}
            strokeWidth={1.15}
            strokeLinecap="round"
          />
        );
      }
      return (
        <circle
          cx={0}
          cy={0}
          r={1.85}
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
        >
          <animateTransform
            attributeName="transform"
            type="translate"
            values="-0.55 0; 0.55 0; -0.55 0"
            dur="1.6s"
            repeatCount="indefinite"
          />
        </circle>
      );
    }

    // 5. ERROR: Pure ASCII ×  × crosses flashing in diagnostic alert
    if (effectiveMood === 'error') {
      return (
        <path
          d="M -1.75 -1.75 L 1.75 1.75 M 1.75 -1.75 L -1.75 1.75"
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
        >
          <animate
            attributeName="opacity"
            values="1;0.35;1"
            dur="0.75s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 6. GUARDED: Pure ASCII >  < angle brackets narrowing inward
    if (effectiveMood === 'guarded') {
      return (
        <path
          d={
            isLeft
              ? 'M -1.75 -1.7 L 1.6 0 L -1.75 1.7'
              : 'M 1.75 -1.7 L -1.6 0 L 1.75 1.7'
          }
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <animateTransform
            attributeName="transform"
            type="translate"
            values={isLeft ? '0 0; 0.4 0; 0 0' : '0 0; -0.4 0; 0 0'}
            dur="1.5s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 7. SLEEPING: Pure ASCII -  - horizontal dashes gently drifting
    if (effectiveMood === 'sleeping') {
      return (
        <line
          x1={-2.1}
          y1={0}
          x2={2.1}
          y2={0}
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
        >
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0; 0 0.45; 0 0"
            dur="2.4s"
            repeatCount="indefinite"
          />
        </line>
      );
    }

    // 8. DIZZY: Pure ASCII ~  ~ tilde waves rocking in counter-phase
    if (effectiveMood === 'dizzy') {
      return (
        <path
          d="M -2.3 0.25 C -1.3 -1.35, -0.4 -1.35, 0 0 C 0.4 1.35, 1.3 1.35, 2.3 -0.25"
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            values={
              isLeft ? '-18 0 0; 18 0 0; -18 0 0' : '18 0 0; -18 0 0; 18 0 0'
            }
            dur="0.65s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 9. OVERCLOCK: Pure ASCII +  + fast counter-rotating pluses
    if (effectiveMood === 'overclock') {
      return (
        <path
          d="M 0 -2.1 L 0 2.1 M -2.1 0 L 2.1 0"
          fill="none"
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={isLeft ? '0 0 0' : '360 0 0'}
            to={isLeft ? '360 0 0' : '0 0 0'}
            dur="0.8s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 10. IDLE: Native >_ {/} code eyes OR clean |  | ASCII pipe bars (with - - blink)
    if (isBlinking) {
      return (
        <line
          x1={-2.1}
          y1={0}
          x2={2.1}
          y2={0}
          stroke={palette.eye}
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      );
    }

    if (useClassicCodeEyesInIdle) {
      return null; // Handled by native LOGY_CODE_PATHS below
    }

    return (
      <line
        x1={0}
        y1={-2.1}
        x2={0}
        y2={2.1}
        stroke={palette.eye}
        strokeWidth={1.65}
        strokeLinecap="round"
      />
    );
  };

  return (
    <div
      ref={containerRef}
      data-testid="logy-mascot"
      data-mood={effectiveMood}
      onClick={handlePoke}
      role={interactive ? 'button' : 'img'}
      tabIndex={interactive ? 0 : -1}
      aria-label={`Logy neural brain mascot (${effectiveMood})`}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handlePoke();
        }
      }}
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex items-center justify-center select-none outline-none',
        interactive &&
          'cursor-pointer focus-visible:ring-2 focus-visible:ring-primary/60 rounded-xl',
        className,
      )}
    >
      {/* Speech / Developer Quip Bubble */}
      <AnimatePresence>
        {activeBubbleText && (
          <motion.div
            key={activeBubbleText}
            initial={{ opacity: 0, y: 6, scale: 0.88 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.9 }}
            transition={{ duration: 0.18 }}
            data-testid="logy-mascot-speech"
            className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-full border border-primary/30 bg-popover/95 px-3 py-1 font-mono text-[11px] font-medium text-popover-foreground shadow-md backdrop-blur-md"
          >
            {activeBubbleText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exact 40x40 LogyxCodeLogo Coordinate Stage (stationary, transparent bg) */}
      <motion.svg
        viewBox="-3 -3 46 46"
        width={size}
        height={size}
        className="overflow-visible"
        animate={
          effectiveMood === 'error'
            ? { x: [0, -1.8, 1.8, -1.2, 1.2, 0] }
            : { x: 0, y: 0, scale: 1 }
        }
        transition={{
          duration: 0.4,
          ease: 'easeInOut',
        }}
      >
        <defs>
          <linearGradient
            id={`brain-grad-${uid}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor={palette.meshStart} />
            <stop offset="100%" stopColor={palette.meshEnd} />
          </linearGradient>

          <filter
            id={`node-glow-${uid}`}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
          >
            <feGaussianBlur stdDeviation="0.65" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ── 1. EXACT LOGYXCODE BRAIN HEMISPHERES (Left & Right) ── */}
        <path
          d={LOGY_RIGHT_HEMISPHERE_PATH}
          fill={`url(#brain-grad-${uid})`}
        />
        <path
          d={LOGY_LEFT_HEMISPHERE_PATH}
          fill={`url(#brain-grad-${uid})`}
        />

        {/* ── 2. STATE-SPECIFIC NEURAL AXON CONNECTIONS ── */}
        <g>
          {BRAIN_AXON_SEGMENTS.map((seg, idx) => {
            const isLeftSegment = seg.from[0] < 20 && seg.to[0] < 20;
            const isRightSegment = seg.from[0] > 20 && seg.to[0] > 20;
            const isBridgeSegment = !isLeftSegment && !isRightSegment;

            const thinkPhase = loadStep % 4;
            const isConnected =
              effectiveMood === 'loading'
                ? idx <= loadStep
                : effectiveMood === 'thinking'
                  ? (thinkPhase === 0 && isLeftSegment) ||
                    ((thinkPhase === 1 || thinkPhase === 3) &&
                      isBridgeSegment) ||
                    (thinkPhase === 2 && isRightSegment)
                  : effectiveMood === 'overclock'
                    ? true
                    : effectiveMood === 'guarded'
                      ? idx >= 8 // Outer cortex shield barrier
                      : effectiveMood === 'error'
                        ? loadStep % 2 === 0
                          ? isLeftSegment
                          : isRightSegment
                        : false;

            const isIdleOrHappyPulse =
              effectiveMood === 'idle' || effectiveMood === 'happy';

            return (
              <g key={`axon-${idx}`}>
                {isConnected && (
                  <line
                    x1={seg.from[0]}
                    y1={seg.from[1]}
                    x2={seg.to[0]}
                    y2={seg.to[1]}
                    stroke={palette.axon}
                    strokeWidth={0.52}
                    strokeLinecap="round"
                    filter={`url(#node-glow-${uid})`}
                  />
                )}

                {isIdleOrHappyPulse && idx % 3 === 0 && (
                  <line
                    x1={seg.from[0]}
                    y1={seg.from[1]}
                    x2={seg.to[0]}
                    y2={seg.to[1]}
                    stroke={palette.nodeActive}
                    strokeWidth={0.36}
                    strokeLinecap="round"
                    strokeDasharray="1.8 12"
                    opacity={0.75}
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="13.8"
                      to="0"
                      dur={`${1.8 + (idx % 4) * 0.4}s`}
                      repeatCount="indefinite"
                    />
                  </line>
                )}
              </g>
            );
          })}
        </g>

        {/* ── 3. STATE-SPECIFIC NEURAL SPHERES AROUND THE EYES & CORTEX ── */}
        <g data-testid="logy-neural-spheres">
          {BRAIN_NEURAL_SPHERES.map((sphere, idx) => {
            const isInnerEyeSphere =
              sphere.ring === 'inner-left' || sphere.ring === 'inner-right';
            const isLeftHemisphere =
              sphere.ring === 'inner-left' || sphere.ring === 'outer-left';
            const isRightHemisphere =
              sphere.ring === 'inner-right' || sphere.ring === 'outer-right';

            const thinkPhase = loadStep % 4;
            let isLit = false;

            switch (effectiveMood) {
              case 'loading':
                // Sequential 0..28 progress fill
                isLit = idx <= Math.min(BRAIN_NEURAL_SPHERES.length - 1, loadStep);
                break;
              case 'thinking':
                // Ping-pong alternation between Left Hemisphere <-> Inner Bridge <-> Right Hemisphere
                isLit =
                  (thinkPhase === 0 && isLeftHemisphere) ||
                  ((thinkPhase === 1 || thinkPhase === 3) && isInnerEyeSphere) ||
                  (thinkPhase === 2 && isRightHemisphere);
                break;
              case 'overclock':
                // All 28 spheres blazing
                isLit = true;
                break;
              case 'happy':
                // Concentric ripple wave alternating inner eye ring <-> outer cortex
                isLit =
                  loadStep % 2 === 0 ? isInnerEyeSphere : !isInnerEyeSphere;
                break;
              case 'dizzy':
                // Chasing 3-node vortex spinning around the 8 inner eye-ring spheres
                isLit =
                  idx < 8 &&
                  (idx === loadStep % 8 ||
                    idx === (loadStep + 1) % 8 ||
                    idx === (loadStep + 2) % 8);
                break;
              case 'guarded':
                // Outer perimeter cortex shield nodes + inner eye ring
                isLit = !isInnerEyeSphere || idx < 4;
                break;
              case 'error':
                // Alternating left/right diagnostic fault flash
                isLit =
                  loadStep % 2 === 0 ? isLeftHemisphere : isRightHemisphere;
                break;
              case 'password-peek':
                // Left socket locked, right socket active
                isLit = sphere.ring === 'inner-right';
                break;
              default:
                // Idle / password-hidden / sleeping: subtle inner eye-ring vertices
                isLit = isInnerEyeSphere;
                break;
            }

            if (!isLit) return null;

            return (
              <g
                key={sphere.id}
                transform={`translate(${sphere.x}, ${sphere.y})`}
              >
                <circle
                  r={0.72}
                  fill={palette.nodeActive}
                  filter={`url(#node-glow-${uid})`}
                />
                <circle r={0.32} fill="#FFFFFF" />
              </g>
            );
          })}
        </g>

        {/* ── 4. SYNAPTIC PRIVACY SHIELD OVER EYE SOCKETS (Password Cover / Peek) ── */}
        {(effectiveMood === 'password-hidden' ||
          effectiveMood === 'password-peek') && (
          <g
            data-testid={
              effectiveMood === 'password-hidden'
                ? 'logy-hands-covering'
                : 'logy-hands-peeking'
            }
          >
            {/* Left Eye Neural Shield Web (connects the 4 inner-left spheres across the left eye socket) */}
            <path
              d="M 18.4 12.9 L 10.2 23.7 M 10.2 16.3 L 18.4 27.1"
              stroke={palette.nodeActive}
              strokeWidth={0.45}
              strokeDasharray="1.1 0.8"
              opacity={0.7}
            />
            {/* Right Eye Neural Shield Web (only when password-hidden; opens up when peeking!) */}
            {effectiveMood === 'password-hidden' && (
              <path
                d="M 21.6 12.9 L 29.8 23.7 M 29.8 16.3 L 21.6 27.1"
                stroke={palette.nodeActive}
                strokeWidth={0.45}
                strokeDasharray="1.1 0.8"
                opacity={0.7}
              />
            )}
          </g>
        )}

        {/* ── 5. EXPRESSIVE EYES INSIDE THE BRAIN'S EYE SOCKETS ── */}
        {effectiveMood === 'idle' &&
        useClassicCodeEyesInIdle &&
        !isBlinking ? (
          <g
            transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}
            fill={palette.eye}
          >
            <path d={LOGY_CODE_PATHS.leftGreater} />
            <path d={LOGY_CODE_PATHS.leftUnderscore} />
            <path d={LOGY_CODE_PATHS.rightOpenBrace} />
            <path d={LOGY_CODE_PATHS.rightSlash} />
            <path d={LOGY_CODE_PATHS.rightCloseBrace} />
          </g>
        ) : (
          <>
            {/* Left Eye Socket (15.3, 20.0) */}
            <g
              transform={`translate(${LEFT_EYE_CENTER.x + eyeOffset.x}, ${LEFT_EYE_CENTER.y + eyeOffset.y})`}
            >
              {renderEyeExpression('left')}
            </g>

            {/* Right Eye Socket (24.3, 20.0) */}
            <g
              transform={`translate(${RIGHT_EYE_CENTER.x + eyeOffset.x}, ${RIGHT_EYE_CENTER.y + eyeOffset.y})`}
            >
              {renderEyeExpression('right')}
            </g>
          </>
        )}

        {/* ── 6. FLOATING SLEEP Zzz TOKENS ── */}
        {effectiveMood === 'sleeping' && (
          <g
            data-testid="logy-sleep-zzz"
            fill={palette.nodeActive}
            className="font-mono font-bold"
          >
            <text x={29.5} y={4.5} fontSize={3.6} opacity={0.85}>
              z
            </text>
            <text x={33.0} y={1.2} fontSize={4.8} opacity={0.6}>
              Z
            </text>
          </g>
        )}
      </motion.svg>
    </div>
  );
}

export default LogyMascot;
