'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  type PartialBlock,
} from '@blocknote/core';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import '@blocknote/shadcn/style.css';
import { Check, Database, Network, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { DocumentMention } from '@/lib/document-mention';
import { InfoBlock } from '@/components/mdEditor/customBlocks/InfoBlock';
import {
  B,
  clamp,
  ease,
  easeInOutQuart,
  humanTypedText,
  kf,
  lerp,
  seg,
  spring,
} from './timeline';

export interface RealEditorSceneProps {
  readonly t: number;
  readonly opacity: number;
}

const TYPED_PREFIX = 'Rate limiting enforced via [[Edge';

const MENTION_ITEMS = [
  'Edge Gateway',
  'API Gateway Spec',
  'Local-First Desktop & Sync Engine',
  'Zero-Downtime Migration Runbook',
  'Hexagonal Kernel & 4-DB Adapters',
  'Release Roadmap',
] as const;

const POLICY_SNIPPET = `{
  "id": "policy.edge-sliding-window",
  "limit": 1200,
  "window": "60s",
  "router": "edge-gateway"
}`;

export function RealEditorScene({
  t,
  opacity,
}: RealEditorSceneProps): React.ReactElement {
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number }>({
    top: 312,
    left: 296,
  });

  const schema = useMemo(
    () =>
      BlockNoteSchema.create({
        blockSpecs: {
          ...defaultBlockSpecs,
          info: InfoBlock(),
        },
        inlineContentSpecs: {
          ...defaultInlineContentSpecs,
          documentMention: DocumentMention,
        },
      }),
    [],
  );

  const editor = useCreateBlockNote({
    schema,
    initialContent: [
      {
        type: 'heading',
        props: { level: 1 },
        content: 'System Architecture RFC',
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Active control plane connecting ', styles: {} },
          {
            type: 'documentMention',
            props: {
              documentId: 'doc-api-gateway',
              documentName: 'API Gateway Spec',
            },
          },
          { type: 'text', text: ' and ', styles: {} },
          {
            type: 'documentMention',
            props: {
              documentId: 'doc-local-sync',
              documentName: 'Local-First Desktop & Sync Engine',
            },
          },
          { type: 'text', text: '.', styles: {} },
        ],
      },
      {
        type: 'heading',
        props: { level: 2 },
        content: 'Goals',
      },
      {
        type: 'bulletListItem',
        content:
          'Zero-downtime multi-region GraphQL federation across us-east-1 and eu-central-1.',
      },
      {
        type: 'bulletListItem',
        content:
          'Sub-15ms p99 request gating with deterministic local-first SQLite sync.',
      },
      {
        id: 'active-mention-block',
        type: 'bulletListItem',
        content: '',
      },
      {
        type: 'heading',
        props: { level: 2 },
        content: 'Rate Limit Policy',
      },
      {
        type: 'codeBlock',
        props: { language: 'json' },
        content: POLICY_SNIPPET,
      },
    ],
  });

  const typed = humanTypedText(TYPED_PREFIX, t, B(16.6), B(20.1), 4099);
  const chipLocked = t >= B(21.75);
  const isSavedState = t >= B(22.15);
  const lastStateRef = useRef<string>('');

  useEffect(() => {
    editor.isEditable = false;
  }, [editor]);

  useEffect(() => {
    const caretChar =
      !chipLocked && typed.length > 0
        ? t < B(20.15)
          ? Math.floor(t * 3.5) % 2 === 0
            ? '▎'
            : ''
          : '|'
        : '';
    const key = chipLocked ? 'LOCKED' : `TYPED:${typed}#${caretChar}`;
    if (lastStateRef.current === key) return;
    lastStateRef.current = key;

    const nextBlock: PartialBlock<
      typeof schema.blockSchema,
      typeof schema.inlineContentSchema,
      typeof schema.styleSchema
    > = chipLocked
      ? {
          id: 'active-mention-block',
          type: 'bulletListItem',
          content: [
            { type: 'text', text: 'Rate limiting enforced via ', styles: {} },
            {
              type: 'documentMention',
              props: {
                documentId: 'board-edge-gateway',
                documentName: 'Edge Gateway',
              },
            },
            { type: 'text', text: ' across all edge regions.', styles: {} },
          ],
        }
      : {
          id: 'active-mention-block',
          type: 'bulletListItem',
          content: `${typed}${caretChar}`,
        };

    editor.replaceBlocks(['active-mention-block'], [nextBlock]);
  }, [chipLocked, editor, schema, t, typed]);

  // Measure the real bullet block unscaled to anchor the [[ dropdown cleanly beneath [[Edge
  useLayoutEffect(() => {
    const wrap = editorWrapRef.current;
    if (!wrap) return;
    const blockEl = wrap.querySelector(
      '[data-id="active-mention-block"]',
    ) as HTMLElement | null;
    if (!blockEl) return;

    let top = 0;
    let node: HTMLElement | null = blockEl;
    while (node && node !== wrap) {
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    const nextTop = Math.round(top + blockEl.offsetHeight + 10);
    if (nextTop > 40) {
      setDropdownPos((prev) =>
        prev.top === nextTop ? prev : { top: nextTop, left: 266 },
      );
    }
  }, [typed, chipLocked, opacity]);

  const wordCount = useMemo(() => {
    const activeWords = chipLocked
      ? 'Rate limiting enforced via Edge Gateway across all edge regions.'
      : typed;
    const allText = [
      'System Architecture RFC',
      'Active control plane connecting API Gateway Spec and Local-First Desktop & Sync Engine.',
      'Goals',
      'Zero-downtime multi-region GraphQL federation across us-east-1 and eu-central-1.',
      'Sub-15ms p99 request gating with deterministic local-first SQLite sync.',
      activeWords,
      'Rate Limit Policy',
      POLICY_SNIPPET,
    ]
      .join(' ')
      .trim();
    return allText ? allText.split(/\s+/).length : 0;
  }, [chipLocked, typed]);

  // Camera framing: full real editor edge-to-edge -> push into [[Edge -> pull back -> calm beat morph into Graph Hub
  const edScale = kf([
    [B(16.0), 1.0],
    [B(17.1), 1.0, ease],
    [B(20.2), 1.22, easeInOutQuart],
    [B(22.1), 1.22, ease],
    [B(23.85), 1.02, easeInOutQuart],
    [B(25.25), 1.16, easeInOutQuart],
  ])(t);
  const edTx = kf([
    [B(16.0), 0],
    [B(17.1), 0, ease],
    [B(20.2), 40, easeInOutQuart],
    [B(22.1), 40, ease],
    [B(23.85), 0, easeInOutQuart],
    [B(25.25), 0, easeInOutQuart],
  ])(t);
  const edTy = kf([
    [B(16.0), 0],
    [B(17.1), 0, ease],
    [B(20.2), 26, easeInOutQuart],
    [B(22.1), 26, ease],
    [B(23.85), 0, easeInOutQuart],
    [B(25.25), 28, easeInOutQuart],
  ])(t);

  const savedFlash = isSavedState
    ? Math.sin(seg(t, B(22.15), B(22.95)) * Math.PI)
    : 0;
  const morphP = easeInOutQuart(seg(t, B(23.85), B(24.7)));
  const morphOut = 1 - seg(t, B(24.95), B(25.55));
  const morphOpacity = morphP * morphOut;

  const popIn = spring(t - B(20.2), 20, 0.78);
  const popOut = 1 - seg(t, B(21.6), B(21.82));
  const popOp = t >= B(20.18) ? seg(t, B(20.18), B(20.4)) * popOut : 0;
  const popScale =
    lerp(0.92, 1, clamp(popIn, 0, 1.08)) *
    (t >= B(21.6) ? lerp(0.96, 1, popOut) : 1);
  const ripOp = Math.sin(seg(t, B(21.25), B(21.7)) * Math.PI) * 0.45;

  return (
    <section
      className="dark absolute inset-0 overflow-hidden bg-background text-foreground"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 22,
      }}
    >
      <div
        className="flex h-full w-full flex-col bg-background text-foreground"
        style={{
          transform: `translate(${edTx.toFixed(1)}px, ${edTy.toFixed(1)}px) scale(${edScale.toFixed(4)})`,
          transformOrigin: 'center center',
        }}
      >
        {/* Authentic Top Document Toolbar (matches documentsEditor.tsx) */}
        <div
          role="toolbar"
          aria-label="Document toolbar"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 py-2.5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant={isSavedState ? 'ghost' : 'solid'}
              size="sm"
              disabled={isSavedState}
              className={`h-8 min-w-[124px] shrink-0 justify-center border border-transparent ${
                isSavedState
                  ? 'text-muted-foreground disabled:opacity-100'
                  : ''
              }`}
              style={
                isSavedState && savedFlash > 0.01
                  ? {
                      borderColor: `rgba(16,185,129,${(savedFlash * 0.65).toFixed(3)})`,
                      boxShadow: `0 0 0 2px rgba(16,185,129,${(savedFlash * 0.35).toFixed(3)}), 0 0 20px rgba(16,185,129,${(savedFlash * 0.3).toFixed(3)})`,
                    }
                  : undefined
              }
            >
              {isSavedState ? (
                <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isSavedState ? 'Saved' : 'Save changes'}
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs font-medium"
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>References</span>
              <Badge
                variant="secondary"
                className="h-4 min-w-4 px-1 font-mono text-[10px] leading-none tabular-nums"
              >
                {chipLocked ? 8 : 7}
              </Badge>
            </Button>
          </div>
        </div>

        {/* Main Scroll Body: Outer Title + Inner Rounded #1C1C23 BlockNote Card */}
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <div
            className="mx-auto h-full w-full px-16 pb-16 pt-11"
            style={{ maxWidth: '1450px' }}
          >
            <div className="w-full text-[2.5rem] font-bold leading-tight tracking-tight text-foreground">
              System Architecture RFC
            </div>

            <div
              ref={editorWrapRef}
              className="studio-blocknote-host relative mt-4 w-full min-w-0"
            >
              <BlockNoteView
                editor={editor}
                theme="dark"
                editable={false}
                slashMenu={false}
                sideMenu={false}
                formattingToolbar={false}
              />

              {/* Real BlockNote [[ SuggestionMenuController Style: plain document names only */}
              <div
                className="absolute z-20 w-[370px] rounded-xl border border-border/60 bg-popover p-1.5 text-popover-foreground shadow-[0_18px_42px_-12px_rgba(0,0,0,0.72)]"
                style={{
                  top: `${dropdownPos.top}px`,
                  left: `${dropdownPos.left}px`,
                  opacity: popOp,
                  transformOrigin: 'top left',
                  transform: `translateY(${lerp(8, 0, clamp(popIn, 0, 1)).toFixed(1)}px) scale(${popScale.toFixed(4)})`,
                  pointerEvents: 'none',
                }}
              >
                {MENTION_ITEMS.map((title, idx) => {
                  const isActive = idx === 0;
                  return (
                    <div
                      key={title}
                      className={`relative overflow-hidden rounded-md px-3 py-2 text-[14.5px] leading-snug ${
                        isActive
                          ? 'bg-accent font-medium text-accent-foreground'
                          : 'text-popover-foreground/90'
                      }`}
                    >
                      {isActive && (
                        <div
                          className="pointer-events-none absolute inset-0 bg-[#6155F5]/35"
                          style={{ opacity: ripOp }}
                        />
                      )}
                      <span className="relative z-10">{title}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Authentic Bottom Status Bar (matches documentsEditor.tsx) */}
        <div className="flex shrink-0 items-center justify-between gap-x-6 border-t border-border bg-background px-4 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
              {wordCount} words · 1 min read
            </span>
            <Badge
              variant="outline"
              className="shrink-0 gap-1 px-2 py-0 text-[10px] font-medium text-muted-foreground"
            >
              <Database className="h-3 w-3" aria-hidden="true" />
              <span>Local SQLite</span>
            </Badge>
          </div>
          <div className="flex items-center justify-end gap-x-6">
            <div className="flex w-60 items-center gap-2.5">
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                Width
              </span>
              <Slider
                value={[1450]}
                min={500}
                max={2400}
                step={10}
                aria-label="Editor width"
                className="flex-1"
              />
              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                1450px
              </span>
            </div>
            <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
              Last edited Jan 1, 2027 at 11:59 PM
            </span>
          </div>
        </div>
      </div>

      {/* Object-carried handoff: calm 1.4-beat morph fading cleanly into Knowledge Graph Hub */}
      {morphP > 0.01 && morphOpacity > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          style={{
            backgroundColor: `rgba(12,12,16,${clamp(morphP * 1.1, 0, 1).toFixed(3)})`,
            opacity: morphOut,
          }}
        >
          <div
            className="flex h-[122px] w-[368px] items-center gap-4 rounded-2xl border-2 border-[#8B85F9] bg-[#181824] px-8 shadow-[0_0_0_10px_rgba(97,85,245,0.12),0_28px_64px_-16px_rgba(97,85,245,0.45)]"
            style={{
              opacity: clamp(morphP * 1.35, 0, 1),
              transform: `scale(${lerp(0.62, 1.0, morphP).toFixed(4)})`,
            }}
          >
            <svg width={20} height={20} viewBox="0 0 20 20" className="shrink-0">
              <polygon
                points="10,1.5 17.5,5.7 17.5,14.3 10,18.5 2.5,14.3 2.5,5.7"
                fill="#8B85F9"
              />
            </svg>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] tracking-[0.14em] text-[#9A9AAA]">
                THOUGHTS BOARD · HUB
              </span>
              <span className="whitespace-nowrap font-['Space_Grotesk',sans-serif] text-[30px] font-bold tracking-tight text-[#ECECF2]">
                Edge Gateway
              </span>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .studio-blocknote-host .bn-editor {
          background: var(--card) !important;
          border-radius: 12px !important;
          padding: 36px 54px 48px !important;
          min-height: 760px !important;
          border: 1px solid color-mix(in srgb, var(--border) 40%, transparent);
        }
        .studio-blocknote-host .bn-block-content[data-content-type="heading"] {
          letter-spacing: -0.025em;
        }
        .studio-blocknote-host [data-content-type="codeBlock"] {
          background: #121217 !important;
          border-radius: 8px !important;
          padding: 18px 22px !important;
          margin-top: 8px !important;
        }
        .studio-blocknote-host [data-content-type="codeBlock"] pre {
          margin: 0 !important;
          color: #ececf2 !important;
          font-size: 14px !important;
          line-height: 1.55 !important;
        }
      `}</style>
    </section>
  );
}
