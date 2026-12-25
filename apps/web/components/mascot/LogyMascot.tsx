'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { LOGY_CODE_PATHS } from '@/lib/mascot-avatars';

export type MascotMood =
  | 'idle'
  | 'loading'
  | 'thinking'
  | 'happy'
  | 'password-hidden'
  | 'password-peek'
  | 'error'
  | 'disconnected'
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
  /** Enable global mouse cursor eye-tracking & 3D neural parallax (default true) */
  trackCursor?: boolean;
  /** Optional explicit normalized look offset (-1..1) e.g. when tracking input text length */
  lookAtOffset?: { x: number; y: number } | null;
  /** Allow clicking/poking the logo mascot for physics ripples & developer quips (default true) */
  interactive?: boolean;
  /** Automatically enter sleep mode after 20s of pointer inactivity (default false) */
  enableIdleSleep?: boolean;
  /** Show the classic >_ {/} code symbols in idle mode instead of | | ASCII pipe eyes (default true) */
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
  'All 44 nodes firing ✨',
];

export type NodeRingGroup = 'inner' | 'relay' | 'outer';

export interface BrainMeshVertex {
  id: string;
  hemisphere: 'left' | 'right';
  /** Base resting X in 0..40 LogyxCodeLogo space */
  x: number;
  /** Base resting Y in 0..40 LogyxCodeLogo space */
  y: number;
  /** Base sphere radius in 0..40 space */
  r: number;
  /** Structural layer for 3D parallax, orbital rotation, and iris shutter */
  ring: NodeRingGroup;
  /**Whether this vertex is one of the 28 primary outer/inner spheres */
  isPrimarySphere: boolean;
  /** Deterministic scatter angle (radians) when disconnected */
  scatterAngle: number;
  /** Deterministic scatter distance multiplier when disconnected */
  scatterMag: number;
}

export interface BrainMeshEdge {
  id: string;
  fromIdx: number;
  toIdx: number;
  hemisphere: 'left' | 'right' | 'bridge';
  restLength: number;
  /** Stretch ratio (currLen / restLength) at which this edge snaps during disconnection */
  breakThreshold: number;
}

/**
 * 22 Right-Hemisphere base vertices extracted 1:1 from the 18 triangulated holes
 * of LogyxCodeLogo.tsx (viewBox="0 0 40 40").
 * Left-Hemisphere vertices (indices 0..21) are mirrored across x = 20.0;
 * Right-Hemisphere vertices are indices 22..43.
 */
