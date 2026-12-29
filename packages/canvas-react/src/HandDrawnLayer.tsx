import {
  getStrokeDasharray,
  resolveLinearGeometry,
  resolveThemeStrokeColor,
  sketchArrowheadPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchFreehandPath,
  sketchLinePath,
  sketchRectPath,
  type ArrowElement,
  type Bounds,
  type CanvasElement,
  type CanvasTheme,
  type DrawElement,
  type LineElement,
  type Point,
  type StyledArrowheadPaths,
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
  readonly svgRef?: React.RefObject<SVGSVGElement | null>;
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
  readonly onStartWaypointDrag: (
    e: React.PointerEvent<SVGCircleElement>,
    element: ArrowElement | LineElement,
    pointIndex: number,
    baseWorldPoints: readonly Point[],
  ) => void;
  readonly onStartMidpointDrag: (
    e: React.PointerEvent<SVGCircleElement>,
    element: ArrowElement | LineElement,
    segmentIndex: number,
    baseWorldPoints: readonly Point[],
  ) => void;
  readonly onStartEndpointDrag: (
    e: React.PointerEvent<SVGCircleElement>,
    element: ArrowElement | LineElement,
    endpoint: 'start' | 'end',
    baseWorldPoints: readonly Point[],
  ) => void;
  readonly onRemoveWaypoint: (
    element: ArrowElement | LineElement,
    pointIndex: number,
    baseWorldPoints: readonly Point[],
  ) => void;
}

