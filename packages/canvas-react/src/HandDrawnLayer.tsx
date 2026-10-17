import {
  getStrokeDasharray,
  resolveArrowEndpoints,
  resolveThemeStrokeColor,
  sketchArrowheadPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchFreehandPath,
  sketchLinePath,
  sketchQuadraticCurvePath,
  sketchRectPath,
  type ArrowElement,
  type Bounds,
  type CanvasElement,
  type CanvasTheme,
  type DrawElement,
  type LineElement,
  type Point,
  type ToolType,
} from '@logyx/canvas-core';
import React from 'react';

export interface DraftCreationPreview {
  readonly tool: ToolType;
  readonly startWorld: Point;
  readonly currentWorld: Point;
  readonly freehandPoints: readonly Point[];
}

export interface HandDrawnLayerProps {
  readonly elements: ReadonlyMap<string, CanvasElement>;
  readonly visibleElements: readonly CanvasElement[];
  readonly selectedIds: ReadonlySet<string>;
  readonly readOnly: boolean;
  readonly activeTool?: ToolType;
  readonly theme?: CanvasTheme;
  readonly draftPreview: DraftCreationPreview | null;
  readonly lassoBounds?: Bounds | null;
  readonly eraserTrail?: readonly Point[] | null;
  readonly onSelectArrow: (e: React.PointerEvent<SVGElement>, element: CanvasElement) => void;
  readonly onStartCurveDrag: (e: React.PointerEvent<SVGCircleElement>, arrow: ArrowElement, chordMidpoint: Point) => void;
  readonly onStartEndpointDrag: (e: React.PointerEvent<SVGCircleElement>, element: ArrowElement | LineElement, endpoint: 'start' | 'end', fixedOppositePoint: Point) => void;
  readonly onResetArrowCurve: (arrow: ArrowElement) => void;
}