const RIGHT_HEMISPHERE_TEMPLATE: readonly {
  suffix: string;
  x: number;
  y: number;
  r: number;
  ring: NodeRingGroup;
  isPrimarySphere: boolean;
}[] = [
  // Group A: Inner Eye Socket Ring (0..4)
  {
    suffix: 'eye-tl',
    x: 21.5,
    y: 12.9,
    r: 1.24,
    ring: 'inner',
    isPrimarySphere: true,
  }, // 0
  {
    suffix: 'eye-tr',
    x: 29.6,
    y: 16.3,
    r: 1.18,
    ring: 'inner',
    isPrimarySphere: true,
  }, // 1
  {
    suffix: 'eye-br',
    x: 29.6,
    y: 23.7,
    r: 1.18,
    ring: 'inner',
    isPrimarySphere: true,
  }, // 2
  {
    suffix: 'eye-bl',
    x: 21.5,
    y: 27.1,
    r: 1.24,
    ring: 'inner',
    isPrimarySphere: true,
  }, // 3
  {
    suffix: 'eye-mid',
    x: 29.8,
    y: 20.0,
    r: 0.72,
    ring: 'inner',
    isPrimarySphere: false,
  }, // 4

  // Group B: Interior Cortex Relay Hubs (5..9)
  {
    suffix: 'upper-hub',
    x: 27.5,
    y: 7.8,
    r: 1.02,
    ring: 'relay',
    isPrimarySphere: true,
  }, // 5
  {
    suffix: 'mid-up-hub',
    x: 33.1,
    y: 16.9,
    r: 0.82,
    ring: 'relay',
    isPrimarySphere: false,
  }, // 6
  {
    suffix: 'mid-hub',
    x: 31.6,
    y: 20.0,
    r: 1.02,
    ring: 'relay',
    isPrimarySphere: true,
  }, // 7
  {
    suffix: 'mid-low-hub',
    x: 33.1,
    y: 23.1,
    r: 0.82,
    ring: 'relay',
    isPrimarySphere: false,
  }, // 8
  {
    suffix: 'lower-hub',
    x: 28.4,
    y: 31.8,
    r: 1.02,
    ring: 'relay',
    isPrimarySphere: true,
  }, // 9

  // Group C: Outer Cortex & Spine Perimeter (10..21)
  {
    suffix: 'spine-top',
    x: 21.4,
    y: 3.6,
    r: 0.82,
    ring: 'outer',
    isPrimarySphere: false,
  }, // 10
  {
    suffix: 'top',
    x: 25.2,
    y: 1.3,
    r: 1.3,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 11
  {
    suffix: 'ur1',
    x: 31.8,
    y: 4.4,
    r: 1.24,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 12
  {
    suffix: 'ur2',
    x: 34.5,
    y: 7.8,
    r: 0.82,
    ring: 'outer',
    isPrimarySphere: false,
  }, // 13
  {
    suffix: 'mr1',
    x: 35.8,
    y: 11.8,
    r: 1.24,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 14
  {
    suffix: 'eq-top',
    x: 38.3,
    y: 13.8,
    r: 0.82,
    ring: 'outer',
    isPrimarySphere: false,
  }, // 15
  {
    suffix: 'mid',
    x: 38.8,
    y: 20.0,
    r: 1.3,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 16
  {
    suffix: 'eq-bot',
    x: 38.3,
    y: 26.2,
    r: 0.82,
    ring: 'outer',
    isPrimarySphere: false,
  }, // 17
  {
    suffix: 'lr1',
    x: 35.8,
    y: 28.2,
    r: 1.24,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 18
  {
    suffix: 'br',
    x: 34.0,
    y: 34.0,
    r: 1.26,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 19
  {
    suffix: 'bot',
    x: 25.6,
    y: 38.7,
    r: 1.3,
    ring: 'outer',
    isPrimarySphere: true,
  }, // 20
  {
    suffix: 'spine-bot',
    x: 21.4,
    y: 35.8,
    r: 0.82,
    ring: 'outer',
    isPrimarySphere: false,
  }, // 21
];

// Local edge pairs (within a 22-vertex hemisphere) forming the exact triangulated brain mesh
const HEMISPHERE_LOCAL_EDGES: readonly [number, number][] = [
  // 1. Outer Perimeter Contour
  [10, 11],
  [11, 12],
  [12, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [16, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [20, 21],
  // 2. Inner Spine & Eye Socket Ring
  [10, 0],
  [0, 1],
  [1, 4],
  [4, 2],
  [2, 3],
  [3, 21],
  // 3. Upper Cortex Triangulation
  [5, 10],
  [5, 11],
  [5, 12],
  [5, 13],
  [5, 14],
  [5, 1],
  [5, 0],
  [1, 14],
  // 4. Middle Lateral Cortex Triangulation
  [14, 6],
  [15, 6],
  [16, 6],
  [16, 7],
  [16, 8],
  [17, 8],
  [18, 8],
  [1, 6],
  [1, 7],
  [4, 7],
  [2, 7],
  [2, 8],
  [6, 7],
  [7, 8],
  // 5. Lower Cortex Triangulation
  [2, 18],
  [9, 2],
  [9, 3],
  [9, 18],
  [9, 19],
  [9, 20],
  [9, 21],
];

// Build full 44-vertex array (0..21 Left Hemisphere, 22..43 Right Hemisphere)
export const BRAIN_MESH_VERTICES: readonly BrainMeshVertex[] = [
  ...RIGHT_HEMISPHERE_TEMPLATE.map((t, idx) => {
    const lx = Number((40 - t.x).toFixed(2));
    const ly = t.y;
    const baseAngle = Math.atan2(ly - 20, lx - 20);
    const jitter = ((idx * 7) % 11 - 5) * 0.14;
    return {
      id: `nl-${t.suffix}`,
      hemisphere: 'left' as const,
      x: lx,
      y: ly,
      r: t.r,
      ring: t.ring,
      isPrimarySphere: t.isPrimarySphere,
      scatterAngle: baseAngle + jitter,
      scatterMag: 3.4 + ((idx * 5) % 7) * 0.65,
    };
  }),
  ...RIGHT_HEMISPHERE_TEMPLATE.map((t, idx) => {
    const rx = t.x;
    const ry = t.y;
    const baseAngle = Math.atan2(ry - 20, rx - 20);
    const jitter = ((idx * 9) % 11 - 5) * 0.14;
    return {
      id: `nr-${t.suffix}`,
      hemisphere: 'right' as const,
      x: rx,
      y: ry,
      r: t.r,
      ring: t.ring,
      isPrimarySphere: t.isPrimarySphere,
      scatterAngle: baseAngle + jitter,
      scatterMag: 3.4 + ((idx * 3) % 7) * 0.65,
    };
  }),
];

// Keep backwards-compatible export for any external consumers/tests
export const BRAIN_NEURAL_SPHERES = BRAIN_MESH_VERTICES.filter(
  (v) => v.isPrimarySphere,
);

// Build full 96-edge list (46 Left + 46 Right + 4 Corpus Callosum Bridges)
export const BRAIN_MESH_EDGES: readonly BrainMeshEdge[] = (() => {
  const edges: BrainMeshEdge[] = [];

  // Left hemisphere edges
  HEMISPHERE_LOCAL_EDGES.forEach(([u, v], idx) => {
    const p1 = BRAIN_MESH_VERTICES[u]!;
    const p2 = BRAIN_MESH_VERTICES[v]!;
    const restLength = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    edges.push({
      id: `edge-l-${idx}`,
      fromIdx: u,
      toIdx: v,
      hemisphere: 'left',
      restLength,
      breakThreshold: 1.18 + ((idx * 3) % 6) * 0.07,
    });
  });

  // Right hemisphere edges
  HEMISPHERE_LOCAL_EDGES.forEach(([u, v], idx) => {
    const ru = u + 22;
    const rv = v + 22;
    const p1 = BRAIN_MESH_VERTICES[ru]!;
    const p2 = BRAIN_MESH_VERTICES[rv]!;
    const restLength = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    edges.push({
      id: `edge-r-${idx}`,
      fromIdx: ru,
      toIdx: rv,
      hemisphere: 'right',
      restLength,
      breakThreshold: 1.18 + ((idx * 5) % 6) * 0.07,
    });
  });

  // 4 Cross-Hemisphere Corpus Callosum Bridges
  const bridgePairs: readonly [number, number][] = [
    [11, 33], // top crown bridge
    [0, 22], // upper eye-ring callosum bridge
    [3, 25], // lower eye-ring callosum bridge
    [20, 42], // bottom base bridge
  ];
  bridgePairs.forEach(([u, v], idx) => {
    const p1 = BRAIN_MESH_VERTICES[u]!;
    const p2 = BRAIN_MESH_VERTICES[v]!;
    const restLength = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    edges.push({
      id: `edge-bridge-${idx}`,
      fromIdx: u,
      toIdx: v,
      hemisphere: 'bridge',
      restLength,
      breakThreshold: 1.14,
    });
  });

  return edges;
})();

// Eye socket centers in the 0..40 LogyxCodeLogo coordinate space
const LEFT_EYE_CENTER = { x: 15.3, y: 20.0 };
const RIGHT_EYE_CENTER = { x: 24.3, y: 20.0 };

/**
 * Round SVG coordinates & attributes to 3 decimal places so SSR (Node.js) and
 * browser hydration produce identical floating-point strings across platforms.
 */
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * Pure kinematic target solver for any vertex at time `t` (seconds) and mood.
 * Enables every sphere in the logo to orbit, rotate in 3D, contract over the eyes,
 * or physically disconnect & float apart!
 */
function computeTargetVertexPosition(
  v: BrainMeshVertex,
  idx: number,
  mood: MascotMood,
  t: number,
  eyeOffset: { x: number; y: number },
  pokeImpulse: number,
): { x: number; y: number; scale: number } {
  const isLeft = v.hemisphere === 'left';
  const socketCenter = isLeft ? LEFT_EYE_CENTER : RIGHT_EYE_CENTER;

  let tx = v.x;
  let ty = v.y;
  let scale = 1;

  // 1. 3D Parallax depth factor toward cursor (inner eye ring moves most, outer moves least)
  const parallaxFactor =
    v.ring === 'inner' ? 0.62 : v.ring === 'relay' ? 0.34 : 0.14;

  switch (mood) {
    case 'disconnected': {
      // Hemispheres split apart AND individual spheres separate from each other in zero-G!
      const hemiSplit = isLeft ? -3.4 : 3.4;
      const driftWaveX = Math.sin(t * 1.6 + idx * 0.9) * 0.85;
      const driftWaveY = Math.cos(t * 1.35 + idx * 1.1) * 0.85;
      tx =
        v.x +
        hemiSplit +
        Math.cos(v.scatterAngle) * v.scatterMag +
        driftWaveX;
      ty = v.y + Math.sin(v.scatterAngle) * v.scatterMag + driftWaveY;
      scale = v.isPrimarySphere ? 1.08 : 0.88;
      break;
    }

    case 'error': {
      // High-voltage magnetic fault repulsion + erratic glitch scatter
      const faultPulse = 0.55 + 0.45 * Math.sin(t * 9.0 + idx * 1.7);
      const hemiSplit = isLeft ? -1.45 : 1.45;
      const jitterX = Math.sin(t * 22 + idx * 3.1) * 0.55;
      const jitterY = Math.cos(t * 19 + idx * 2.3) * 0.55;
      tx =
        v.x +
        hemiSplit +
        Math.cos(v.scatterAngle) * (v.scatterMag * 0.48 * faultPulse) +
        jitterX;
      ty =
        v.y +
        Math.sin(v.scatterAngle) * (v.scatterMag * 0.48 * faultPulse) +
        jitterY;
      scale = 0.95 + 0.25 * faultPulse;
      break;
    }

    case 'loading': {
      // Progressive Physical Node Snap-In Assembly:
      // Unloaded spheres hover separated outward (+1.85 units radially); as the clockwise
      // loading sweep (0 -> 100%) reaches each node's angle around (20,20), the sphere
      // physically pulls inward and snaps into its locked position on the brain!
      const dist = Math.hypot(v.x - 20, v.y - 20) || 1;
      const ux = (v.x - 20) / dist;
      const uy = (v.y - 20) / dist;

      // Clockwise angle from top (0..1 around the full brain perimeter)
      const rawAngle = Math.atan2(v.x - 20, -(v.y - 20)); // -PI..PI starting at 12 o'clock
      const normAngle = (rawAngle + Math.PI) / (2 * Math.PI); // 0..1 clockwise

      // Cycle runs 0 -> 1.25 (0..1 snaps nodes in clockwise; 1.0..1.25 holds full assembly pulse)
      const cycleProgress = (t * 0.42) % 1.25;
      // Smooth transition window as the wavefront passes normAngle
      const snapProgress = Math.max(
        0,
        Math.min(1, (cycleProgress - normAngle) * 6.5),
      );
      // Slight overshoot bounce right as a sphere snaps into place
      const isJustSnapping =
        snapProgress > 0.1 && snapProgress < 0.95
          ? Math.sin(snapProgress * Math.PI)
          : 0;

      // Detached distance when waiting to be loaded vs locked (0) when snapped in
      const detachDist = (1 - snapProgress) * (v.ring === 'outer' ? 2.15 : 1.35);

      tx = v.x + ux * detachDist;
      ty = v.y + uy * detachDist;
      scale =
        snapProgress >= 1
          ? 1.04
          : snapProgress > 0
            ? 1 + isJustSnapping * 0.35
            : 0.84;
      break;
    }

    case 'thinking': {
      // 3D Hemisphere Gyroscope: Left & Right hemispheres alternately rotate in 3D perspective
      // around their inner spine while weighing a thought!
      const gyroWave = Math.sin(t * 2.6);
      const leftScaleX = 1 + gyroWave * 0.16;
      const rightScaleX = 1 - gyroWave * 0.16;
      const hemiScaleX = isLeft ? leftScaleX : rightScaleX;
      const spineX = isLeft ? 18.8 : 21.2;
      const verticalLift = (isLeft ? -gyroWave : gyroWave) * 1.15;

      tx = spineX + (v.x - spineX) * hemiScaleX + eyeOffset.x * parallaxFactor;
      ty =
        v.y +
        verticalLift * (v.ring === 'outer' ? 1 : 0.55) +
        Math.sin(t * 3.2 + idx * 0.6) * 0.35;
      scale = (isLeft ? gyroWave > 0 : gyroWave < 0) ? 1.12 : 0.92;
      break;
    }

    case 'happy': {
      // Elastic Supernova Ripple: Concentric harmonic expansion wave from eye sockets outward
      const distFromCenter = Math.hypot(v.x - 20, v.y - 20);
      const radialWave = Math.sin(t * 5.2 - distFromCenter * 0.22);
      const hopY = -Math.abs(Math.sin(t * 4.5)) * 1.1;
      const radialUnitX = (v.x - 20) / (distFromCenter || 1);
      const radialUnitY = (v.y - 20) / (distFromCenter || 1);

      tx =
        v.x +
        radialUnitX * radialWave * 1.25 +
        eyeOffset.x * parallaxFactor;
      ty =
        v.y +
        radialUnitY * radialWave * 1.25 +
        hopY +
        eyeOffset.y * parallaxFactor;
      scale = 1 + Math.max(0, radialWave) * 0.22;
      break;
    }

    case 'password-hidden': {
      // Physical Neural Iris Shutter: Inner & relay spheres physically pull inward across
      // BOTH eye sockets to form a protective mechanical shield over the eyes!
      if (v.ring === 'inner' || v.ring === 'relay') {
        const pull = v.ring === 'inner' ? 0.42 : 0.22;
        tx = v.x + (socketCenter.x - v.x) * pull;
        ty = v.y + (socketCenter.y - v.y) * pull;
        scale = 1.1;
      } else {
        tx = v.x + (20 - v.x) * 0.05;
        ty = v.y + (20 - v.y) * 0.05;
      }
      break;
    }

    case 'password-peek': {
      // Asymmetric Iris: Left hemisphere spheres clamp tightly over the left eye (-),
      // while Right hemisphere spheres open wide so the right eye (o) can scan!
      if (isLeft) {
        if (v.ring === 'inner' || v.ring === 'relay') {
          const pull = v.ring === 'inner' ? 0.44 : 0.22;
          tx = v.x + (socketCenter.x - v.x) * pull;
          ty = v.y + (socketCenter.y - v.y) * pull;
        }
      } else {
        // Right eye socket opens slightly wider + tracks cursor
        if (v.ring === 'inner') {
          tx =
            v.x +
            (v.x - socketCenter.x) * 0.12 +
            eyeOffset.x * parallaxFactor;
          ty =
            v.y +
            (v.y - socketCenter.y) * 0.12 +
            eyeOffset.y * parallaxFactor;
          scale = 1.12;
        } else {
          tx = v.x + eyeOffset.x * parallaxFactor;
          ty = v.y + eyeOffset.y * parallaxFactor;
        }
      }
      break;
    }

    case 'dizzy': {
      // Coherent 3D Figure-8 (∞) Wobble & Hemisphere See-Saw:
      // Keeps each hemisphere's triangles intact while the two halves teeter-totter
      // vertically in opposite phase and sway along a smooth Figure-8 Lissajous curve!
      const ringLag =
        v.ring === 'inner' ? 0 : v.ring === 'relay' ? 0.22 : 0.45;
      const phase = t * 3.8 - ringLag;

      // Figure-8 horizontal sway + 3D tilt compression
      const swayX = Math.sin(phase) * 1.45;
      const tiltScaleX = 1 + (isLeft ? 1 : -1) * Math.cos(phase) * 0.14;
      const tiltScaleY = 1 + Math.sin(phase * 2) * 0.08;

      // Opposite vertical see-saw between Left and Right hemispheres
      const seeSawY = (isLeft ? 1 : -1) * Math.sin(phase) * 1.85;

      const hemiCenterX = isLeft ? 11.5 : 28.5;
      tx =
        hemiCenterX +
        (v.x - hemiCenterX) * tiltScaleX +
        swayX;
      ty =
        20 +
        (v.y - 20) * tiltScaleY +
        seeSawY * (v.ring === 'outer' ? 1 : 0.65);
      scale = 0.96 + 0.12 * Math.sin(phase + (isLeft ? 0 : Math.PI));
      break;
    }

    case 'overclock': {
      // Awakened Dual-Core Reactor:
      // Left & Right hemispheres part slightly (±1.15 units) to expose a high-energy
      // central plasma channel across the 4 Corpus Callosum bridges, while concentric
      // harmonic shockwaves ripple cleanly from inner -> relay -> outer rings!
      const ringPhase =
        v.ring === 'inner' ? 0 : v.ring === 'relay' ? 0.9 : 1.8;
      const wave = Math.sin(t * 9.5 - ringPhase);

      const dist = Math.hypot(v.x - 20, v.y - 20) || 1;
      const ux = (v.x - 20) / dist;
      const uy = (v.y - 20) / dist;
      const hemiSplit = isLeft ? -1.15 : 1.15;

      tx = v.x + hemiSplit + ux * wave * 0.75;
      ty = v.y + uy * wave * 0.75;
      scale = 1.05 + Math.max(0, wave) * 0.24;
      break;
    }

    case 'guarded': {
      // Physical Node Shield Formation:
      // 1. The 24 outer perimeter nodes push outward and snap onto a symmetric, closed
      //    Heraldic / Octagonal Aegis Shield wall around (20,20) (closing the top/bottom gap).
      // 2. The inner & relay nodes contract inward (0.83x) so the brain core sits safely
      //    protected inside the outer node shield barrier!
      const dx = v.x - 20;
      const dy = v.y - 20;
      const angle = Math.atan2(dy, dx);
      const shieldBreath = Math.sin(t * 2.4) * 0.3;

      if (v.ring === 'outer') {
        // Snap every outer vertex onto an octagonal/hexagonal shield contour of radius ~20.4
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        // Octagonal facet shaping: flattens faces at 45° intervals for a crisp geometric shield
        const octNorm =
          Math.pow(Math.abs(cosA), 1.75) + Math.pow(Math.abs(sinA), 1.75);
        const shieldRadius = (19.8 + shieldBreath) / Math.pow(octNorm, 1 / 1.75);

        // Pull top/bottom spine vertices (10, 11, 20, 21) toward x=20 to seal the shield gap
        const isSpineClosure =
          v.id.endsWith('spine-top') || v.id.endsWith('spine-bot');
        if (isSpineClosure) {
          tx = 20 + (isLeft ? -1.4 : 1.4);
          ty = v.y < 20 ? 0.6 - shieldBreath * 0.5 : 39.4 + shieldBreath * 0.5;
        } else {
          tx = 20 + cosA * shieldRadius;
          ty = 20 + sinA * shieldRadius;
        }
        scale = 1.22;
      } else {
        // Inner core & relay hubs tuck inward (0.83x) behind the outer shield wall
        const coreContract = v.ring === 'inner' ? 0.82 : 0.78;
        tx = 20 + dx * coreContract + eyeOffset.x * parallaxFactor * 0.6;
        ty = 20 + dy * coreContract + eyeOffset.y * parallaxFactor * 0.6;
        scale = 0.92;
      }
      break;
    }

    case 'sleeping': {
      // Zero-Gravity Nebula Float: Loose, dreamy sinusoidal drift
      const floatX = Math.sin(t * 1.1 + idx * 0.75) * 0.72;
      const floatY = Math.cos(t * 0.95 + idx * 0.65) * 0.72;
      tx = v.x + floatX;
      ty = v.y + floatY;
      scale = 0.88 + 0.08 * Math.sin(t * 1.2 + idx);
      break;
    }

    default: {
      // IDLE: 3D Holographic Cursor Parallax + Subtle Living Synaptic Micro-Orbit
      const microX = Math.sin(t * 1.8 + idx * 0.85) * 0.26;
      const microY = Math.cos(t * 1.5 + idx * 0.95) * 0.26;
      tx = v.x + eyeOffset.x * parallaxFactor + microX;
      ty = v.y + eyeOffset.y * parallaxFactor + microY;
      scale = 1 + 0.06 * Math.sin(t * 2.2 + idx * 0.7);
      break;
    }
  }

  // Apply radial poke impulse shockwave (when user clicks Logy)
  if (pokeImpulse > 0.01) {
    const dist = Math.hypot(v.x - 20, v.y - 20) || 1;
    const ux = (v.x - 20) / dist;
    const uy = (v.y - 20) / dist;
    tx += ux * pokeImpulse * 2.8;
    ty += uy * pokeImpulse * 2.8;
    scale += pokeImpulse * 0.25;
  }

  return { x: r3(tx), y: r3(ty), scale: r3(scale) };
}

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

  // Continuous kinematic animation state (smoothly interpolated 44-vertex positions)
  const [animFrame, setAnimFrame] = React.useState<{
    t: number;
    positions: { x: number; y: number; scale: number }[];
  }>(() => ({
    t: 0,
    positions: BRAIN_MESH_VERTICES.map((v, i) =>
      computeTargetVertexPosition(v, i, mood, 0, { x: 0, y: 0 }, 0),
    ),
  }));

  const currentPositionsRef = React.useRef<
    { x: number; y: number; scale: number }[]
  >(
    BRAIN_MESH_VERTICES.map((v) => ({
      x: v.x,
      y: v.y,
      scale: 1,
    })),
  );
  const pokeImpulseRef = React.useRef<number>(0);
  const eyeOffsetRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  eyeOffsetRef.current = eyeOffset;

  const pokeResetTimeoutRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const pokeWindowTimeoutRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const effectiveMood: MascotMood =
    pokeMood ?? (isAutoSleeping && mood === 'idle' ? 'sleeping' : mood);

  const effectiveMoodRef = React.useRef<MascotMood>(effectiveMood);
  effectiveMoodRef.current = effectiveMood;

  // Continuous spring-interpolated kinematic loop (runs in browser; skipped in Jest to avoid open timers)
  React.useEffect(() => {
    if (typeof window === 'undefined' || process.env.NODE_ENV === 'test') {
      // In unit tests, snap immediately to the target positions for the current mood
      const snapped = BRAIN_MESH_VERTICES.map((v, i) =>
        computeTargetVertexPosition(
          v,
          i,
          effectiveMood,
          0.5,
          eyeOffsetRef.current,
          0,
        ),
      );
      currentPositionsRef.current = snapped;
      setAnimFrame({ t: 0.5, positions: snapped });
      return;
    }

    let rafId = 0;
    const startMs = performance.now();
    let lastRenderMs = 0;

    const tick = (nowMs: number) => {
      // Throttle state updates to ~30fps (32ms) for crisp motion with minimal CPU overhead
      if (nowMs - lastRenderMs >= 32) {
        lastRenderMs = nowMs;
        const elapsedSec = (nowMs - startMs) / 1000;
        const activeMood = effectiveMoodRef.current;

        // Decay radial poke shockwave impulse smoothly
        pokeImpulseRef.current *= 0.82;
        if (pokeImpulseRef.current < 0.005) pokeImpulseRef.current = 0;

        // Spring lerp factor (snappier when reconnecting from disconnected, smooth when floating)
        const lerpAlpha = activeMood === 'disconnected' ? 0.14 : 0.22;

        const nextPositions = BRAIN_MESH_VERTICES.map((v, idx) => {
          const target = computeTargetVertexPosition(
            v,
            idx,
            activeMood,
            elapsedSec,
            eyeOffsetRef.current,
            pokeImpulseRef.current,
          );
          const prev = currentPositionsRef.current[idx] ?? {
            x: v.x,
            y: v.y,
            scale: 1,
          };
          return {
            x: r3(prev.x + (target.x - prev.x) * lerpAlpha),
            y: r3(prev.y + (target.y - prev.y) * lerpAlpha),
            scale: r3(prev.scale + (target.scale - prev.scale) * lerpAlpha),
          };
        });

        currentPositionsRef.current = nextPositions;
        setAnimFrame({ t: elapsedSec, positions: nextPositions });
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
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

  // Cursor eye-tracking & 3D neural parallax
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
      effectiveMood === 'sleeping' ||
      effectiveMood === 'disconnected'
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
    // Inject instant radial shockwave impulse into the 44 spheres!
    pokeImpulseRef.current = 1.0;

    const nextCount = pokeCount + 1;
    setPokeCount(nextCount);

    let nextPokeMood: MascotMood = 'happy';
    let nextQuip =
      DEV_QUIPS[nextCount % DEV_QUIPS.length] ?? '>_ Neural core online!';

    if (nextCount >= 5) {
      nextPokeMood = 'overclock';
      nextQuip = 'OVERCLOCKED: All 44 nodes firing! ⚡';
    } else if (nextCount >= 3) {
      nextPokeMood = 'dizzy';
      nextQuip = '@_@ Vortex in hemisphere L!';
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

  // Dynamic light/dark theme palettes for the live neural mesh, spheres, particles, and ASCII eyes
  const themePalette = React.useMemo<{
    light: {
      meshStart: string;
      meshEnd: string;
      eye: string;
      nodeActive: string;
      axon: string;
      particle: string;
      core: string;
    };
    dark: {
      meshStart: string;
      meshEnd: string;
      eye: string;
      nodeActive: string;
      axon: string;
      particle: string;
      core: string;
    };
  }>(() => {
    switch (effectiveMood) {
      case 'disconnected':
        return {
          light: {
            meshStart: '#EA580C',
            meshEnd: '#B91C1C',
            eye: '#7C2D12',
            nodeActive: '#EA580C',
            axon: '#C2410C',
            particle: '#7C2D12',
            core: '#FFEDD5',
          },
          dark: {
            meshStart: '#F97316',
            meshEnd: '#DC2626',
            eye: '#FFEDD5',
            nodeActive: '#FDBA74',
            axon: '#FB923C',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'error':
        return {
          light: {
            meshStart: '#E11D48',
            meshEnd: '#BE123C',
            eye: '#881337',
            nodeActive: '#E11D48',
            axon: '#BE123C',
            particle: '#881337',
            core: '#FFE4E6',
          },
          dark: {
            meshStart: '#FB7185',
            meshEnd: '#E11D48',
            eye: '#FFE4E6',
            nodeActive: '#FDA4AF',
            axon: '#F43F5E',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'guarded':
        return {
          light: {
            meshStart: '#D97706',
            meshEnd: '#B45309',
            eye: '#78350F',
            nodeActive: '#D97706',
            axon: '#B45309',
            particle: '#78350F',
            core: '#FEF3C7',
          },
          dark: {
            meshStart: '#FBBF24',
            meshEnd: '#D97706',
            eye: '#FEF3C7',
            nodeActive: '#FDE68A',
            axon: '#F59E0B',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'overclock':
        return {
          light: {
            meshStart: '#059669',
            meshEnd: '#047857',
            eye: '#064E3B',
            nodeActive: '#059669',
            axon: '#047857',
            particle: '#064E3B',
            core: '#ECFDF5',
          },
          dark: {
            meshStart: '#34D399',
            meshEnd: '#059669',
            eye: '#A7F3D0',
            nodeActive: '#6EE7B7',
            axon: '#10B981',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'dizzy':
        return {
          light: {
            meshStart: '#C026D3',
            meshEnd: '#7E22CE',
            eye: '#4A044E',
            nodeActive: '#A21CAF',
            axon: '#9333EA',
            particle: '#4A044E',
            core: '#FAE8FF',
          },
          dark: {
            meshStart: '#E879F9',
            meshEnd: '#9333EA',
            eye: '#FAE8FF',
            nodeActive: '#F0ABFC',
            axon: '#D946EF',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'loading':
        return {
          light: {
            meshStart: '#0284C7',
            meshEnd: '#1D4ED8',
            eye: '#0C4A6E',
            nodeActive: '#0369A1',
            axon: '#0284C7',
            particle: '#0C4A6E',
            core: '#E0F2FE',
          },
          dark: {
            meshStart: '#38BDF8',
            meshEnd: '#2563EB',
            eye: '#E0F2FE',
            nodeActive: '#7DD3FC',
            axon: '#38BDF8',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'thinking':
        return {
          light: {
            meshStart: '#7C3AED',
            meshEnd: '#4338CA',
            eye: '#2E1065',
            nodeActive: '#6D28D9',
            axon: '#5B21B6',
            particle: '#2E1065',
            core: '#F5F3FF',
          },
          dark: {
            meshStart: '#A78BFA',
            meshEnd: '#4F46E5',
            eye: '#F3E8FF',
            nodeActive: '#DDD6FE',
            axon: '#A78BFA',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      case 'happy':
        return {
          light: {
            meshStart: '#6366F1',
            meshEnd: '#3730A3',
            eye: '#1E1B4B',
            nodeActive: '#4F46E5',
            axon: '#4338CA',
            particle: '#312E81',
            core: '#EEF2FF',
          },
          dark: {
            meshStart: '#818CF8',
            meshEnd: '#4F46E5',
            eye: '#EEF2FF',
            nodeActive: '#C7D2FE',
            axon: '#818CF8',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
      default:
        return {
          light: {
            meshStart: '#6155F5',
            meshEnd: '#3730A3',
            eye: '#1E1B4B',
            nodeActive: '#4338CA',
            axon: '#4F46E5',
            particle: '#1E1B4B',
            core: '#EEF2FF',
          },
          dark: {
            meshStart: '#818CF8',
            meshEnd: '#4F46E5',
            eye: '#FFFFFF',
            nodeActive: '#A5B4FC',
            axon: '#6366F1',
            particle: '#FFFFFF',
            core: '#FFFFFF',
          },
        };
    }
  }, [effectiveMood]);

  const palette = {
    meshStart: 'var(--logy-mesh-start)',
    meshEnd: 'var(--logy-mesh-end)',
    eye: 'var(--logy-eye)',
    nodeActive: 'var(--logy-node-active)',
    axon: 'var(--logy-axon)',
    particle: 'var(--logy-particle)',
    core: 'var(--logy-core)',
  };

  const mascotStyle = {
    width: size,
    height: size,
    '--logy-light-mesh-start': themePalette.light.meshStart,
    '--logy-light-mesh-end': themePalette.light.meshEnd,
    '--logy-light-eye': themePalette.light.eye,
    '--logy-light-node-active': themePalette.light.nodeActive,
    '--logy-light-axon': themePalette.light.axon,
    '--logy-light-particle': themePalette.light.particle,
    '--logy-light-core': themePalette.light.core,
    '--logy-dark-mesh-start': themePalette.dark.meshStart,
    '--logy-dark-mesh-end': themePalette.dark.meshEnd,
    '--logy-dark-eye': themePalette.dark.eye,
    '--logy-dark-node-active': themePalette.dark.nodeActive,
    '--logy-dark-axon': themePalette.dark.axon,
    '--logy-dark-particle': themePalette.dark.particle,
    '--logy-dark-core': themePalette.dark.core,
  } as React.CSSProperties;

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

    // 1B. THINKING: Distinct ASCII (~  ?) thought-wave + bobbing question mark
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

    // 5. DISCONNECTED: Left eye ! exclamation + Right eye × cross drifting apart
    if (effectiveMood === 'disconnected') {
      if (isLeft) {
        return (
          <g>
            <line
              x1={0}
              y1={-2.0}
              x2={0}
              y2={0.5}
              stroke={palette.eye}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
            <circle cx={0} cy={1.85} r={0.58} fill={palette.eye} />
          </g>
        );
      }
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
            values="1;0.3;1"
            dur="0.9s"
            repeatCount="indefinite"
          />
        </path>
      );
    }

    // 6. ERROR: Pure ASCII ×  × crosses flashing in diagnostic alert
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

    // 7. GUARDED: Pure ASCII >  < angle brackets narrowing inward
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

    // 8. SLEEPING: Pure ASCII -  - horizontal dashes gently drifting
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

    // 9. DIZZY: Pure ASCII ~  ~ tilde waves rocking in counter-phase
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

    // 10. OVERCLOCK: Pure ASCII +  + fast counter-rotating pluses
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

    // 11. IDLE: Native >_ {/} code eyes OR clean |  | ASCII pipe bars (with - - blink)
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

  // Compute dynamic eye socket centers that drift apart when disconnected
  const leftEyeCenterDynamic = {
    x: r3(
      LEFT_EYE_CENTER.x +
        eyeOffset.x +
        (effectiveMood === 'disconnected' ? -2.2 : 0),
    ),
    y: r3(LEFT_EYE_CENTER.y + eyeOffset.y),
  };
  const rightEyeCenterDynamic = {
    x: r3(
      RIGHT_EYE_CENTER.x +
        eyeOffset.x +
        (effectiveMood === 'disconnected' ? 2.2 : 0),
    ),
    y: r3(RIGHT_EYE_CENTER.y + eyeOffset.y),
  };

  const { t, positions } = animFrame;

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
      style={mascotStyle}
      className={cn(
        'logy-mascot-surface relative inline-flex items-center justify-center select-none outline-none',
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

      {/* Live 44-Node / 96-Edge Kinematic SVG Stage (expanded viewBox so separated spheres never clip) */}
      <motion.svg
        viewBox="-6 -6 52 52"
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
            <feGaussianBlur stdDeviation="0.55" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ── 0. GUARDED AEGIS FORCEFIELD SHIELD DOME & ARMORED PERIMETER ── */}
        {effectiveMood === 'guarded' &&
          (() => {
            const shieldOrder = [
              10, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 21, 20, 19,
              18, 17, 16, 15, 14, 13, 12, 11,
            ];
            const pts = shieldOrder
              .map((idx) => {
                const p = positions[idx] ?? BRAIN_MESH_VERTICES[idx]!;
                return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
              })
              .join(' ');

            return (
              <g data-testid="logy-shield-barrier">
                {/* Translucent amber forcefield dome + solid armored node ring */}
                <polygon
                  points={pts}
                  fill={palette.axon}
                  fillOpacity={0.1}
                  stroke={palette.nodeActive}
                  strokeWidth={1.35}
                  strokeLinejoin="round"
                  filter={`url(#node-glow-${uid})`}
                />
                {/* Travelling hexagonal shield scan-pulse along the outer node wall */}
                <polygon
                  points={pts}
                  fill="none"
                  stroke={palette.particle}
                  strokeWidth={0.85}
                  strokeLinejoin="round"
                  strokeDasharray="12 32"
                  strokeDashoffset={r3(-(t * 28))}
                  opacity={0.8}
                />
              </g>
            );
          })()}

        {/* ── 1. LIVE KINEMATIC NEURAL EDGES (Stretch, Rotate, Pulse, or Snap on Disconnect) ── */}
        <g data-testid="logy-neural-edges">
          {BRAIN_MESH_EDGES.map((edge, edgeIdx) => {
            const p1 =
              positions[edge.fromIdx] ?? BRAIN_MESH_VERTICES[edge.fromIdx]!;
            const p2 =
              positions[edge.toIdx] ?? BRAIN_MESH_VERTICES[edge.toIdx]!;
            const currLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const stretchRatio = currLen / (edge.restLength || 1);

            const v1 = BRAIN_MESH_VERTICES[edge.fromIdx]!;
            const v2 = BRAIN_MESH_VERTICES[edge.toIdx]!;
            const isOuterShieldEdge =
              v1.ring === 'outer' && v2.ring === 'outer';
            const isShieldStrutEdge =
              (v1.ring === 'outer' && v2.ring !== 'outer') ||
              (v2.ring === 'outer' && v1.ring !== 'outer');

            // Corpus callosum bridges appear during active cross-hemisphere states, shield lock, or disconnect
            if (edge.hemisphere === 'bridge') {
              const showBridge =
                effectiveMood === 'thinking' ||
                effectiveMood === 'loading' ||
                effectiveMood === 'overclock' ||
                effectiveMood === 'guarded' ||
                effectiveMood === 'disconnected';
              if (!showBridge) return null;
            }

            // When disconnected or in error, edges stretch and snap when exceeding breakThreshold!
            const isRuptured =
              (effectiveMood === 'disconnected' || effectiveMood === 'error') &&
              stretchRatio > edge.breakThreshold;

            if (isRuptured) {
              // Render two retracting broken tether stubs on each sphere + spark gap
              const stubFactor = Math.max(
                0,
                0.28 - (stretchRatio - edge.breakThreshold) * 0.22,
              );
              if (stubFactor <= 0.02) return null;

              const s1x = r3(p1.x + (p2.x - p1.x) * stubFactor);
              const s1y = r3(p1.y + (p2.y - p1.y) * stubFactor);
              const s2x = r3(p2.x + (p1.x - p2.x) * stubFactor);
              const s2y = r3(p2.y + (p1.y - p2.y) * stubFactor);

              return (
                <g key={edge.id} opacity={0.65}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={s1x}
                    y2={s1y}
                    stroke={palette.axon}
                    strokeWidth={0.55}
                    strokeLinecap="round"
                    strokeDasharray="0.9 0.7"
                  />
                  <line
                    x1={p2.x}
                    y1={p2.y}
                    x2={s2x}
                    y2={s2y}
                    stroke={palette.axon}
                    strokeWidth={0.55}
                    strokeLinecap="round"
                    strokeDasharray="0.9 0.7"
                  />
                </g>
              );
            }

            // Clockwise angular progress for 'loading' snap-in assembly
            const midX = (v1.x + v2.x) * 0.5;
            const midY = (v1.y + v2.y) * 0.5;
            const edgeNormAngle =
              (Math.atan2(midX - 20, -(midY - 20)) + Math.PI) / (2 * Math.PI);
            const loadingCycle = (t * 0.42) % 1.25;
            const isLoadedEdge = loadingCycle >= edgeNormAngle;

            const isHighlighted =
              effectiveMood === 'overclock' ||
              (effectiveMood === 'loading' && isLoadedEdge) ||
              (effectiveMood === 'thinking' &&
                ((Math.floor(t * 2.5) % 2 === 0 &&
                  edge.hemisphere === 'left') ||
                  (Math.floor(t * 2.5) % 2 === 1 &&
                    edge.hemisphere === 'right') ||
                  edge.hemisphere === 'bridge')) ||
              (effectiveMood === 'guarded' && isOuterShieldEdge);

            const baseStrokeWidth = r3(
              effectiveMood === 'guarded' && isOuterShieldEdge
                ? 1.2
                : effectiveMood === 'guarded' && isShieldStrutEdge
                  ? 0.48
                  : edge.hemisphere === 'bridge'
                    ? effectiveMood === 'overclock'
                      ? 1.05
                      : 0.6
                    : isHighlighted
                      ? 0.96
                      : Math.max(0.45, 0.86 / Math.max(1, stretchRatio * 0.92)),
            );

            const baseOpacity =
              effectiveMood === 'sleeping'
                ? 0.52
                : effectiveMood === 'guarded' && isShieldStrutEdge
                  ? 0.38
                  : effectiveMood === 'loading' && !isLoadedEdge
                    ? 0.32
                    : 0.95;

            const dashArray =
              effectiveMood === 'loading' && !isLoadedEdge
                ? '0.9 1.1'
                : effectiveMood === 'guarded' && isShieldStrutEdge
                  ? '1.0 1.0'
                  : undefined;

            return (
              <g key={edge.id}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={
                    isHighlighted
                      ? palette.nodeActive
                      : `url(#brain-grad-${uid})`
                  }
                  strokeWidth={baseStrokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={dashArray}
                  opacity={baseOpacity}
                />
                {/* Travelling synaptic data packet on selected active edges */}
                {((effectiveMood === 'thinking' && edgeIdx % 6 === 0) ||
                  (effectiveMood === 'overclock' &&
                    (edge.hemisphere === 'bridge' || edgeIdx % 4 === 0)) ||
                  (effectiveMood === 'idle' && edgeIdx % 8 === 0)) && (
                  <circle
                    cx={r3(
                      p1.x +
                        (p2.x - p1.x) *
                          ((t * (effectiveMood === 'overclock' ? 2.4 : 0.9) +
                            edgeIdx * 0.17) %
                            1),
                    )}
                    cy={r3(
                      p1.y +
                        (p2.y - p1.y) *
                          ((t * (effectiveMood === 'overclock' ? 2.4 : 0.9) +
                            edgeIdx * 0.17) %
                            1),
                    )}
                    r={effectiveMood === 'overclock' ? 0.62 : 0.45}
                    fill={palette.particle}
                    opacity={0.9}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* ── 2. LIVE KINEMATIC NEURAL SPHERES (All 44 Vertices of the Brain Mesh) ── */}
        <g data-testid="logy-neural-spheres">
          {BRAIN_MESH_VERTICES.map((v, idx) => {
            const pos = positions[idx] ?? { x: v.x, y: v.y, scale: 1 };
            const effectiveRadius = r3(v.r * pos.scale);

            const nodeNormAngle =
              (Math.atan2(v.x - 20, -(v.y - 20)) + Math.PI) / (2 * Math.PI);
            const loadingCycle = (t * 0.42) % 1.25;
            const isLoadedNode = loadingCycle >= nodeNormAngle;

            const isLit =
              (effectiveMood === 'guarded' && v.ring === 'outer') ||
              (v.isPrimarySphere &&
                (effectiveMood === 'overclock' ||
                  effectiveMood === 'disconnected' ||
                  effectiveMood === 'dizzy' ||
                  (effectiveMood === 'loading' && isLoadedNode) ||
                  (effectiveMood === 'thinking' &&
                    ((Math.floor(t * 2.5) % 2 === 0 &&
                      v.hemisphere === 'left') ||
                      (Math.floor(t * 2.5) % 2 === 1 &&
                        v.hemisphere === 'right'))) ||
                  (effectiveMood === 'happy' &&
                    (Math.floor(t * 3.5) + (v.ring === 'inner' ? 0 : 1)) % 2 ===
                      0) ||
                  (effectiveMood === 'error' &&
                    (idx + Math.floor(t * 6)) % 2 === 0) ||
                  v.ring === 'inner'));

            return (
              <g key={v.id} transform={`translate(${pos.x}, ${pos.y})`}>
                {/* Base structural sphere matching LogyxCodeLogo */}
                <circle
                  r={effectiveRadius}
                  fill={
                    isLit ? palette.nodeActive : `url(#brain-grad-${uid})`
                  }
                  filter={
                    isLit && effectiveMood !== 'idle'
                      ? `url(#node-glow-${uid})`
                      : undefined
                  }
                />
                {/* Luminous core inside active spheres */}
                {isLit && (
                  <circle
                    r={r3(effectiveRadius * 0.44)}
                    fill={palette.core}
                    opacity={effectiveMood === 'sleeping' ? 0.45 : 0.92}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* ── 2B. DIZZY ORBITING HALO SATELLITES ── */}
        {effectiveMood === 'dizzy' && (
          <g data-testid="logy-dizzy-halo">
            <ellipse
              cx={r3(20 + Math.sin(t * 3.8) * 1.1)}
              cy={-1.2}
              rx={9.5}
              ry={2.1}
              fill="none"
              stroke={palette.nodeActive}
              strokeWidth={0.42}
              strokeDasharray="1.8 1.4"
              opacity={0.65}
            />
            {[0, 1, 2].map((starIdx) => {
              const starAngle = t * 4.5 + (starIdx * (2 * Math.PI)) / 3;
              const sx = r3(
                20 + Math.sin(t * 3.8) * 1.1 + Math.cos(starAngle) * 9.5,
              );
              const sy = r3(-1.2 + Math.sin(starAngle) * 2.1);
              return (
                <circle
                  key={`dizzy-star-${starIdx}`}
                  cx={sx}
                  cy={sy}
                  r={0.95}
                  fill={palette.particle}
                  stroke={palette.axon}
                  strokeWidth={0.45}
                />
              );
            })}
          </g>
        )}

        {/* ── 3. DYNAMIC SYNAPTIC PRIVACY LATTICE OVER EYE SOCKETS (Password Cover / Peek) ── */}
        {(effectiveMood === 'password-hidden' ||
          effectiveMood === 'password-peek') && (
          <g
            data-testid={
              effectiveMood === 'password-hidden'
                ? 'logy-hands-covering'
                : 'logy-hands-peeking'
            }
          >
            {/* Dynamic Left Eye Neural Shield Web connecting live inner-left spheres (0..3) */}
            <line
              x1={positions[0]?.x ?? 18.5}
              y1={positions[0]?.y ?? 12.9}
              x2={positions[2]?.x ?? 10.4}
              y2={positions[2]?.y ?? 23.7}
              stroke={palette.nodeActive}
              strokeWidth={0.55}
              strokeDasharray="1.1 0.7"
              opacity={0.85}
            />
            <line
              x1={positions[1]?.x ?? 10.4}
              y1={positions[1]?.y ?? 16.3}
              x2={positions[3]?.x ?? 18.5}
              y2={positions[3]?.y ?? 27.1}
              stroke={palette.nodeActive}
              strokeWidth={0.55}
              strokeDasharray="1.1 0.7"
              opacity={0.85}
            />
            {/* Dynamic Right Eye Neural Shield Web (only when password-hidden; opens when peeking!) */}
            {effectiveMood === 'password-hidden' && (
              <>
                <line
                  x1={positions[22]?.x ?? 21.5}
                  y1={positions[22]?.y ?? 12.9}
                  x2={positions[24]?.x ?? 29.6}
                  y2={positions[24]?.y ?? 23.7}
                  stroke={palette.nodeActive}
                  strokeWidth={0.55}
                  strokeDasharray="1.1 0.7"
                  opacity={0.85}
                />
                <line
                  x1={positions[23]?.x ?? 29.6}
                  y1={positions[23]?.y ?? 16.3}
                  x2={positions[25]?.x ?? 21.5}
                  y2={positions[25]?.y ?? 27.1}
                  stroke={palette.nodeActive}
                  strokeWidth={0.55}
                  strokeDasharray="1.1 0.7"
                  opacity={0.85}
                />
              </>
            )}
          </g>
        )}

        {/* ── 4. EXPRESSIVE ASCII EYES INSIDE THE BRAIN'S EYE SOCKETS ── */}
        {effectiveMood === 'idle' &&
        useClassicCodeEyesInIdle &&
        !isBlinking ? (
          <g
            transform={`translate(${r3(eyeOffset.x)}, ${r3(eyeOffset.y)})`}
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
            {/* Left Eye Socket */}
            <g
              transform={`translate(${leftEyeCenterDynamic.x}, ${leftEyeCenterDynamic.y})`}
            >
              {renderEyeExpression('left')}
            </g>

            {/* Right Eye Socket */}
            <g
              transform={`translate(${rightEyeCenterDynamic.x}, ${rightEyeCenterDynamic.y})`}
            >
              {renderEyeExpression('right')}
            </g>
          </>
        )}

        {/* ── 5. FLOATING SLEEP Zzz TOKENS ── */}
        {effectiveMood === 'sleeping' && (
          <g
            data-testid="logy-sleep-zzz"
            fill={palette.nodeActive}
            className="font-mono font-bold"
          >
            <text
              x={29.5}
              y={r3(4.5 - Math.sin(t * 1.5) * 0.8)}
              fontSize={3.6}
              opacity={0.85}
            >
              z
            </text>
            <text
              x={33.0}
              y={r3(1.2 - Math.cos(t * 1.5) * 0.8)}
              fontSize={4.8}
              opacity={0.6}
            >
              Z
            </text>
          </g>
        )}
      </motion.svg>
    </div>
  );
}

export default LogyMascot;
