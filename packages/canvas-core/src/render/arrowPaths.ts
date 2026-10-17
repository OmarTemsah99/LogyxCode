import { computeBezierControlPointForMidpoint, distanceBetween, midpointBetween } from '../geometry/math.js';
import { resolveArrowEndpoints } from '../hierarchy/hierarchy.js';
import type { ArrowElement, ArrowheadStyle, ArrowRouting, CanvasElement, LineElement, Point } from '../model/types.js';
import { sketchArrowheadPath, sketchLinePath, sketchPolygonPath, sketchQuadraticCurvePath } from './rough.js';

export interface SegmentMidpointHandle {
  readonly segmentIndex: number;
  readonly point: Point;
}

export interface WaypointHandle {
  readonly pointIndex: number;
  readonly point: Point;
  readonly isLegacyControlPoint?: boolean;
}

export interface StyledArrowheadPaths {
  readonly strokePath: string;
  readonly fillPath?: string;
}

export interface ResolvedLinearGeometry {
  readonly routing: ArrowRouting;
  readonly worldPoints: readonly Point[];
  readonly waypointHandles: readonly WaypointHandle[];
  readonly segmentMidpoints: readonly SegmentMidpointHandle[];
  readonly strokePath: string;
  readonly hitPath: string;
  readonly startArrowhead: StyledArrowheadPaths | null;
  readonly endArrowhead: StyledArrowheadPaths | null;
  readonly isStartProxied: boolean;
  readonly isEndProxied: boolean;
}

export function sketchStyledArrowhead(
  style: ArrowheadStyle | undefined, tip: Point, tangentOrigin: Point, seed: number, roughness = 1.2, headLength = 15,
): StyledArrowheadPaths | null {
  if (!style || style === 'none') return null;
  if (style === 'arrow') return { strokePath: sketchArrowheadPath(tip, tangentOrigin, seed, roughness, headLength) };
  const angle = Math.atan2(tip.y - tangentOrigin.y, tip.x - tangentOrigin.x);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  if (style === 'bar') {
    const half = headLength * 0.52;
    return { strokePath: sketchLinePath({ x: tip.x - sin * half, y: tip.y + cos * half }, { x: tip.x + sin * half, y: tip.y - cos * half }, seed + 19, roughness) };
  }
  if (style === 'triangle') {
    const sp = Math.PI / 5.6;
    const w1 = { x: tip.x - headLength * Math.cos(angle - sp), y: tip.y - headLength * Math.sin(angle - sp) };
    const w2 = { x: tip.x - headLength * Math.cos(angle + sp), y: tip.y - headLength * Math.sin(angle + sp) };
    const poly = sketchPolygonPath([tip, w1, w2], seed + 23, roughness);
    return { strokePath: poly.strokePath, fillPath: poly.fillPath };
  }
  if (style === 'diamond') {
    const len = headLength * 1.1, hw = headLength * 0.42;
    const mid = { x: tip.x - cos * (len * 0.5), y: tip.y - sin * (len * 0.5) };
    const back = { x: tip.x - cos * len, y: tip.y - sin * len };
    const poly = sketchPolygonPath([tip, { x: mid.x - sin * hw, y: mid.y + cos * hw }, back, { x: mid.x + sin * hw, y: mid.y - cos * hw }], seed + 29, roughness);
    return { strokePath: poly.strokePath, fillPath: poly.fillPath };
  }
  const r = headLength * 0.36, cx = tip.x - cos * r, cy = tip.y - sin * r;
  const pts = Array.from({ length: 10 }, (_, i) => ({ x: cx + Math.cos((i / 10) * Math.PI * 2) * r, y: cy + Math.sin((i / 10) * Math.PI * 2) * r }));
  const poly = sketchPolygonPath(pts, seed + 37, roughness * 0.8);
  return { strokePath: poly.strokePath, fillPath: poly.fillPath };
}

