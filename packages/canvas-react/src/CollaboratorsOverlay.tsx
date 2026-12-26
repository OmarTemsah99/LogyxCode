import {
  HAND_DRAWN_FONT_FAMILY,
  type CanvasElement,
  type CollaboratorPresence,
} from '@logyx/canvas-core';
import React from 'react';

export interface CollaboratorsOverlayProps {
  readonly collaborators?: readonly CollaboratorPresence[];
  readonly elements: ReadonlyMap<string, CanvasElement>;
}

export function CollaboratorsOverlay({
  collaborators = [],
  elements,
}: CollaboratorsOverlayProps): React.ReactElement | null {
  if (collaborators.length === 0) return null;

  return (
    <div
      data-testid="collaborators-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 60,
      }}
    >
      {collaborators.map((collab) => (
        <React.Fragment key={collab.userId}>
          {collab.selectedIds.map((elId) => {
            const el = elements.get(elId);
            if (!el || el.isDeleted || el.type === 'arrow' || el.type === 'line') {
              return null;
            }
            return (
              <div
                key={`sel-${collab.userId}-${elId}`}
                data-testid={`collaborator-selection-${collab.userId}-${elId}`}
                style={{
                  position: 'absolute',
                  left: el.x - 4,
                  top: el.y - 4,
                  width: el.width + 8,
                  height: el.height + 8,
                  border: `2px dashed ${collab.color}`,
                  borderRadius: 8,
                  boxSizing: 'border-box',
                  pointerEvents: 'none',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: -20,
                    right: 0,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontSize: 10,
                    fontWeight: 700,
                    fontFamily: 'system-ui, sans-serif',
                    padding: '1px 6px',
                    borderRadius: 4,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 6px rgba(14,14,20,0.28)',
                  }}
                >
                  {collab.name}
                </span>
              </div>
            );
          })}

          {collab.cursor && (
            <div
              data-testid={`collaborator-cursor-${collab.userId}`}
              style={{
                position: 'absolute',
                left: collab.cursor.x,
                top: collab.cursor.y,
                transform: 'translate(-2px, -2px)',
                pointerEvents: 'none',
                transition: 'left 60ms linear, top 60ms linear',
              }}
            >
              <svg
                width="18"
                height="22"
                viewBox="0 0 18 22"
                 fill="none"
                style={{ filter: 'drop-shadow(0 2px 4px rgba(14,14,20,0.38))' }}
              >
                <path
                  d="M2 2L15.5 11.2L9.2 12.6L6.4 18.8L2 2Z"
                  fill={collab.color}
                  stroke="#f6f6fa"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              {collab.chatMessage && collab.chatMessage.trim().length > 0 ? (
                <div
                  data-testid={`collaborator-chat-${collab.userId}`}
                  style={{
                    marginLeft: 12,
                    marginTop: -4,
                    maxWidth: 240,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontFamily: 'system-ui, -apple-system, sans-serif',
                    padding: '6px 11px',
                    borderRadius: '4px 16px 16px 16px',
                    boxShadow: '0 6px 20px rgba(14,14,20,0.34)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      opacity: 0.85,
                      marginBottom: 1,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {collab.name}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      lineHeight: 1.35,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {collab.chatMessage}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    marginLeft: 12,
                    marginTop: -4,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontFamily: HAND_DRAWN_FONT_FAMILY,
                    fontSize: 13,
                    fontWeight: 700,
                    padding: '1px 8px',
                    borderRadius: 999,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 8px rgba(14,14,20,0.3)',
                  }}
                >
                  {collab.name}
                </div>
              )}
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}
