'use client';

import React from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Mic,
  Paperclip,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  MB,
  MCP_AGENT_SUMMARY_TEXT,
  SPLIT_PROMPT_TEXT,
} from './mcpTimeline';
import {
  clamp,
  easeInOutQuart,
  easeOutExpo,
  humanTypedText,
  lerp,
  seg,
  spring,
} from './timeline';

export interface McpAgentChatPaneProps {
  readonly t: number;
}

interface AccordionStageSpec {
  readonly id: string;
  readonly toolName: string;
  readonly shortArg: string;
  readonly jsonPayload: string;
  readonly latencyLabel: string;
  readonly resultChip: string;
  readonly accentColor: string;
  readonly reasoningText: string;
  readonly start: number;
  readonly done: number;
  readonly reasoningAt: number;
  readonly collapseAt: number;
}

const STAGE_SPECS: readonly AccordionStageSpec[] = [
  {
    id: 'stage-graph',
    toolName: 'get_document_backlinks',
    shortArg: 'depth: 2',
    jsonPayload: '{\n  "document": "Edge Gateway RFC",\n  "depth": 2\n}',
    latencyLabel: '200 OK · 14ms',
    resultChip: '4 impacted nodes',
    accentColor: '#8B85F9',
    reasoningText:
      'Found 4 downstream dependencies — Checkout shares the Edge Gateway bottleneck.',
    start: MB(11.5),
    done: MB(18.5),
    reasoningAt: MB(19.0),
    collapseAt: MB(22.2),
  },
  {
    id: 'stage-rfc',
    toolName: 'update_document',
    shortArg: 'doc_8f2a',
    jsonPayload:
      '{\n  "docId": "doc_8f2a",\n  "patch": ["InfoCallout", "[[Redis Rate Limiter]]"]\n}',
    latencyLabel: '200 OK · 16ms',
    resultChip: 'Refs 7 → 9',
    accentColor: '#34D399',
    reasoningText:
      'RFC patched with mitigation spec. Wiring Redis + Circuit Breaker on Team Thoughts...',
    start: MB(22.8),
    done: MB(30.8),
    reasoningAt: MB(31.4),
    collapseAt: MB(34.6),
  },
  {
    id: 'stage-board',
    toolName: 'upsert_board_elements',
    shortArg: '+2 nodes',
    jsonPayload:
      '{\n  "board": "Team Thoughts",\n  "add": ["Redis Rate Limiter", "Circuit Breaker"],\n  "connect": "→ GraphQL Router"\n}',
    latencyLabel: '200 OK · 22ms',
    resultChip: '+2 nodes · +3 edges',
    accentColor: '#38BDF8',
    reasoningText:
      'Architecture diagram synced. Moving ENG-142 to In Review with links & comment...',
    start: MB(35.4),
    done: MB(45.5),
    reasoningAt: MB(46.2),
    collapseAt: MB(49.2),
  },
  {
    id: 'stage-kanban',
    toolName: 'move_ticket + add_ticket_comment',
    shortArg: 'ENG-142',
    jsonPayload:
      '{\n  "ticket": "ENG-142",\n  "status": "IN_REVIEW",\n  "comment": "Patched RFC & board (p99 < 15ms)"\n}',
    latencyLabel: '200 OK · 18ms',
    resultChip: 'In Review · Comment posted',
    accentColor: '#C084FC',
    reasoningText: 'All 4 workspace views are now in sync.',
    start: MB(49.8),
    done: MB(58.5),
    reasoningAt: MB(59.0),
    collapseAt: MB(61.8),
  },
];

