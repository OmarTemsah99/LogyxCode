import {
  resolveArrowEndpoints,
  sketchArrowheadPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchFreehandPath,
  sketchLinePath,
  sketchQuadraticCurvePath,
  sketchRectPath,
  type ArrowElement,
  type CanvasElement,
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
  readonly draftPreview: DraftCreationPreview | null;
  readonly onSelectArrow: (e: React.PointerEvent<SVGElement>, arrow: ArrowElement) => void;
  readonly onStartCurveDrag: (
    e: React.PointerEvent<SVGCircleElement>,
    arrow: ArrowElement,
    chordMidpoint: Point,
  ) => void;
  readonly onStartEndpointDrag: (
    e: React.PointerEvent<SVGCircleElement>,
    arrow: ArrowElement,
    endpoint: 'start' | 'end',
    fixedOppositePoint: Point,
  ) => void;
  readonly onResetArrowCurve: (arrow: ArrowElement) => void;
}

export function HandDrawnLayer({
  elements,
  visibleElements,
  selectedIds,
  readOnly,
  draftPreview,
  onSelectArrow,
  onStartCurveDrag,
  onStartEndpointDrag,
  onResetArrowCurve,
}: HandDrawnLayerProps): React.ReactElement {
  const arrows = visibleElements.filter((el): el is ArrowElement => el.type === 'arrow');
  const lines = visibleElements.filter((el): el is LineElement => el.type === 'line');
  const draws = visibleElements.filter((el): el is DrawElement => el.type === 'draw');

  return (
    <svg
      width="8000"
      height="8000"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      {draws.map((draw) => {
        const worldPoints = draw.points.map((pt) => ({ x: draw.x + pt.x, y: draw.y + pt.y }));
        const d = sketchFreehandPath(worldPoints);
        const isSelected = selectedIds.has(draw.id);
        return (
          <g key={draw.id}>
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectArrow(e, draw as unknown as ArrowElement);
              }}
            />
            <path
              d={d}
              fill="none"
              stroke={isSelected ? '#6155f5' : draw.style.stroke}
              strokeWidth={draw.style.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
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
        return (
          <g key={line.id}>
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectArrow(e, line as unknown as ArrowElement);
              }}
            />
            <path
              d={d}
              fill="none"
              stroke={isSelected ? '#6155f5' : line.style.stroke}
              strokeWidth={line.style.strokeWidth}
              strokeLinecap="round"
            />
          </g>
        );
      })}

      {arrows.map((arrow) => {
        const resolved = resolveArrowEndpoints(arrow, elements);
        if (!resolved) return null;
        const isSelected = selectedIds.has(arrow.id);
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

        return (
          <g key={arrow.id} data-arrow-id={arrow.id}>
            <path
              d={`M ${resolved.startPoint.x} ${resolved.startPoint.y} Q ${resolved.bezierControlPoint.x} ${resolved.bezierControlPoint.y} ${resolved.endPoint.x} ${resolved.endPoint.y}`}
              fill="none"
              stroke="transparent"
              strokeWidth={18}
              style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
              onPointerDown={(e) => onSelectArrow(e, arrow)}
            />
            <path
              d={curvePath}
              fill="none"
              stroke={isSelected ? '#6155f5' : arrow.style.stroke}
              strokeWidth={arrow.style.strokeWidth}
              strokeLinecap="round"
              strokeDasharray={
                resolved.isStartProxied || resolved.isEndProxied ? '7 5' : undefined
              }
            />
            <path
              d={headPath}
              fill="none"
              stroke={isSelected ? '#6155f5' : arrow.style.stroke}
              strokeWidth={arrow.style.strokeWidth}
              strokeLinecap="round"
            />

            {!readOnly && (
              <>
                {/* 1. Start endpoint handle (connect/re-bind start of arrow) */}
                <circle
                  cx={resolved.startPoint.x}
                  cy={resolved.startPoint.y}
                  r={isSelected ? 6.5 : 4.5}
                  data-testid={`arrow-start-handle-${arrow.id}`}
                  fill={arrow.startBinding ? '#22c55e' : '#ffffff'}
                  stroke={isSelected ? '#6155f5' : arrow.style.stroke}
                  strokeWidth={2}
                  style={{ pointerEvents: 'all', cursor: 'crosshair', opacity: isSelected ? 1 : 0.7 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, arrow, 'start', resolved.endPoint)}
                >
                  <title>Drag start point to move or connect to a shape</title>
                </circle>

                {/* 2. Middle curve control handle (bend quadratic curve tail) */}
                <circle
                  cx={resolved.curveMidpoint.x}
                  cy={resolved.curveMidpoint.y}
                  r={isSelected ? 7 : 5}
                  data-testid={`arrow-curve-handle-${arrow.id}`}
                  fill={isSelected ? '#6155f5' : arrow.style.stroke}
                  stroke="#ffffff"
                  strokeWidth={2}
                  style={{ pointerEvents: 'all', cursor: 'grab', opacity: isSelected ? 1 : 0.8 }}
                  onPointerDown={(e) => onStartCurveDrag(e, arrow, chordMid)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onResetArrowCurve(arrow);
                  }}
                >
                  <title>Drag middle point to bend curve (double-click to straighten)</title>
                </circle>

                {/* 3. End endpoint handle (connect/re-bind arrowhead end of arrow) */}
                <circle
                  cx={resolved.endPoint.x}
                  cy={resolved.endPoint.y}
                  r={isSelected ? 6.5 : 4.5}
                  data-testid={`arrow-end-handle-${arrow.id}`}
                  fill={arrow.endBinding ? '#22c55e' : '#ffffff'}
                  stroke={isSelected ? '#6155f5' : arrow.style.stroke}
                  strokeWidth={2}
                  style={{ pointerEvents: 'all', cursor: 'crosshair', opacity: isSelected ? 1 : 0.7 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, arrow, 'end', resolved.startPoint)}
                >
                  <title>Drag end point to move or connect to a shape</title>
                </circle>
              </>
            )}
          </g>
        );
      })}

      {draftPreview && renderDraftPreview(draftPreview)}
    </svg>
  );
}

function renderDraftPreview(draft: DraftCreationPreview): React.ReactElement | null {
  const { tool, startWorld, currentWorld, freehandPoints } = draft;
  if (tool === 'draw') {
    return (
      <path
        d={sketchFreehandPath(freehandPoints)}
        fill="none"
        stroke="#6155f5"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    );
  }
  if (tool === 'arrow' || tool === 'line') {
    const lineD = sketchLinePath(startWorld, currentWorld, 99, 1.2);
    const headD = tool === 'arrow' ? sketchArrowheadPath(currentWorld, startWorld, 99, 1.2) : '';
    return (
      <path
        d={`${lineD} ${headD}`}
        fill="none"
        stroke={tool === 'arrow' ? '#ef4444' : '#6155f5'}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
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
        : sketchRectPath(w, h, 77, 1.3);

  return (
    <g transform={`translate(${x}, ${y})`}>
      <path d={sketch.fillPath} fill="rgba(97, 85, 245, 0.08)" />
      <path
        d={sketch.strokePath}
        fill="none"
        stroke="#6155f5"
        strokeWidth={2}
        strokeDasharray={tool === 'container' ? '8 5' : undefined}
      />
    </g>
  );
}
