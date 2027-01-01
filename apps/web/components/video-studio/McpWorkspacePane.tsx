'use client';

import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Kanban,
  Network,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react';
import {
  getActiveMcpSyncLabel,
  getActiveWorkspaceView,
  MB,
  type WorkspaceViewId,
} from './mcpTimeline';
import {
  LiveCanvasLayer,
  LiveEditorLayer,
  LiveGraphLayer,
  LiveKanbanLayer,
} from './McpWorkspaceLayers';
import { seg } from './timeline';

export interface McpWorkspacePaneProps {
  readonly t: number;
}

function SidebarRow({
  active,
  icon,
  label,
  count,
  indent = false,
}: {
  readonly active: boolean;
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly count?: string;
  readonly indent?: boolean;
}): React.ReactElement {
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-md py-1 text-[11.5px] ${
        indent ? 'pl-5 pr-2' : 'px-2'
      }`}
      style={{
        backgroundColor: active ? 'rgba(97, 85, 245, 0.22)' : 'transparent',
        color: active ? '#ECECF2' : '#9498B0',
        fontWeight: active ? 600 : 400,
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className={active ? 'text-[#A5A0FB]' : 'text-[#646880]'}>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      {count && (
        <span className="shrink-0 rounded bg-[#1B1D2B] px-1.5 py-0.2 font-mono text-[9.5px] text-[#8E93AD]">
          {count}
        </span>
      )}
    </div>
  );
}

export function McpWorkspacePane({
  t,
}: McpWorkspacePaneProps): React.ReactElement {
  const activeView: WorkspaceViewId = getActiveWorkspaceView(t);
  const syncPill = getActiveMcpSyncLabel(t);

  const graphOp = 1 - seg(t, MB(22.0), MB(23.0));
  const editorOp = seg(t, MB(22.0), MB(23.0)) * (1 - seg(t, MB(34.5), MB(35.5)));
  const canvasOp = seg(t, MB(34.5), MB(35.5)) * (1 - seg(t, MB(49.0), MB(50.0)));
  const kanbanOp = seg(t, MB(49.0), MB(50.0));

  return (
    <div className="relative flex h-full w-[1140px] shrink-0 overflow-hidden bg-[#0C0C11]">
      {/* Authentic Populated LogyxCode Sidebar */}
      <div className="flex h-full w-[210px] shrink-0 flex-col border-r border-[#1E1E2A] bg-[#0B0B10] px-2.5 py-3 text-[#CFD2E4]">
        <div className="mb-3.5 flex items-center gap-2 px-1.5">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#6155F5]/22 text-[11px] font-bold text-[#B5B1FB]">
            T
          </div>
          <div className="min-w-0">
            <div className="truncate text-[12px] font-semibold text-[#ECECF2]">
              Temsah_WS
            </div>
            <div className="text-[10px] text-[#7D8198]">Workspace</div>
          </div>
        </div>

        <div className="space-y-3 overflow-hidden">
          <div className="space-y-0.5">
            <div className="px-2 pb-0.5 font-mono text-[9px] tracking-[0.16em] text-[#60647B]">
              PROJECTS
            </div>
            <SidebarRow active icon={<Folder className="size-3.5" />} label="LogyxCode" count="8" />
            <SidebarRow active={false} icon={<Folder className="size-3.5" />} label="Thruoo" count="1" />
            <SidebarRow active={false} icon={<Folder className="size-3.5" />} label="SunLife" count="6" />
          </div>

          <div className="space-y-0.5">
            <div className="px-2 pb-0.5 font-mono text-[9px] tracking-[0.16em] text-[#60647B]">
              VIEWS
            </div>
            <SidebarRow
              active={activeView === 'graph'}
              icon={<Network className="size-3.5" />}
              label="Knowledge Graph"
            />
            <SidebarRow
              active={activeView === 'canvas'}
              icon={<Workflow className="size-3.5" />}
              label="Team Thoughts"
            />
            <SidebarRow
              active={false}
              icon={<Zap className="size-3.5" />}
              label="Personal Thoughts"
            />
            <SidebarRow
              active={activeView === 'kanban'}
              icon={<Kanban className="size-3.5" />}
              label="Kanban Board"
            />
            <SidebarRow
              active={false}
              icon={<Trash2 className="size-3.5" />}
              label="Trash"
            />
          </div>

          <div className="space-y-0.5">
            <div className="px-2 pb-0.5 font-mono text-[9px] tracking-[0.16em] text-[#60647B]">
              FILES
            </div>
            <SidebarRow active={false} icon={<FileText className="size-3.5" />} label="README" />
            <SidebarRow
              active={false}
              icon={<ChevronRight className="size-3" />}
              label="Architecture"
            />
            <div className="flex items-center gap-1.5 px-2 py-1 text-[11.5px] font-medium text-[#CFD2E4]">
              <ChevronDown className="size-3 text-[#7D8198]" />
              <FolderOpen className="size-3.5 text-[#8B85F9]" />
              <span className="truncate">Engineering Specs</span>
            </div>
            <SidebarRow
              indent
              active={activeView === 'editor'}
              icon={<FileText className="size-3" />}
              label="Edge Gateway RFC"
            />
            <SidebarRow
              indent
              active={false}
              icon={<FileText className="size-3" />}
              label="API Gateway Spec"
            />
            <SidebarRow
              indent
              active={false}
              icon={<FileText className="size-3" />}
              label="Checkout Service"
            />
            <SidebarRow
              active={false}
              icon={<ChevronRight className="size-3" />}
              label="Runbooks"
            />
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#1C1C28] px-1.5 pt-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#242638] text-[9.5px] font-semibold text-[#DFDEFD]">
              OT
            </div>
            <span className="truncate text-[11px] font-medium text-[#CFD2E4]">
              Omar Temsah
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-emerald-400">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Live
          </span>
        </div>
      </div>

      {/* Main Live Workspace Viewport (930px) — Zero Fake Cursors! */}
      <div className="relative h-full w-[930px] shrink-0 overflow-hidden bg-[#141418]">
        <LiveGraphLayer t={t} opacity={graphOp} syncPill={syncPill} />
        <LiveEditorLayer t={t} opacity={editorOp} syncPill={syncPill} />
        <LiveCanvasLayer t={t} opacity={canvasOp} syncPill={syncPill} />
        <LiveKanbanLayer t={t} opacity={kanbanOp} syncPill={syncPill} />
      </div>

      <style>{`
        .split-blocknote-host .bn-editor {
          background: var(--card) !important;
          border-radius: 12px !important;
          padding: 20px 30px 28px !important;
          min-height: 690px !important;
          border: 1px solid color-mix(in srgb, var(--border) 42%, transparent);
        }
        .split-blocknote-host .bn-block-content[data-content-type="heading"] {
          letter-spacing: -0.025em;
        }
        .split-blocknote-host [data-content-type="codeBlock"] {
          background: #121217 !important;
          border-radius: 8px !important;
          padding: 14px 18px !important;
          margin-top: 6px !important;
        }
        .split-blocknote-host [data-content-type="codeBlock"] pre {
          margin: 0 !important;
          color: #ececf2 !important;
          font-size: 12.5px !important;
          line-height: 1.5 !important;
        }
      `}</style>
    </div>
  );
}
