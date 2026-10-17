import { distanceBetween } from '../geometry/math.js';
import type { Point, StrokeStyle } from '../model/types.js';

export interface SketchShapePaths {

  readonly fillPath: string;
  readonly hachurePath: string;
  readonly strokePath: string;
}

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
  const amp = Math.min(3.2, Math.max(0.5, len * 0.015)) * roughness;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bowing = jitter(rand, amp * 1.1);
  const c1x = a.x + dx * 0.33 + bowing + jitter(rand, amp * 0.7);
  const c1y = a.y + dy * 0.33 - bowing + jitter(rand, amp * 0.7);
  const c2x = a.x + dx * 0.68 - bowing * 0.5 + jitter(rand, amp * 0.7);
  const c2y = a.y + dy * 0.68 + bowing * 0.5 + jitter(rand, amp * 0.7);
  const sx = a.x + jitter(rand, amp * 0.45);
  const sy = a.y + jitter(rand, amp * 0.45);
  const ex = b.x + jitter(rand, amp * 0.45);
  const ey = b.y + jitter(rand, amp * 0.45);
  return `M ${fmt(sx)} ${fmt(sy)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(ex)} ${fmt(ey)}`;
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
  const pass2 = singleSketchSegment(a, b, rand, roughness * 0.7);
  return `${pass1} ${pass2}`;
}

export function sketchRectHachurePath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.2,
  gap = 11,
): string {
  const rand = createSeededRandom(seed + 101);
  const lines: string[] = [];
  const total = width + height;
  for (let d = gap; d < total - gap; d += gap) {
    const x1 = Math.max(4, d - (height - 4));
    const y1 = Math.min(height - 4, d - 4);
    const x2 = Math.min(width - 4, d - 4);
    const y2 = Math.max(4, d - (width - 4));
    if (x2 > x1 && y1 > y2) {
      lines.push(singleSketchSegment({ x: x1, y: y1 }, { x: x2, y: y2 }, rand, roughness * 0.65));
    }
  }
  return lines.join(' ');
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
  const amp = Math.min(3.5, Math.max(0.6, span * 0.012)) * roughness;

  const c1x = control.x + jitter(rand, amp * 1.4);
  const c1y = control.y + jitter(rand, amp * 1.4);
  const c2x = control.x + jitter(rand, amp * 0.85);
  const c2y = control.y + jitter(rand, amp * 0.85);

  const p0x = p0.x + jitter(rand, amp * 0.4);
  const p0y = p0.y + jitter(rand, amp * 0.4);
  const p2x = p2.x + jitter(rand, amp * 0.4);
  const p2y = p2.y + jitter(rand, amp * 0.4);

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
  headLength = 16,
): string {
  const angle = Math.atan2(tip.y - tangentOrigin.y, tip.x - tangentOrigin.x);
  const spread = Math.PI / 5.8;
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
): SketchShapePaths {
  if (vertices.length === 0) {
    return { fillPath: '', hachurePath: '', strokePath: '' };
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
  return { fillPath, hachurePath: '', strokePath: strokeParts.join(' ') };
}

export function sketchRectPath(
  width: number, height: number, seed: number, roughness = 1.4, roundness = 0,
): SketchShapePaths {
  const r = roundness > 0 ? Math.min(roundness, width / 4, height / 4) : 0;
  const hachurePath = sketchRectHachurePath(width, height, seed, roughness, 12);
  if (r <= 1) {
    const poly = sketchPolygonPath([{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }], seed, roughness);
    return { ...poly, hachurePath };
  }
  const fillPath = `M ${fmt(r)} 0 L ${fmt(width - r)} 0 Q ${fmt(width)} 0 ${fmt(width)} ${fmt(r)} L ${fmt(width)} ${fmt(height - r)} Q ${fmt(width)} ${fmt(height)} ${fmt(width - r)} ${fmt(height)} L ${fmt(r)} ${fmt(height)} Q 0 ${fmt(height)} 0 ${fmt(height - r)} L 0 ${fmt(r)} Q 0 0 ${fmt(r)} 0 Z`;
  const strokePath = [
    sketchLinePath({ x: r, y: 0 }, { x: width - r, y: 0 }, seed, roughness),
    sketchQuadraticCurvePath({ x: width - r, y: 0 }, { x: width, y: 0 }, { x: width, y: r }, seed + 7, roughness),
    sketchLinePath({ x: width, y: r }, { x: width, y: height - r }, seed + 19, roughness),
    sketchQuadraticCurvePath({ x: width, y: height - r }, { x: width, y: height }, { x: width - r, y: height }, seed + 29, roughness),
    sketchLinePath({ x: width - r, y: height }, { x: r, y: height }, seed + 37, roughness),
    sketchQuadraticCurvePath({ x: r, y: height }, { x: 0, y: height }, { x: 0, y: height - r }, seed + 47, roughness),
    sketchLinePath({ x: 0, y: height - r }, { x: 0, y: r }, seed + 57, roughness),
    sketchQuadraticCurvePath({ x: 0, y: r }, { x: 0, y: 0 }, { x: r, y: 0 }, seed + 67, roughness),
  ].join(' ');
  return { fillPath, strokePath, hachurePath };
}

export function sketchCollapsedDeckPath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): string {
  const card2 = [
    sketchLinePath({ x: 8, y: height }, { x: 8, y: height + 6 }, seed + 41, roughness),
    sketchLinePath({ x: 8, y: height + 6 }, { x: width + 6, y: height + 6 }, seed + 43, roughness),
    sketchLinePath({ x: width + 6, y: 8 }, { x: width + 6, y: height + 6 }, seed + 47, roughness),
    sketchLinePath({ x: width, y: 8 }, { x: width + 6, y: 8 }, seed + 53, roughness),
  ].join(' ');
  const card3 = [
    sketchLinePath({ x: 16, y: height + 6 }, { x: 16, y: height + 12 }, seed + 59, roughness),
    sketchLinePath({ x: 16, y: height + 12 }, { x: width + 12, y: height + 12 }, seed + 61, roughness),
    sketchLinePath({ x: width + 12, y: 16 }, { x: width + 12, y: height + 12 }, seed + 67, roughness),
    sketchLinePath({ x: width + 6, y: 16 }, { x: width + 12, y: 16 }, seed + 71, roughness),
  ].join(' ');
  const tab = [
    sketchLinePath({ x: 14, y: 0 }, { x: 22, y: -9 }, seed + 73, roughness),
    sketchLinePath({ x: 22, y: -9 }, { x: 88, y: -9 }, seed + 79, roughness),
    sketchLinePath({ x: 88, y: -9 }, { x: 96, y: 0 }, seed + 83, roughness),
  ].join(' ');
  return `${tab} ${card2} ${card3}`;
}