export function buildElbowVertices(points: readonly Point[]): Point[] {
  if (points.length < 2) return [...points];
  const out: Point[] = [points[0]!];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!, b = points[i + 1]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dx) > 2 && Math.abs(dy) > 2) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        const midX = Math.round((a.x + b.x) / 2);
        out.push({ x: midX, y: a.y }, { x: midX, y: b.y });
      } else {
        const midY = Math.round((a.y + b.y) / 2);
        out.push({ x: a.x, y: midY }, { x: b.x, y: midY });
      }
    }
    out.push(b);
  }
  return out;
}

function buildCurvedMultiPointPaths(
  pts: readonly Point[], seed: number, roughness: number,
): { strokePath: string; hitPath: string; startTangent: Point; endTangent: Point } {
  const first = pts[0]!, last = pts[pts.length - 1]!;
  if (pts.length === 2) {
    return { strokePath: sketchLinePath(first, last, seed, roughness), hitPath: `M ${first.x} ${first.y} L ${last.x} ${last.y}`, startTangent: last, endTangent: first };
  }
  if (pts.length === 3) {
    const ctrl = computeBezierControlPointForMidpoint(first, last, pts[1]!);
    return { strokePath: sketchQuadraticCurvePath(first, ctrl, last, seed, roughness), hitPath: `M ${first.x} ${first.y} Q ${ctrl.x} ${ctrl.y} ${last.x} ${last.y}`, startTangent: ctrl, endTangent: ctrl };
  }
  const strokeParts: string[] = [], hitParts: string[] = [`M ${first.x} ${first.y}`];
  let segStart = first;
  for (let i = 1; i < pts.length - 2; i += 1) {
    const ctrl = pts[i]!, nextMid = midpointBetween(ctrl, pts[i + 1]!);
    strokeParts.push(sketchQuadraticCurvePath(segStart, ctrl, nextMid, seed + i * 17, roughness));
    hitParts.push(`Q ${ctrl.x} ${ctrl.y} ${nextMid.x} ${nextMid.y}`);
    segStart = nextMid;
  }
  const lastCtrl = pts[pts.length - 2]!;
  strokeParts.push(sketchQuadraticCurvePath(segStart, lastCtrl, last, seed + 97, roughness));
  hitParts.push(`Q ${lastCtrl.x} ${lastCtrl.y} ${last.x} ${last.y}`);
  return { strokePath: strokeParts.join(' '), hitPath: hitParts.join(' '), startTangent: pts[1]!, endTangent: lastCtrl };
}

function extractLinearWorldPoints(
  element: ArrowElement | LineElement, elements: ReadonlyMap<string, CanvasElement>,
): { worldPoints: Point[]; waypointHandles: WaypointHandle[]; isStartProxied: boolean; isEndProxied: boolean } | null {
  if (element.type === 'arrow') {
    const res = resolveArrowEndpoints(element, elements);
    if (!res) return null;
    const middle = element.points.slice(1, -1).map((pt) => ({ x: element.x + pt.x, y: element.y + pt.y }));
    if (middle.length > 0) {
      return { worldPoints: [res.startPoint, ...middle, res.endPoint], waypointHandles: middle.map((point, idx) => ({ pointIndex: idx + 1, point })), isStartProxied: res.isStartProxied, isEndProxied: res.isEndProxied };
    }
    if (element.controlPoint) {
      return { worldPoints: [res.startPoint, res.curveMidpoint, res.endPoint], waypointHandles: [{ pointIndex: 1, point: res.curveMidpoint, isLegacyControlPoint: true }], isStartProxied: res.isStartProxied, isEndProxied: res.isEndProxied };
    }
    return { worldPoints: [res.startPoint, res.endPoint], waypointHandles: [], isStartProxied: res.isStartProxied, isEndProxied: res.isEndProxied };
  }
  const rawPts = element.points.length >= 2
    ? element.points.map((pt) => ({ x: element.x + pt.x, y: element.y + pt.y }))
    : [{ x: element.x, y: element.y }, { x: element.x + element.width, y: element.y + element.height }];
  if (rawPts.length === 2 && element.controlPoint) {
    const mid = midpointBetween(rawPts[0]!, rawPts[1]!);
    const curveMid = { x: mid.x + element.controlPoint.x, y: mid.y + element.controlPoint.y };
    return { worldPoints: [rawPts[0]!, curveMid, rawPts[1]!], waypointHandles: [{ pointIndex: 1, point: curveMid, isLegacyControlPoint: true }], isStartProxied: false, isEndProxied: false };
  }
  return { worldPoints: rawPts, waypointHandles: rawPts.slice(1, -1).map((point, idx) => ({ pointIndex: idx + 1, point })), isStartProxied: false, isEndProxied: false };
}