export function HandDrawnLayer({
  elements, visibleElements, selectedIds, readOnly, activeTool = 'select', theme = 'dark',
  draftPreview, lassoBounds = null, eraserTrail = null,
  onSelectArrow, onStartCurveDrag, onStartEndpointDrag, onResetArrowCurve,
}: HandDrawnLayerProps): React.ReactElement {
  const arrows = visibleElements.filter((el): el is ArrowElement => el.type === 'arrow');
  const lines = visibleElements.filter((el): el is LineElement => el.type === 'line');
  const draws = visibleElements.filter((el): el is DrawElement => el.type === 'draw');
  const handleBg = theme === 'dark' ? '#0f172a' : '#ffffff';
  const canHitLinear = activeTool === 'select' || activeTool === 'eraser';

  return (
    <svg
      width="8000"
      height="8000"
      style={{ position: 'absolute', left: 0, top: 0, zIndex: 30, overflow: 'visible', pointerEvents: 'none' }}
    >
      {draws.map((draw) => {
        const worldPoints = draw.points.map((pt) => ({ x: draw.x + pt.x, y: draw.y + pt.y }));
        const d = sketchFreehandPath(worldPoints);
        const isSelected = selectedIds.has(draw.id);
        const stroke = resolveThemeStrokeColor(draw.style.stroke, theme);
        return (
          <g key={draw.id} data-draw-id={draw.id}>
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              style={{ pointerEvents: canHitLinear ? 'stroke' : 'none', cursor: 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectArrow(e, draw);
              }}
            />
            {isSelected && (
              <path d={d} fill="none" stroke="rgba(16, 185, 129, 0.35)" strokeWidth={draw.style.strokeWidth + 6} strokeLinecap="round" strokeLinejoin="round" />
            )}
            <path
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={draw.style.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={getStrokeDasharray(draw.style.strokeStyle, draw.style.strokeWidth)}
            />
          </g>
        );
      })}

      {lines.map((line) => {
        const first = line.points[0] ?? { x: 0, y: 0 };
        const last = line.points[line.points.length - 1] ?? { x: line.width, y: line.height };
        const p0 = { x: line.x + first.x, y: line.y + first.y };
        const p1 = { x: line.x + last.x, y: line.y + last.y };
        const d = sketchLinePath(p0, p1, line.seed, line.style.roughness);
        const isSelected = selectedIds.has(line.id);
        const stroke = resolveThemeStrokeColor(line.style.stroke, theme);
        const handleEvents = isSelected && activeTool === 'select' ? 'all' : 'none';
        return (
          <g key={line.id} data-line-id={line.id}>
            <path d={d} fill="none" stroke="transparent" strokeWidth={16} style={{ pointerEvents: canHitLinear ? 'stroke' : 'none', cursor: 'grab' }} onPointerDown={(e) => { e.stopPropagation(); onSelectArrow(e, line); }} />
            {isSelected && <path d={d} fill="none" stroke="rgba(16, 185, 129, 0.35)" strokeWidth={line.style.strokeWidth + 6} strokeLinecap="round" />}
            <path d={d} fill="none" stroke={stroke} strokeWidth={line.style.strokeWidth} strokeLinecap="round" strokeDasharray={getStrokeDasharray(line.style.strokeStyle, line.style.strokeWidth)} />
            {!readOnly && (
              <>
                <circle cx={p0.x} cy={p0.y} r={isSelected ? 7.5 : 5.5} data-testid={`line-start-handle-${line.id}`} fill={handleBg} stroke={stroke} strokeWidth={2} style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }} onPointerDown={(e) => onStartEndpointDrag(e, line, 'start', p1)}><title>Drag start point to rotate or resize line</title></circle>
                <circle cx={p1.x} cy={p1.y} r={isSelected ? 7.5 : 5.5} data-testid={`line-end-handle-${line.id}`} fill={handleBg} stroke={stroke} strokeWidth={2} style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }} onPointerDown={(e) => onStartEndpointDrag(e, line, 'end', p0)}><title>Drag end point to rotate or resize line</title></circle>
              </>
            )}
          </g>
        );
      })}

      {arrows.map((arrow) => {
        const resolved = resolveArrowEndpoints(arrow, elements);
        if (!resolved) return null;
        const isSelected = selectedIds.has(arrow.id);
        const stroke = resolveThemeStrokeColor(arrow.style.stroke, theme);
        const curvePath = sketchQuadraticCurvePath(
          resolved.startPoint,
          resolved.bezierControlPoint,
          resolved.endPoint,
          arrow.seed,
          arrow.style.roughness,
        );
        const headPath = sketchArrowheadPath(
          resolved.endPoint,
          resolved.bezierControlPoint,
          arrow.seed,
          arrow.style.roughness,
        );
        const chordMid: Point = {
          x: (resolved.startPoint.x + resolved.endPoint.x) / 2,
          y: (resolved.startPoint.y + resolved.endPoint.y) / 2,
        };
        const dashArray =
          getStrokeDasharray(arrow.style.strokeStyle, arrow.style.strokeWidth) ??
          (resolved.isStartProxied || resolved.isEndProxied ? '7 5' : undefined);
        const handleEvents = isSelected && activeTool === 'select' ? 'all' : 'none';

        return (
          <g key={arrow.id} data-arrow-id={arrow.id}>
            <path
              d={`M ${resolved.startPoint.x} ${resolved.startPoint.y} Q ${resolved.bezierControlPoint.x} ${resolved.bezierControlPoint.y} ${resolved.endPoint.x} ${resolved.endPoint.y}`}
              fill="none"
              stroke="transparent"
              strokeWidth={20}
              style={{ pointerEvents: canHitLinear ? 'stroke' : 'none', cursor: 'grab' }}
              onPointerDown={(e) => onSelectArrow(e, arrow)}
            />
            {isSelected && (
              <path d={curvePath} fill="none" stroke="rgba(16, 185, 129, 0.32)" strokeWidth={arrow.style.strokeWidth + 6} strokeLinecap="round" />
            )}
            <path
              d={curvePath}
              fill="none"
              stroke={stroke}
              strokeWidth={arrow.style.strokeWidth}
              strokeLinecap="round"
              strokeDasharray={dashArray}
            />
            <path d={headPath} fill="none" stroke={stroke} strokeWidth={arrow.style.strokeWidth} strokeLinecap="round" />

            {!readOnly && (
              <>
                <circle
                  cx={resolved.startPoint.x}
                  cy={resolved.startPoint.y}
                  r={isSelected ? 7.5 : 5.5}
                  data-testid={`arrow-start-handle-${arrow.id}`}
                  fill={arrow.startBinding ? '#10b981' : handleBg}
                  stroke={stroke}
                  strokeWidth={2}
                  style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, arrow, 'start', resolved.endPoint)}
                >
                  <title>Drag start point to move or connect to any side of a shape</title>
                </circle>

                <circle
                  cx={resolved.curveMidpoint.x}
                  cy={resolved.curveMidpoint.y}
                  r={isSelected ? 7 : 5}
                  data-testid={`arrow-curve-handle-${arrow.id}`}
                  fill={stroke}
                  stroke={handleBg}
                  strokeWidth={2}
                  style={{ pointerEvents: handleEvents, cursor: 'grab', opacity: isSelected ? 1 : 0 }}
                  onPointerDown={(e) => onStartCurveDrag(e, arrow, chordMid)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onResetArrowCurve(arrow);
                  }}
                >
                  <title>Drag middle point to bend curve (double-click to straighten)</title>
                </circle>

                <circle
                  cx={resolved.endPoint.x}
                  cy={resolved.endPoint.y}
                  r={isSelected ? 7.5 : 5.5}
                  data-testid={`arrow-end-handle-${arrow.id}`}
                  fill={arrow.endBinding ? '#10b981' : handleBg}
                  stroke={stroke}
                  strokeWidth={2}
                  style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, arrow, 'end', resolved.startPoint)}
                >
                  <title>Drag end point to move or connect to any side of a shape</title>
                </circle>
              </>
            )}
          </g>
        );
      })}

      {draftPreview && renderDraftPreview(draftPreview, theme)}
      {lassoBounds && lassoBounds.width > 1 && lassoBounds.height > 1 && (
        <rect data-testid="selection-lasso" x={lassoBounds.x} y={lassoBounds.y} width={lassoBounds.width} height={lassoBounds.height} fill="rgba(16, 185, 129, 0.12)" stroke="#10b981" strokeWidth={1.5} strokeDasharray="5 4" />
      )}
      {eraserTrail && eraserTrail.length > 0 && (
        <path data-testid="eraser-trail" d={sketchFreehandPath(eraserTrail)} fill="none" stroke="#ef4444" strokeWidth={8} strokeLinecap="round" strokeOpacity={0.38} />
      )}
    </svg>
  );
}

