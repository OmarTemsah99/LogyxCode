import { describe, expect, it } from '@jest/globals';
import {
  copyScenePngToClipboard,
  expandAllContainersForExport,
  exportSceneToJson,
  exportSceneToPng,
  exportSceneToSvg,
  getSceneExportDimensions,
  parseSceneFromJson,
} from '../export/sceneExport.js';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  createDrawElement,
  createShapeElement,
  createTextElement,
} from '../model/factories.js';
import { COMPACT_CONTAINER_SIZE, type CanvasElement } from '../model/types.js';
import { cullElementsToViewport } from '../spatial/viewportCulling.js';

describe('sceneExport (D6 expanded container export & JSON/SVG serialization)', () => {
  it('should expand collapsed containers to their expandedSize and include all nested children (Decision D6)', () => {
    const collapsedBubble = createContainerElement({
      id: 'bub-parent',
      x: 50,
      y: 50,
      width: COMPACT_CONTAINER_SIZE.width,
      height: COMPACT_CONTAINER_SIZE.height,
      label: 'System Design',
      collapsed: true,
      expandedSize: { width: 700, height: 500 },
      index: 'a0',
    });
    const innerCard = createCardElement({
      id: 'card-child',
      x: 100,
      y: 120,
      width: 260,
      height: 160,
      parentId: 'bub-parent',
      title: 'Auth Flow',
      text: 'Better Auth session',
      index: 'a1',
    });

    const expanded = expandAllContainersForExport([collapsedBubble, innerCard]);
    expect(expanded).toHaveLength(2);
    const exportedBubble = expanded.find((e) => e.id === 'bub-parent');
    expect(exportedBubble?.type).toBe('container');
    if (exportedBubble?.type === 'container') {
      expect(exportedBubble.collapsed).toBe(false);
      expect(exportedBubble.width).toBe(700);
      expect(exportedBubble.height).toBe(500);
    }
    expect(expanded.find((e) => e.id === 'card-child')).toBeDefined();
  });

  it('should round-trip exportSceneToJson and parseSceneFromJson and filter by selectedIds', () => {
    const bubble = createContainerElement({
      id: 'bub-1',
      x: 20,
      y: 20,
      width: 360,
      height: 116,
      collapsed: true,
      expandedSize: { width: 600, height: 420 },
      label: 'Cluster A',
      index: 'a0',
    });
    const cardInside = createCardElement({
      id: 'card-in',
      x: 60,
      y: 80,
      parentId: 'bub-1',
      title: 'Inside Card',
      text: 'Included when parent selected',
      index: 'a1',
    });
    const cardOutside = createCardElement({
      id: 'card-out',
      x: 900,
      y: 100,
      title: 'Outside Card',
      text: 'Excluded when only bub-1 selected',
      index: 'a2',
    });

    const json = exportSceneToJson([bubble, cardInside, cardOutside], {
      camera: { scrollX: 15, scrollY: -25, zoom: 1.25 },
      selectedIds: new Set(['bub-1']),
    });
    const snapshot = parseSceneFromJson(json);

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.camera).toEqual({ scrollX: 15, scrollY: -25, zoom: 1.25 });
    expect(snapshot.elements.map((e) => e.id)).toEqual(['bub-1', 'card-in']);

    expect(() => parseSceneFromJson('{bad json')).toThrow('Invalid JSON format');
    expect(() => parseSceneFromJson('{"foo":1}')).toThrow('missing an "elements" array');
  });

  it('should render a valid standalone SVG with expanded bubbles, shapes, cards, freehand, text, and arrows', () => {
    const bubble = createContainerElement({
      id: 'bub-svg',
      x: 0,
      y: 0,
      width: 360,
      height: 116,
      collapsed: true,
      expandedSize: { width: 640, height: 480 },
      label: 'Expanded In SVG',
      index: 'a0',
    });
    const card = createCardElement({
      id: 'card-svg',
      x: 40,
      y: 60,
      parentId: 'bub-svg',
      title: 'Card <Title> & "Quotes"',
      text: 'Body',
      index: 'a1',
    });
    const diamond = createShapeElement('diamond', {
      id: 'dia-svg',
      x: 360,
      y: 60,
      width: 140,
      height: 100,
      label: 'Decision?',
      index: 'a2',
    });
    const arrow = createArrowElement({
      id: 'arr-svg',
      x: 320,
      y: 110,
      points: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
      ],
      startBinding: { elementId: 'card-svg', focus: 0, gap: 6, side: 'right' },
      endBinding: { elementId: 'dia-svg', focus: 0, gap: 6, side: 'left' },
      index: 'a3',
    });
    const draw = createDrawElement({
      id: 'draw-svg',
      x: 80,
      y: 260,
      points: [
        { x: 0, y: 0 },
        { x: 30, y: 15 },
        { x: 60, y: 5 },
      ],
      index: 'a4',
    });
    const text = createTextElement({
      id: 'txt-svg',
      x: 80,
      y: 320,
      text: 'Annotation note',
      index: 'a5',
    });

    const svg = exportSceneToSvg([bubble, card, diamond, arrow, draw, text], {
      theme: 'dark',
      padding: 24,
    });

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('Expanded In SVG');
    expect(svg).toContain('Card &lt;Title&gt; &amp; &quot;Quotes&quot;');
    expect(svg).toContain('Decision?');
    expect(svg).toContain('Annotation note');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('should compute accurate export dimensions for expanded containers and guard exportSceneToPng in non-DOM envs', async () => {
    const bubble = createContainerElement({
      id: 'bub-dim',
      x: 10,
      y: 10,
      width: COMPACT_CONTAINER_SIZE.width,
      height: COMPACT_CONTAINER_SIZE.height,
      collapsed: true,
      expandedSize: { width: 500, height: 300 },
      label: 'PNG Container',
      index: 'a0',
    });

    const dims = getSceneExportDimensions([bubble], { padding: 20 });
    expect(dims).toEqual({ width: 540, height: 340 });

    await expect(exportSceneToPng([bubble])).rejects.toThrow(
      'exportSceneToPng requires a browser DOM environment',
    );
    await expect(copyScenePngToClipboard([bubble])).resolves.toBe(false);
  });
});

describe('viewportCulling', () => {
  it('should cull off-screen elements on boards with >60 elements while keeping visible and selected items', () => {
    const elements: CanvasElement[] = [];
    for (let i = 0; i < 75; i += 1) {
      elements.push(
        createShapeElement('rect', {
          id: `rect-${i}`,
          x: i < 10 ? i * 50 : 20_000 + i * 200,
          y: i < 10 ? 100 : 20_000,
          width: 80,
          height: 60,
          index: `a${String(i).padStart(4, '0')}`,
        }),
      );
    }
    const byId = new Map(elements.map((el) => [el.id, el]));
    const culled = cullElementsToViewport(
      elements,
      byId,
      { scrollX: 0, scrollY: 0, zoom: 1 },
      { width: 1280, height: 800 },
      new Set(['rect-70']),
      100,
    );

    expect(culled.length).toBe(11);
    expect(culled.some((el) => el.id === 'rect-0')).toBe(true);
    expect(culled.some((el) => el.id === 'rect-70')).toBe(true);
    expect(culled.some((el) => el.id === 'rect-74')).toBe(false);
  });
});