function StatusGlyph({
  isDone,
  doneP,
  spinDeg,
  accentColor,
}: {
  readonly isDone: boolean;
  readonly doneP: number;
  readonly spinDeg: number;
  readonly accentColor: string;
}): React.ReactElement {
  if (!isDone) {
    return (
      <svg
        width={15}
        height={15}
        viewBox="0 0 16 16"
        style={{ transform: `rotate(${spinDeg.toFixed(1)}deg)` }}
      >
        <circle
          cx={8}
          cy={8}
          r={6}
          fill="none"
          stroke={`${accentColor}38`}
          strokeWidth={2}
        />
        <path
          d="M 8 2 A 6 6 0 0 1 14 8"
          fill="none"
          stroke={accentColor}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <span
      className="flex size-4 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400"
      style={{
        opacity: doneP,
        transform: `scale(${lerp(0.65, 1, doneP).toFixed(3)})`,
      }}
    >
      <Check className="size-2.5" strokeWidth={3} />
    </span>
  );
}

function AccordionToolCard({
  spec,
  t,
}: {
  readonly spec: AccordionStageSpec;
  readonly t: number;
}): React.ReactElement | null {
  const rowOp = easeOutExpo(seg(t, spec.start, spec.start + 0.34));
  if (rowOp <= 0.005) return null;

  const isDone = t >= spec.done;
  const doneP = easeOutExpo(seg(t, spec.done, spec.done + 0.36));
  const openP = easeOutExpo(seg(t, spec.start + 0.12, spec.start + 0.56));
  const closeP = easeInOutQuart(seg(t, spec.collapseAt, spec.collapseAt + 0.42));
  const expandFactor = Math.max(0, openP * (1 - closeP));
  const bodyMaxH = Math.round(expandFactor * 168);

  const reasonOp = easeOutExpo(seg(t, spec.reasoningAt, spec.reasoningAt + 0.36));
  const reasonMaxH = Math.round(Math.max(0, reasonOp * (1 - closeP)) * 46);

  const spinDeg = ((t - spec.start) * 380) % 360;
  const pulseDot = 0.55 + 0.45 * Math.sin((t - spec.start) * 8.5);
  const yShift = lerp(10, 0, rowOp);

  return (
    <div
      className="flex flex-col"
      style={{
        opacity: rowOp,
        transform: `translateY(${yShift.toFixed(1)}px)`,
      }}
    >
      <div
        className="overflow-hidden rounded-xl border px-3 py-2"
        style={{
          backgroundColor: isDone && closeP > 0.5
            ? 'rgba(19, 21, 31, 0.72)'
            : 'rgba(24, 26, 40, 0.92)',
          borderColor:
            !isDone
              ? `${spec.accentColor}${Math.round((0.4 + pulseDot * 0.38) * 255)
                  .toString(16)
                  .padStart(2, '0')}`
              : closeP > 0.5
                ? 'rgba(46, 50, 72, 0.72)'
                : `${spec.accentColor}66`,
        }}
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-4 shrink-0 items-center justify-center">
              <StatusGlyph
                isDone={isDone}
                doneP={doneP}
                spinDeg={spinDeg}
                accentColor={spec.accentColor}
              />
            </span>
            <span className="truncate font-mono text-[11.5px] font-semibold text-[#E8E7FD]">
              <span style={{ color: spec.accentColor }}>MCP · </span>
              {spec.toolName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {closeP > 0.45 && (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium whitespace-nowrap"
                style={{
                  opacity: closeP,
                  color: spec.accentColor,
                  borderColor: `${spec.accentColor}44`,
                  backgroundColor: `${spec.accentColor}14`,
                }}
              >
                {spec.resultChip}
              </span>
            )}
            {expandFactor > 0.45 ? (
              <ChevronDown className="size-3.5 text-[#7E8299]" />
            ) : (
              <ChevronRight className="size-3.5 text-[#5C6076]" />
            )}
          </div>
        </div>

        {/* Expanded JSON Inspector Body */}
        {bodyMaxH > 1 && (
          <div
            className="overflow-hidden"
            style={{
              maxHeight: `${bodyMaxH}px`,
              opacity: expandFactor,
            }}
          >
            <div className="mt-2 rounded-lg border border-[#25283C] bg-[#0B0C12] px-3 py-2 font-mono text-[10.5px] leading-[1.48] text-[#B8BCD4]">
              <pre className="whitespace-pre-wrap">{spec.jsonPayload}</pre>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 pb-0.5">
              <span
                className="inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold"
                style={{
                  color: isDone ? '#34D399' : spec.accentColor,
                  borderColor: isDone
                    ? 'rgba(52,211,153,0.35)'
                    : `${spec.accentColor}44`,
                  backgroundColor: isDone
                    ? 'rgba(16,185,129,0.12)'
                    : `${spec.accentColor}12`,
                }}
              >
                {isDone ? spec.latencyLabel : `Running · ${spec.shortArg}`}
              </span>

              {doneP > 0.05 && (
                <span
                  className="truncate font-mono text-[10px] font-medium"
                  style={{ opacity: doneP, color: spec.accentColor }}
                >
                  {spec.resultChip}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline Agent Reasoning Line under the Active Card */}
      {reasonMaxH > 1 && (
        <div
          className="overflow-hidden px-1.5"
          style={{
            maxHeight: `${reasonMaxH}px`,
            opacity: reasonOp * (1 - closeP),
          }}
        >
          <p className="pt-1.5 text-[11.5px] leading-snug text-[#B9BDD6]">
            {spec.reasoningText}
          </p>
        </div>
      )}
    </div>
  );
}

export function McpAgentChatPane({
  t,
}: McpAgentChatPaneProps): React.ReactElement {
  const isSent = t >= MB(9.6);
  const composerTyped = humanTypedText(
    SPLIT_PROMPT_TEXT,
    t,
    MB(4.4),
    MB(9.2),
    8087,
  );
  const sendPressP = seg(t, MB(9.2), MB(9.6));
  const sendScale =
    sendPressP > 0 && sendPressP < 1
      ? lerp(1, 0.84, Math.sin(sendPressP * Math.PI))
      : 1;

  const bubbleSpring = clamp(spring(t - MB(9.6), 18, 0.82), 0, 1.04);
  const bubbleOp = seg(t, MB(9.6), MB(10.15));
  const thoughtOp = easeOutExpo(seg(t, MB(10.1), MB(10.5)));
  const thoughtDone = t >= MB(11.4);

  const summaryOp = easeOutExpo(seg(t, MB(62.0), MB(62.6)));
  const summaryTyped = humanTypedText(
    MCP_AGENT_SUMMARY_TEXT,
    t,
    MB(62.2),
    MB(66.4),
    3199,
  );
  const footerOp = easeOutExpo(seg(t, MB(66.0), MB(67.2)));

  const caretBlink = Math.floor(t * 3.4) % 2 === 0 ? 1 : 0.2;
  const anyRunning = STAGE_SPECS.some((s) => t >= s.start && t < s.done);
  const showSendActive = !isSent && composerTyped.length > 4;

  return (
    <aside className="relative flex h-full w-[620px] shrink-0 flex-col overflow-hidden bg-[#0E0E14] text-[#ECECF2]">
      {/* Subtle Top Metadata Strip matching Antigravity IDE */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#1E202C] px-4 text-[11px] text-[#7D8198]">
        <div className="flex items-center gap-3">
          <RotateCcw className="size-3.5 text-[#676B82]" />
          <ThumbsUp className="size-3.5 text-[#676B82]" />
          <ThumbsDown className="size-3.5 text-[#676B82]" />
          <span className="font-mono text-[10.5px]">Just now</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#8B85F9]">
          <Sparkles className="size-3" />
          <span>Antigravity · MCP Host</span>
        </div>
      </div>

      {/* Chat & Accordion Tool Execution Thread */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden px-5 py-3.5">
        {bubbleOp > 0.005 && (
          <div
            className="flex justify-end"
            style={{
              opacity: bubbleOp,
              transform: `translateY(${lerp(20, 0, clamp(bubbleSpring, 0, 1)).toFixed(1)}px) scale(${lerp(0.96, 1, clamp(bubbleSpring, 0, 1)).toFixed(4)})`,
              transformOrigin: 'bottom right',
            }}
          >
            <div className="max-w-[90%] rounded-2xl border border-[#2C334A] bg-[#181B26] px-4 py-2.5 text-[13.5px] leading-relaxed text-[#ECECF2] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.8)]">
              {SPLIT_PROMPT_TEXT}
            </div>
          </div>
        )}

        {thoughtOp > 0.005 && (
          <div
            className="flex items-center gap-2 px-1 text-[12px] text-[#8A8EA6]"
            style={{
              opacity: thoughtOp,
              transform: `translateY(${lerp(6, 0, thoughtOp).toFixed(1)}px)`,
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{
                backgroundColor: thoughtDone ? '#10B981' : '#8B85F9',
                opacity: thoughtDone ? 0.9 : 0.5 + 0.5 * Math.sin(t * 10),
              }}
            />
            <span className="font-medium text-[#A4A8C0]">
              {thoughtDone ? 'Thought for 1s' : 'Thinking...'}
            </span>
            <ChevronRight className="size-3.5 text-[#5E6278]" />
          </div>
        )}

        <div className="flex flex-col gap-2">
          {STAGE_SPECS.map((spec) => (
            <AccordionToolCard key={spec.id} spec={spec} t={t} />
          ))}
        </div>

        {/* Final Streamed Incident Mitigation Summary */}
        {summaryOp > 0.005 && (
          <div
            className="mt-1 space-y-2.5 rounded-xl border border-[#2B2F45] bg-[#12141E] px-4 py-3"
            style={{
              opacity: summaryOp,
              transform: `translateY(${lerp(12, 0, summaryOp).toFixed(1)}px)`,
            }}
          >
            <p className="text-[12.5px] leading-relaxed text-[#E6E7F2]">
              {summaryTyped}
              {summaryTyped.length < MCP_AGENT_SUMMARY_TEXT.length && (
                <span
                  className="ml-0.5 inline-block h-3.5 w-[2px] bg-[#8B85F9] align-middle"
                  style={{ opacity: caretBlink }}
                />
              )}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {['Edge Gateway RFC', 'Team Thoughts', 'ENG-142'].map((chip) => (
                <span
                  key={chip}
                  className="rounded-md border border-[#343854] bg-[#1A1C2A] px-2 py-0.5 font-mono text-[10px] text-[#C8C6FD]"
                >
                  {chip}
                </span>
              ))}
            </div>
            {footerOp > 0.01 && (
              <div
                className="flex items-center gap-2 border-t border-[#222536] pt-2 font-mono text-[10.5px] text-emerald-400"
                style={{ opacity: footerOp }}
              >
                <Check className="size-3 shrink-0" strokeWidth={2.8} />
                <span>
                  6 MCP calls · Local 127.0.0.1:47321 · Zero manual clicks
                </span>
              </div>
            )}
          </div>
        )}

        {!isSent && (
          <div className="mt-auto mb-5 flex flex-col items-center gap-2 px-6 text-center opacity-65">
            <div className="flex size-10 items-center justify-center rounded-xl border border-[#2A2D42] bg-[#141620]">
              <Sparkles className="size-4 text-[#8B85F9]" />
            </div>
            <div className="font-['Space_Grotesk',sans-serif] text-[15px] font-medium text-[#CFD2E4]">
              Ready with 51 LogyxCode MCP tools
            </div>
            <div className="font-mono text-[11px] text-[#7D8198]">
              Knowledge Graph · Docs · Thoughts Board · Kanban
            </div>
          </div>
        )}
      </div>

      {/* Bottom Chat Composer Card */}
      <div className="shrink-0 px-4 pb-4 pt-1">
        <div className="rounded-2xl border border-[#2C3144] bg-[#13141C] px-4 py-3 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.9)]">
          <div className="min-h-[60px] text-[13px] leading-relaxed">
            {!isSent ? (
              <span className="text-[#ECECF2]">
                {composerTyped}
                <span
                  className="ml-0.5 inline-block h-[16px] w-[2px] bg-[#8B85F9] align-middle"
                  style={{ opacity: caretBlink }}
                />
              </span>
            ) : (
              <span className="text-[#61667E]">
                Ask your agent to inspect graphs, docs, boards, or tickets...
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2A3A36] bg-[#12201E] px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                LogyxCode MCP · Connected
              </span>
              <span className="rounded-full border border-[#292D40] bg-[#1A1C28] px-2 py-0.5 font-mono text-[10.5px] text-[#9EA3BC]">
                51 tools
              </span>
            </div>

            <div className="flex items-center gap-2 text-[#73778E]">
              <Paperclip className="size-3.5" />
              <Mic className="size-3.5" />
              <div
                className="flex size-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: showSendActive
                    ? '#4F7CFF'
                    : anyRunning
                      ? '#2E3250'
                      : '#262938',
                  color: showSendActive ? '#FFFFFF' : '#7D8198',
                  transform: `scale(${sendScale.toFixed(3)})`,
                  boxShadow: showSendActive
                    ? '0 0 18px rgba(79,124,255,0.45)'
                    : 'none',
                }}
              >
                <ArrowUp className="size-3.5" strokeWidth={2.5} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
