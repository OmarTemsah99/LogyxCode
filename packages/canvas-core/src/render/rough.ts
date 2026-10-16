import { distanceBetween } from '../geometry/math.js';
import type { Point } from '../model/types.js';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jitter(rand: () => number, amplitude: number): number {
  return (rand() - 0.5) * 2 * amplitude;
}

function fmt(n: number): string {
  return n.toFixed(1);
}

function singleSketchSegment(
  a: Point,
  b: Point,
  rand: () => number,
  roughness: number,
): string {
  const len = distanceBetween(a, b);
  const amp = Math.min(2.8, Math.max(0.4, len * 0.012)) * roughness;
  const midX = (a.x + b.x) / 2 + jitter(rand, amp * 1.4);
  const midY = (a.y + b.y) / 2 + jitter(rand, amp * 1.4);
  const sx = a.x + jitter(rand, amp * 0.5);
  const sy = a.y + jitter(rand, amp * 0.5);
  const ex = b.x + jitter(rand, amp * 0.5);
  const ey = b.y + jitter(rand, amp * 0.5);
  return `M ${fmt(sx)} ${fmt(sy)} Q ${fmt(midX)} ${fmt(midY)} ${fmt(ex)} ${fmt(ey)}`;
}

export function sketchLinePath(
  a: Point,
  b: Point,
  seed: number,
  roughness = 1.4,
): string {
  const rand = createSeededRandom(seed);
  if (roughness <= 0) {
    return `M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`;
  }
  const pass1 = singleSketchSegment(a, b, rand, roughness);
  const pass2 = singleSketchSegment(a, b, rand, roughness * 0.65);
  return `${pass1} ${pass2}`;
}

export function sketchQuadraticCurvePath(
  p0: Point,
  control: Point,
  p2: Point,
  seed: number,
  roughness = 1.4,
): string {
  const rand = createSeededRandom(seed);
  if (roughness <= 0) {
    return `M ${fmt(p0.x)} ${fmt(p0.y)} Q ${fmt(control.x)} ${fmt(control.y)} ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  const span = distanceBetween(p0, p2);
  const amp = Math.min(3.2, Math.max(0.5, span * 0.01)) * roughness;

  const c1x = control.x + jitter(rand, amp * 1.3);
  const c1y = control.y + jitter(rand, amp * 1.3);
  const c2x = control.x + jitter(rand, amp * 0.8);
  const c2y = control.y + jitter(rand, amp * 0.8);

  const p0x = p0.x + jitter(rand, amp * 0.35);
  const p0y = p0.y + jitter(rand, amp * 0.35);
  const p2x = p2.x + jitter(rand, amp * 0.35);
  const p2y = p2.y + jitter(rand, amp * 0.35);

  return (
    `M ${fmt(p0.x)} ${fmt(p0.y)} Q ${fmt(c1x)} ${fmt(c1y)} ${fmt(p2.x)} ${fmt(p2.y)} ` +
    `M ${fmt(p0x)} ${fmt(p0y)} Q ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2x)} ${fmt(p2y)}`
  );
}

export function sketchArrowheadPath(
  tip: Point,
  tangentOrigin: Point,
  seed: number,
  roughness = 1.2,
  headLength = 15,
): string {
  const angle = Math.atan2(tip.y - tangentOrigin.y, tip.x - tangentOrigin.x);
  const spread = Math.PI / 6.2;
  const wing1: Point = {
    x: tip.x - headLength * Math.cos(angle - spread),
    y: tip.y - headLength * Math.sin(angle - spread),
  };
  const wing2: Point = {
    x: tip.x - headLength * Math.cos(angle + spread),
    y: tip.y - headLength * Math.sin(angle + spread),
  };
  return (
    `${sketchLinePath(wing1, tip, seed + 17, roughness)} ` +
    `${sketchLinePath(wing2, tip, seed + 31, roughness)}`
  );
}

export function sketchPolygonPath(
  vertices: readonly Point[],
  seed: number,
  roughness = 1.4,
): { readonly fillPath: string; readonly strokePath: string } {
  if (vertices.length === 0) {
    return { fillPath: '', strokePath: '' };
  }
  const fillParts = vertices.map(
    (pt, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(pt.x)} ${fmt(pt.y)}`,
  );
  const fillPath = `${fillParts.join(' ')} Z`;

  const strokeParts: string[] = [];
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i]!;
    const b = vertices[(i + 1) % vertices.length]!;
    strokeParts.push(sketchLinePath(a, b, seed + i * 19, roughness));
  }
  return { fillPath, strokePath: strokeParts.join(' ') };
}

export function sketchRectPath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): { readonly fillPath: string; readonly strokePath: string } {
  return sketchPolygonPath(
    [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height },
    ],
    seed,
    roughness,
  );
}

export function sketchDiamondPath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): { readonly fillPath: string; readonly strokePath: string } {
  const hw = width / 2;
  const hh = height / 2;
  return sketchPolygonPath(
    [
      { x: hw, y: 0 },
      { x: width, y: hh },
      { x: hw, y: height },
      { x: 0, y: hh },
    ],
    seed,
    roughness,
  );
}

export function sketchEllipsePath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): { readonly fillPath: string; readonly strokePath: string } {
  const rand = createSeededRandom(seed);
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(width / 2, 2);
  const ry = Math.max(height / 2, 2);
  const steps = 20;
  const amp = Math.min(2.4, Math.max(0.4, Math.min(rx, ry) * 0.03)) * roughness;

  const buildLoop = (jitterScale: number): string => {
    const pts: Point[] = [];
    for (let i = 0; i < steps; i += 1) {
      const theta = (i / steps) * Math.PI * 2;
      pts.push({
        x: cx + rx * Math.cos(theta) + jitter(rand, amp * jitterScale),
        y: cy + ry * Math.sin(theta) + jitter(rand, amp * jitterScale),
      });
    }
    const commands = pts.map(
      (pt, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(pt.x)} ${fmt(pt.y)}`,
    );
    return `${commands.join(' ')} Z`;
  };

  const fillPath = buildLoop(0.35);
  const pass1 = buildLoop(1.0);
  const pass2 = roughness > 0 ? buildLoop(0.6) : '';
  return { fillPath, strokePath: `${pass1} ${pass2}`.trim() };
}

export function sketchFreehandPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0]!;
    return `M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(p.x + 0.5)} ${fmt(p.y + 0.5)}`;
  }
  const parts: string[] = [`M ${fmt(points[0]!.x)} ${fmt(points[0]!.y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i]!;
    const next = points[i + 1]!;
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    parts.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(midX)} ${fmt(midY)}`);
  }
  const last = points[points.length - 1]!;
  parts.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return parts.join(' ');
}