export function sketchDiamondPath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): SketchShapePaths {
  const hw = width / 2;
  const hh = height / 2;
  return sketchPolygonPath(
    [{ x: hw, y: 0 }, { x: width, y: hh }, { x: hw, y: height }, { x: 0, y: hh }],
    seed,
    roughness,
  );
}

export function sketchEllipsePath(
  width: number,
  height: number,
  seed: number,
  roughness = 1.4,
): SketchShapePaths {
  const rand = createSeededRandom(seed);
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(width / 2, 2);
  const ry = Math.max(height / 2, 2);
  const steps = 28;
  const amp = Math.min(1.4, Math.max(0.25, Math.min(rx, ry) * 0.015)) * roughness;

  const loopPts: Point[] = [];
  for (let i = 0; i <= steps + 1; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    const radialJitter = roughness > 0 ? jitter(rand, amp) : 0;
    loopPts.push({
      x: cx + (rx + radialJitter) * Math.cos(theta),
      y: cy + (ry + radialJitter) * Math.sin(theta),
    });
  }
  const strokePath = sketchFreehandPath(loopPts);
  const fillPath = `${strokePath} Z`;
  return {
    fillPath,
    hachurePath: '',
    strokePath,
  };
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

export function getStrokeDasharray(
  strokeStyle: StrokeStyle,
  strokeWidth = 2,
): string | undefined {
  if (strokeStyle === 'dashed') return `${Math.round(strokeWidth * 4 + 3)} ${Math.round(strokeWidth * 2.5 + 2)}`;
  if (strokeStyle === 'dotted') return `${Math.max(2, Math.round(strokeWidth))} ${Math.round(strokeWidth * 2.5 + 3)}`;
  return undefined;
}