export function resolveLinearGeometry(
  element: ArrowElement | LineElement, elements: ReadonlyMap<string, CanvasElement>,
): ResolvedLinearGeometry | null {
  const extracted = extractLinearWorldPoints(element, elements);
  if (!extracted) return null;
  const { worldPoints, waypointHandles, isStartProxied, isEndProxied } = extracted;
  const routing: ArrowRouting = element.routing ?? element.style.routing ?? 'straight';
  const segmentMidpoints: SegmentMidpointHandle[] = [];
  for (let i = 0; i < worldPoints.length - 1; i += 1) {
    if (distanceBetween(worldPoints[i]!, worldPoints[i + 1]!) >= 24) {
      segmentMidpoints.push({ segmentIndex: i, point: midpointBetween(worldPoints[i]!, worldPoints[i + 1]!) });
    }
  }
  let strokePath = '', hitPath = '';
  let startTangent = worldPoints[1] ?? worldPoints[0]!, endTangent = worldPoints[worldPoints.length - 2] ?? worldPoints[0]!;
  if (routing === 'curved') {
    const curved = buildCurvedMultiPointPaths(worldPoints, element.seed, element.style.roughness);
    strokePath = curved.strokePath; hitPath = curved.hitPath; startTangent = curved.startTangent; endTangent = curved.endTangent;
  } else {
    const polyPts = routing === 'elbow' ? buildElbowVertices(worldPoints) : worldPoints;
    strokePath = polyPts.slice(0, -1).map((pt, i) => sketchLinePath(pt, polyPts[i + 1]!, element.seed + i * 23, element.style.roughness)).join(' ');
    hitPath = polyPts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
    startTangent = polyPts[1] ?? polyPts[0]!; endTangent = polyPts[polyPts.length - 2] ?? polyPts[0]!;
  }
  const startHeadStyle = element.startArrowhead ?? element.style.startArrowhead ?? 'none';
  const endHeadStyle = element.endArrowhead ?? element.style.endArrowhead ?? (element.type === 'arrow' ? 'arrow' : 'none');
  return {
    routing, worldPoints, waypointHandles, segmentMidpoints, strokePath, hitPath, isStartProxied, isEndProxied,
    startArrowhead: sketchStyledArrowhead(startHeadStyle, worldPoints[0]!, startTangent, element.seed + 7, element.style.roughness),
    endArrowhead: sketchStyledArrowhead(endHeadStyle, worldPoints[worldPoints.length - 1]!, endTangent, element.seed + 13, element.style.roughness),
  };
}

export function applyLinearWorldPoints<T extends ArrowElement | LineElement>(
  element: T, worldPoints: readonly Point[], extraPatch?: Partial<T>,
): T {
  const origin = worldPoints[0] ?? { x: element.x, y: element.y };
  const ox = Math.round(origin.x), oy = Math.round(origin.y);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const relPoints = worldPoints.map((pt) => {
    const rx = Math.round(pt.x) - ox, ry = Math.round(pt.y) - oy;
    if (rx < minX) minX = rx;
    if (ry < minY) minY = ry;
    if (rx > maxX) maxX = rx;
    if (ry > maxY) maxY = ry;
    return { x: rx, y: ry };
  });
  return {
    ...element, ...extraPatch, x: ox, y: oy,
    width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY),
    points: relPoints, controlPoint: null, version: element.version + 1, updatedAt: Date.now(),
  };
}

export function removeLinearWaypoint<T extends ArrowElement | LineElement>(
  element: T, worldPoints: readonly Point[], pointIndex: number,
): T {
  if (worldPoints.length <= 2) return applyLinearWorldPoints(element, worldPoints);
  return applyLinearWorldPoints(element, worldPoints.filter((_, idx) => idx !== pointIndex));
}
