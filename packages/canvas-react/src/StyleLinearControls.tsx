import type {
  ArrowElement,
  ArrowheadStyle,
  ArrowRouting,
  CanvasElement,
  ElementStyle,
  LineElement,
} from '@logyx/canvas-core';
import React from 'react';
import { TooltipIconButton } from './StyleTypographyAndLayout.js';

const ROUTING_OPTIONS: readonly {
  readonly value: ArrowRouting;
  readonly label: string;
  readonly tip: string;
}[] = [
  { value: 'straight', label: 'Straight', tip: 'Straight' },
  { value: 'curved', label: 'Curved', tip: 'Curved' },
  { value: 'elbow', label: 'Elbow', tip: 'Elbow (Orthogonal)' },
];

const ARROWHEAD_OPTIONS: readonly {
  readonly value: ArrowheadStyle;
  readonly label: string;
}[] = [
  { value: 'none', label: 'None' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'dot', label: 'Dot' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'bar', label: 'Bar' },
];

function renderRoutingIcon(routing: ArrowRouting): React.ReactElement {
  return (
    <svg width={18} height={14} viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {routing === 'straight' && <path d="M3 15 L21 3" />}
      {routing === 'curved' && <path d="M3 15 Q 11 1 21 5" />}
      {routing === 'elbow' && <path d="M3 15 H 12 V 4 H 21" />}
    </svg>
  );
}

function renderArrowheadIcon(style: ArrowheadStyle, side: 'start' | 'end'): React.ReactElement {
  const transform = side === 'start' ? 'scale(-1, 1) translate(-24, 0)' : undefined;
  return (
    <svg width={18} height={14} viewBox="0 0 24 16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform={transform}>
        <line x1="3" y1="8" x2="17" y2="8" />
        {style === 'arrow' && <path d="M13 3.5 L19 8 L13 12.5" />}
        {style === 'triangle' && <path d="M12.5 3.5 L19.5 8 L12.5 12.5 Z" fill="currentColor" />}
        {style === 'dot' && <circle cx="16.5" cy="8" r="3.2" fill="currentColor" />}
        {style === 'diamond' && <path d="M11.5 8 L15.5 4.2 L19.5 8 L15.5 11.8 Z" fill="currentColor" />}
        {style === 'bar' && <line x1="18" y1="3.5" x2="18" y2="12.5" />}
      </g>
    </svg>
  );
}

export interface StyleLinearControlsProps {
  readonly selectedElements: readonly CanvasElement[];
  readonly activeStyle: Partial<ElementStyle>;
  readonly isDark: boolean;
  readonly borderColor: string;
  readonly onApplyPatch: (patch: Partial<ElementStyle>, label: string) => void;
}

export function StyleLinearControls({
  selectedElements,
  activeStyle,
  isDark,
  borderColor,
  onApplyPatch,
}: StyleLinearControlsProps): React.ReactElement | null {
  const linearSelected = selectedElements.filter(
    (el): el is ArrowElement | LineElement => el.type === 'arrow' || el.type === 'line',
  );
  const firstLinear = linearSelected[0];

  const currentRouting: ArrowRouting =
    firstLinear?.routing ??
    firstLinear?.style.routing ??
    activeStyle.routing ??
    (firstLinear?.type === 'line' ? 'straight' : 'curved');

  const currentStartHead: ArrowheadStyle =
    firstLinear?.startArrowhead ??
    firstLinear?.style.startArrowhead ??
    activeStyle.startArrowhead ??
    'none';

  const currentEndHead: ArrowheadStyle =
    firstLinear?.endArrowhead ??
    firstLinear?.style.endArrowhead ??
    activeStyle.endArrowhead ??
    (firstLinear?.type === 'line' ? 'none' : 'arrow');

  return (
    <>
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Arrow type</div>
        <div style={{ display: 'flex', gap: 5 }}>
          {ROUTING_OPTIONS.map((opt) => (
            <TooltipIconButton
              key={opt.value}
              label={`Arrow type ${opt.label}`}
              tooltip={opt.tip}
              active={currentRouting === opt.value}
              isDark={isDark}
              borderColor={borderColor}
              onClick={() => onApplyPatch({ routing: opt.value }, `Set arrow type ${opt.label}`)}
            >
              {renderRoutingIcon(opt.value)}
            </TooltipIconButton>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Start arrowhead</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
          {ARROWHEAD_OPTIONS.map((opt) => (
            <TooltipIconButton
              key={`start-${opt.value}`}
              label={`Start arrowhead ${opt.label}`}
              tooltip={`Start: ${opt.label}`}
              active={currentStartHead === opt.value}
              isDark={isDark}
              borderColor={borderColor}
              onClick={() => onApplyPatch({ startArrowhead: opt.value }, `Set start arrowhead ${opt.label}`)}
            >
              {renderArrowheadIcon(opt.value, 'start')}
            </TooltipIconButton>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>End arrowhead</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
          {ARROWHEAD_OPTIONS.map((opt) => (
            <TooltipIconButton
              key={`end-${opt.value}`}
              label={`End arrowhead ${opt.label}`}
              tooltip={`End: ${opt.label}`}
              active={currentEndHead === opt.value}
              isDark={isDark}
              borderColor={borderColor}
              onClick={() => onApplyPatch({ endArrowhead: opt.value }, `Set end arrowhead ${opt.label}`)}
            >
              {renderArrowheadIcon(opt.value, 'end')}
            </TooltipIconButton>
          ))}
        </div>
      </div>
    </>
  );
}
