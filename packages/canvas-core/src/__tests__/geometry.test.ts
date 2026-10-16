import { describe, expect, it } from '@jest/globals';
import {
  addPoints,
  clamp,
  computeBezierControlPointForMidpoint,
  distanceBetween,
  distanceToQuadraticBezier,
  distanceToSegment,
  doBoundsIntersect,
  evaluateQuadraticBezier,
  getElementBounds,
  getElementCenter,
  getRectBorderIntersection,
  getShapeBorderIntersection,
  isBoundsContainedIn,
  isPointInBounds,
  rotatePoint,
  screenToWorld,
  snapToGrid,
  subtractPoints,
  worldToScreen,
  zoomCameraAtPoint,
} from '../geometry/math.js';
import {
  createArrowElement,
  createCardElement,
  createDrawElement,
  createLineElement,
  createShapeElement,
  createTextElement,
  migrateSceneSnapshot,
  SCENE_SCHEMA_VERSION,
} from '../model/types.js';
import {
  sketchArrowheadPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchFreehandPath,
  sketchLinePath,
  sketchQuadraticCurvePath,
  sketchRectPath,
} from '../render/rough.js';

describe('geometry, model, and hand-drawn sketch helpers', () => {
  it('should perform basic point vector arithmetic and clamping', () => {
    expect(addPoints({ x: 3, y: 4 }, { x: 1, y: -2 })).toEqual({ x: 4, y: 2 });
    expect(subtractPoints({ x: 10, y: 5 }, { x: 4, y: 2 })).toEqual({ x: 6, y: 3 });
    expect(distanceBetween({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(snapToGrid(23, 10)).toBe(20);
    expect(snapToGrid(23, 0)).toBe(23);
  });

  it('should rotate points and evaluate point-in-bounds with rotation', () => {
    const center = { x: 50, y: 50 };
    const rotated = rotatePoint({ x: 60, y: 50 }, center, Math.PI / 2);
    expect(rotated.x).toBeCloseTo(50);
    expect(rotated.y).toBeCloseTo(60);

    const bounds = { x: 0, y: 0, width: 100, height: 60 };
    expect(isPointInBounds({ x: 50, y: 30 }, bounds)).toBe(true);
    expect(isPointInBounds({ x: 150, y: 30 }, bounds)).toBe(false);
    expect(isPointInBounds({ x: 50, y: 30 }, bounds, Math.PI / 4)).toBe(true);
  });

  it('should compute bounds for shapes, lines, freehand draws, and multi-point arrows', () => {
    const rect = createShapeElement('rect', { x: 10, y: 20, width: 120, height: 80 });
    expect(getElementBounds(rect)).toEqual({ x: 10, y: 20, width: 120, height: 80 });
    expect(getElementCenter(getElementBounds(rect))).toEqual({ x: 70, y: 60 });

    const line = createLineElement({
      x: 10,
      y: 10,
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 30 },
      ],
    });
    expect(getElementBounds(line)).toEqual({ x: 10, y: 10, width: 40, height: 30 });

    const draw = createDrawElement({
      x: 5,
      y: 5,
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 15 },
      ],
    });
    expect(getElementBounds(draw)).toEqual({ x: 5, y: 5, width: 20, height: 15 });

    const arrow = createArrowElement({
      x: 100,
      y: 200,
      points: [
        { x: 0, y: 0 },
        { x: 50, y: -40 },
        { x: 120, y: 30 },
      ],
    });
    expect(getElementBounds(arrow)).toEqual({
      x: 100,
      y: 160,
      width: 120,
      height: 70,
    });
  });

  it('should check containment, intersection, segment distance, and quadratic Bezier midpoint math', () => {
    const outer = { x: 0, y: 0, width: 200, height: 200 };
    const inner = { x: 20, y: 20, width: 50, height: 50 };
    const outside = { x: 250, y: 250, width: 40, height: 40 };

    expect(isBoundsContainedIn(inner, outer)).toBe(true);
    expect(isBoundsContainedIn(outer, inner)).toBe(false);
    expect(doBoundsIntersect(outer, inner)).toBe(true);
    expect(doBoundsIntersect(outer, outside)).toBe(false);

    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(3);

    const p0 = { x: 0, y: 0 };
    const p2 = { x: 100, y: 0 };
    const desiredApex = { x: 50, y: -40 };
    const control = computeBezierControlPointForMidpoint(p0, p2, desiredApex);
    expect(evaluateQuadraticBezier(p0, control, p2, 0.5)).toEqual(desiredApex);
    expect(distanceToQuadraticBezier(desiredApex, p0, control, p2)).toBeCloseTo(0, 1);
  });

  it('should convert world/screen coordinates and zoom preserving anchor point', () => {
    const camera = { scrollX: 100, scrollY: 50, zoom: 2 };
    const worldPt = { x: 25, y: 40 };
    const screenPt = worldToScreen(worldPt, camera);
    expect(screenPt).toEqual({ x: 150, y: 130 });
    expect(screenToWorld(screenPt, camera)).toEqual(worldPt);

    const zoomed = zoomCameraAtPoint(camera, 4, screenPt);
    expect(screenToWorld(screenPt, zoomed)).toEqual(worldPt);
  });

  it('should compute shape-aware border intersections and deterministic hand-drawn SVG paths', () => {
    const bounds = { x: 0, y: 0, width: 100, height: 100 };
    expect(getRectBorderIntersection(bounds, { x: 200, y: 50 })).toEqual({ x: 100, y: 50 });

    const ellipse = createShapeElement('ellipse', { x: 0, y: 0, width: 100, height: 100 });
    const diamond = createShapeElement('diamond', { x: 0, y: 0, width: 100, height: 100 });
    expect(getShapeBorderIntersection(ellipse, { x: 200, y: 50 }).x).toBeCloseTo(100);
    expect(getShapeBorderIntersection(diamond, { x: 200, y: 50 }).x).toBeCloseTo(100);

    const rectSketch1 = sketchRectPath(120, 80, 42);
    const rectSketch2 = sketchRectPath(120, 80, 42);
    expect(rectSketch1).toEqual(rectSketch2);
    expect(sketchDiamondPath(120, 80, 42).strokePath.length).toBeGreaterThan(10);
    expect(sketchEllipsePath(120, 80, 42).strokePath.length).toBeGreaterThan(10);
    expect(sketchLinePath({ x: 0, y: 0 }, { x: 50, y: 50 }, 42, 0)).toContain('L 50.0 50.0');
    expect(
      sketchQuadraticCurvePath({ x: 0, y: 0 }, { x: 25, y: -20 }, { x: 50, y: 0 }, 42).length,
    ).toBeGreaterThan(10);
    expect(sketchArrowheadPath({ x: 50, y: 0 }, { x: 0, y: 0 }, 42).length).toBeGreaterThan(10);
    expect(
      sketchFreehandPath([
        { x: 0, y: 0 },
        { x: 10, y: 12 },
        { x: 25, y: 18 },
      ]),
    ).toContain('Q');

    const card = createCardElement({ x: 0, y: 0, title: 'Note' });
    const text = createTextElement({ x: 10, y: 10, text: 'Hello' });
    const snapshot = migrateSceneSnapshot({ elements: [card, text] });
    expect(snapshot.schemaVersion).toBe(SCENE_SCHEMA_VERSION);
  });
});