function renderArrowheadSvg(
  head: StyledArrowheadPaths | null,
  stroke: string,
  strokeWidth: number,
  testId: string,
): React.ReactElement | null {
  if (!head) return null;
  return (
    <g data-testid={testId}>
      {head.fillPath && (
        <path data-head-role="fill" d={head.fillPath} fill={stroke} stroke="none" />
      )}
      <path
        data-head-role="stroke"
        d={head.strokePath}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function HandDrawnLayerInner({
  svgRef,
  elements, visibleElements, selectedIds, readOnly, activeTool = 'select', theme = 'dark',
  draftPreview, lassoBounds = null, eraserTrail = null,
  onSelectArrow, onStartWaypointDrag, onStartMidpointDrag, onStartEndpointDrag, onRemoveWaypoint,
}: HandDrawnLayerProps): React.ReactElement {
  const draws = visibleElements.filter((el): el is DrawElement => el.type === 'draw');
  const linears = visibleElements.filter((el): el is ArrowElement | LineElement => el.type === 'arrow' || el.type === 'line');
  const handleBg = theme === 'dark' ? '#141418' : '#f6f6fa';
  const canHitLinear = activeTool === 'select' || activeTool === 'eraser';

  return (
    <svg
      ref={svgRef}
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
              d={d} fill="none" stroke="transparent" strokeWidth={14}
              style={{ pointerEvents: canHitLinear ? 'stroke' : 'none', cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); onSelectArrow(e, draw); }}
            />
            {isSelected && (
              <path d={d} fill="none" stroke="rgba(16, 185, 129, 0.35)" strokeWidth={draw.style.strokeWidth + 6} strokeLinecap="round" strokeLinejoin="round" />
            )}
            <path
              d={d} fill="none" stroke={stroke} strokeWidth={draw.style.strokeWidth}
              strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={getStrokeDasharray(draw.style.strokeStyle, draw.style.strokeWidth)}
            />
          </g>
        );
      })}

      {linears.map((el) => {
        const geom = resolveLinearGeometry(el, elements);
        if (!geom) return null;
        const isSelected = selectedIds.has(el.id);
        const stroke = resolveThemeStrokeColor(el.style.stroke, theme);
        const dashArray =
          getStrokeDasharray(el.style.strokeStyle, el.style.strokeWidth) ??
          (geom.isStartProxied || geom.isEndProxied ? '7 5' : undefined);
        const handleEvents = isSelected && activeTool === 'select' ? 'all' : 'none';
        const startPt = geom.worldPoints[0]!;
        const endPt = geom.worldPoints[geom.worldPoints.length - 1]!;
        const isArrow = el.type === 'arrow';
        const prefix = isArrow ? 'arrow' : 'line';

        return (
          <g key={el.id} {...(isArrow ? { 'data-arrow-id': el.id } : { 'data-line-id': el.id })} data-routing={geom.routing}>
            <path
              data-arrow-role="hit"
              d={geom.hitPath} fill="none" stroke="transparent" strokeWidth={18}
              style={{ pointerEvents: canHitLinear ? 'stroke' : 'none', cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); onSelectArrow(e, el); }}
            />
            {isSelected && (
              <path data-arrow-role="selection" d={geom.strokePath} fill="none" stroke="rgba(16, 185, 129, 0.32)" strokeWidth={el.style.strokeWidth + 6} strokeLinecap="round" strokeLinejoin="round" />
            )}
            <path
              data-arrow-role="stroke"
              d={geom.strokePath} fill="none" stroke={stroke} strokeWidth={el.style.strokeWidth}
              strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashArray}
            />
            {renderArrowheadSvg(geom.startArrowhead, stroke, el.style.strokeWidth, `${prefix}-start-arrowhead-${el.id}`)}
            {renderArrowheadSvg(geom.endArrowhead, stroke, el.style.strokeWidth, `${prefix}-end-arrowhead-${el.id}`)}

            {!readOnly && (
              <>
                <circle
                  cx={startPt.x} cy={startPt.y} r={isSelected ? 7.5 : 5.5}
                  data-testid={`${prefix}-start-handle-${el.id}`}
                  fill={isArrow && el.startBinding ? '#10b981' : handleBg}
                  stroke={stroke} strokeWidth={2}
                  style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, el, 'start', geom.worldPoints)}
                >
                  <title>Drag start point to move or connect</title>
                </circle>

                {geom.segmentMidpoints.map((mid) => (
                  <circle
                    key={`mid-${mid.segmentIndex}`}
                    cx={mid.point.x} cy={mid.point.y} r={isSelected ? 5.5 : 4}
                    data-testid={`${prefix}-midpoint-handle-${el.id}-${mid.segmentIndex}`}
                    fill={handleBg} stroke={stroke} strokeWidth={1.75} strokeDasharray="2 2"
                    style={{ pointerEvents: handleEvents, cursor: 'grab', opacity: isSelected ? 0.9 : 0 }}
                    onPointerDown={(e) => onStartMidpointDrag(e, el, mid.segmentIndex, geom.worldPoints)}
                  >
                    <title>Drag segment midpoint to add a bend point</title>
                  </circle>
                ))}

                {geom.waypointHandles.map((wp) => (
                  <circle
                    key={`wp-${wp.pointIndex}`}
                    cx={wp.point.x} cy={wp.point.y} r={isSelected ? 7 : 5}
                    data-testid={`${prefix}-waypoint-handle-${el.id}-${wp.pointIndex}`}
                    fill={stroke} stroke={handleBg} strokeWidth={2}
                    style={{ pointerEvents: handleEvents, cursor: 'grab', opacity: isSelected ? 1 : 0 }}
                    onPointerDown={(e) => onStartWaypointDrag(e, el, wp.pointIndex, geom.worldPoints)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onRemoveWaypoint(el, wp.pointIndex, geom.worldPoints);
                    }}
                  >
                    <title>Drag to reshape bend point (double-click to remove)</title>
                  </circle>
                ))}

                <circle
                  cx={endPt.x} cy={endPt.y} r={isSelected ? 7.5 : 5.5}
                  data-testid={`${prefix}-end-handle-${el.id}`}
                  fill={isArrow && el.endBinding ? '#10b981' : handleBg}
                  stroke={stroke} strokeWidth={2}
                  style={{ pointerEvents: handleEvents, cursor: 'crosshair', opacity: isSelected ? 1 : 0 }}
                  onPointerDown={(e) => onStartEndpointDrag(e, el, 'end', geom.worldPoints)}
                >
                  <title>Drag end point to move or connect</title>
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

export const HandDrawnLayer = React.memo(HandDrawnLayerInner);

function renderDraftPreview(draft: DraftCreationPreview, theme: CanvasTheme): React.ReactElement | null {
  const { tool, startWorld, currentWorld, freehandPoints } = draft;
  const stroke = theme === 'dark' ? '#f8fafc' : '#1e293b';
  if (tool === 'draw') {
    return <path d={sketchFreehandPath(freehandPoints)} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" />;
  }
  if (tool === 'arrow' || tool === 'line') {
    const lineD = sketchLinePath(startWorld, currentWorld, 99, 1.2);
    const headD = tool === 'arrow' ? sketchArrowheadPath(currentWorld, startWorld, 99, 1.2) : '';
    return <path d={`${lineD} ${headD}`} fill="none" stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />;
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