function renderDraftPreview(draft: DraftCreationPreview, theme: CanvasTheme): React.ReactElement | null {
  const { tool, startWorld, currentWorld, freehandPoints } = draft;
  const stroke = theme === 'dark' ? '#f8fafc' : '#1e293b';
  if (tool === 'draw') {
    return (
      <path d={sketchFreehandPath(freehandPoints)} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" />
    );
  }
  if (tool === 'arrow' || tool === 'line') {
    const lineD = sketchLinePath(startWorld, currentWorld, 99, 1.2);
    const headD = tool === 'arrow' ? sketchArrowheadPath(currentWorld, startWorld, 99, 1.2) : '';
    return (
      <path d={`${lineD} ${headD}`} fill="none" stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
    );
  }
  const x = Math.min(startWorld.x, currentWorld.x);
  const y = Math.min(startWorld.y, currentWorld.y);
  const w = Math.max(8, Math.abs(currentWorld.x - startWorld.x));
  const h = Math.max(8, Math.abs(currentWorld.y - startWorld.y));
  const sketch =
    tool === 'diamond'
      ? sketchDiamondPath(w, h, 77, 1.3)
      : tool === 'ellipse'
        ? sketchEllipsePath(w, h, 77, 1.3)
        : sketchRectPath(w, h, 77, 1.3, tool === 'rect' ? 18 : 0);
  const previewStroke = tool === 'container' ? '#10b981' : stroke;

  return (
    <g transform={`translate(${x}, ${y})`}>
      <path d={sketch.fillPath} fill={tool === 'container' ? 'rgba(16, 185, 129, 0.08)' : 'transparent'} />
      <path d={sketch.strokePath} fill="none" stroke={previewStroke} strokeWidth={2} strokeDasharray={tool === 'container' ? '8 5' : undefined} />
    </g>
  );
}

