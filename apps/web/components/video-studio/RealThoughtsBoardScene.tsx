'use client';

import React, { useLayoutEffect, useMemo, useRef } from 'react';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  SceneStore,
  type CanvasElement,
  type CollaboratorPresence,
} from '@logyx/canvas-core';
import { CanvasView } from '@logyx/canvas-react';
import { B, ease, easeInOutQuart, humanTypedText, kf, lerp, seg } from './timeline';

export interface RealThoughtsBoardSceneProps {
  readonly t: number;
  readonly opacity: number;
}

const MAYA_MSG_1 = "wait — shouldn't redis sit in front of the router?";
const OMAR_MSG_1 = 'good catch, wired it up';
const MAYA_MSG_2 = 'clean — moving ENG-142 to review';

const EDGE_FRAME_ID = 'studio-edge-frame';
const ROUTER_CARD_ID = 'studio-router-card';
const REDIS_CARD_ID = 'studio-redis-card';
const ROUTE_ARROW_ID = 'studio-route-arrow';

const REDIS_X = 310;
const REDIS_WIDTH = 460;
const REDIS_HEIGHT = 190;
const REDIS_START_Y = 760;
const REDIS_END_Y = 385;
const GRAB_OFFSET_X = REDIS_WIDTH / 2;
const GRAB_OFFSET_Y = REDIS_HEIGHT / 2;

const ROUTER_X = 1120;
const ROUTER_Y = 385;
const ARROW_GAP = 6;
const ARROW_START_X = REDIS_X + REDIS_WIDTH + ARROW_GAP;
const ARROW_START_Y = REDIS_END_Y + GRAB_OFFSET_Y;
const ARROW_TARGET_X = ROUTER_X - ARROW_GAP;
const ARROW_TARGET_Y = ROUTER_Y + GRAB_OFFSET_Y;

function buildStaticBoardElements(): CanvasElement[] {
  const edgeFrame = createContainerElement({
    id: EDGE_FRAME_ID,
    x: 240,
    y: 220,
    width: 600,
    height: 520,
    label: 'Edge Gateway',
    seed: 101,
    index: 'a0',
    style: {
      stroke: '#8B85F9',
      fill: 'rgba(97, 85, 245, 0.07)',
      strokeWidth: 2,
      strokeStyle: 'dashed',
      roughness: 0.65,
      roundness: 18,
    },
  });

  const routerCard = createCardElement({
    id: ROUTER_CARD_ID,
    x: 1120,
    y: 385,
    width: 430,
    height: 190,
    title: 'GraphQL Router',
    text: 'Edge federation & multi-region routing',
    seed: 202,
    index: 'a1',
    style: {
      stroke: '#F59E0B',
      fill: '#1C1C23',
      strokeWidth: 2,
      roughness: 0.55,
      roundness: 14,
    },
  });

  const redisCard = createCardElement({
    id: REDIS_CARD_ID,
    x: REDIS_X,
    y: REDIS_START_Y,
    width: REDIS_WIDTH,
    height: REDIS_HEIGHT,
    title: 'Redis Rate Limiter',
    text: '1,200 req/min sliding window · p99 < 15ms',
    seed: 303,
    index: 'a2',
    style: {
      stroke: '#8B85F9',
      fill: '#1C1C23',
      strokeWidth: 2,
      roughness: 0.55,
      roundness: 14,
    },
  });

  return [edgeFrame, routerCard, redisCard];
}

/**
 * Mounts LogyxCode's real production <CanvasView> and <CollaboratorsOverlay>.
 * Bound arrows are computed strictly by @logyx/canvas-core, guaranteeing exact
 * dead-center port-to-port alignment with zero hand-drawn offset errors.
 */
export function RealThoughtsBoardScene({
  t,
  opacity,
}: RealThoughtsBoardSceneProps): React.ReactElement {
  const store = useMemo(() => new SceneStore(buildStaticBoardElements()), []);
  const prevSnapshotRef = useRef<string>('');

  // Phase-locked choreography (Beats 35..53): card and arrow are derived directly from Omar's cursor.
  const cardDragP = easeInOutQuart(seg(t, B(40.1), B(41.55)));
  const redisX = REDIS_X;
  const redisY = lerp(REDIS_START_Y, REDIS_END_Y, cardDragP);
  const adopted = t >= B(41.55);

  const arrowDrawP = easeInOutQuart(seg(t, B(42.1), B(43.25)));
  const arrowBound = t >= B(43.25);
  const tipX = lerp(ARROW_START_X, ARROW_TARGET_X, arrowDrawP);
  const tipY = lerp(ARROW_START_Y, ARROW_TARGET_Y, arrowDrawP);

  const camZoom = kf([
    [B(35.0), 1.0],
    [B(35.8), 1.02, ease],
    [B(39.4), 1.02, ease],
    [B(40.6), 1.0, easeInOutQuart],
    [B(43.9), 1.08, easeInOutQuart],
    [B(50.8), 1.1, ease],
    [B(52.5), 1.0, ease],
  ])(t);

  const camScrollX = kf([
    [B(35.0), 0],
    [B(43.9), -65, easeInOutQuart],
    [B(52.5), 0, ease],
  ])(t);

  const camScrollY = kf([
    [B(35.0), 0],
    [B(43.9), -38, easeInOutQuart],
    [B(52.5), 0, ease],
  ])(t);

  // Sync SceneStore deterministically on every seek frame (zero RAF drift).
  useLayoutEffect(() => {
    const key = `${redisY.toFixed(1)}|${adopted}|${arrowDrawP.toFixed(3)}|${arrowBound}|${camZoom.toFixed(3)}|${camScrollX.toFixed(1)}|${camScrollY.toFixed(1)}`;
    if (prevSnapshotRef.current === key) return;
    prevSnapshotRef.current = key;

    const currentRedis = store.getState().elements.get(REDIS_CARD_ID);
    const updates: CanvasElement[] = [];

    if (currentRedis) {
      updates.push({
        ...currentRedis,
        x: redisX,
        y: redisY,
        parentId: adopted ? EDGE_FRAME_ID : null,
      });
    }

    if (arrowDrawP > 0.01) {
      const arrow = createArrowElement({
        id: ROUTE_ARROW_ID,
        x: ARROW_START_X,
        y: ARROW_START_Y,
        width: Math.max(1, Math.abs(tipX - ARROW_START_X)),
        height: Math.max(1, Math.abs(tipY - ARROW_START_Y)),
        points: [
          { x: 0, y: 0 },
          { x: tipX - ARROW_START_X, y: tipY - ARROW_START_Y },
        ],
        routing: 'curved',
        startBinding: { elementId: REDIS_CARD_ID, focus: 0, gap: ARROW_GAP, side: 'right' },
        endBinding: arrowBound
          ? { elementId: ROUTER_CARD_ID, focus: 0, gap: ARROW_GAP, side: 'left' }
          : null,
        endArrowhead: 'arrow',
        controlPoint: { x: 0, y: -34 },
        seed: 404,
        index: 'a4',
        style: {
          stroke: '#F59E0B',
          fill: 'transparent',
          strokeWidth: 3,
          roughness: 0.45,
          roundness: 0,
        },
      });
      updates.push({ ...arrow, isDeleted: false });
    } else {
      const existingArrow = store.getState().elements.get(ROUTE_ARROW_ID);
      if (existingArrow && !existingArrow.isDeleted) {
        updates.push({ ...existingArrow, isDeleted: true });
      }
    }

    store.upsertElements(updates, { recordHistory: false, bumpVersion: false });
    store.setCamera({ scrollX: camScrollX, scrollY: camScrollY, zoom: camZoom });
  }, [adopted, arrowBound, arrowDrawP, camScrollX, camScrollY, camZoom, redisX, redisY, store, tipX, tipY]);

  // Human-paced collaborator cursors & real expanding / chat bubbles.
  const mayaX = kf([
    [B(35.0), 1040],
    [B(36.0), 860, easeInOutQuart],
    [B(40.2), 890, ease],
    [B(46.2), 970, easeInOutQuart],
    [B(52.8), 980, ease],
  ])(t);
  const mayaY = kf([
    [B(35.0), 210],
    [B(36.0), 232, easeInOutQuart],
    [B(40.2), 238, ease],
    [B(46.2), 232, easeInOutQuart],
    [B(52.8), 232, ease],
  ])(t);

  let omarX: number;
  let omarY: number;
  if (t < B(40.1)) {
    const approach = easeInOutQuart(seg(t, B(39.4), B(40.05)));
    omarX = lerp(565, REDIS_X + GRAB_OFFSET_X, approach);
    omarY = lerp(895, REDIS_START_Y + GRAB_OFFSET_Y, approach);
  } else if (t < B(41.55)) {
    omarX = REDIS_X + GRAB_OFFSET_X;
    omarY = redisY + GRAB_OFFSET_Y;
  } else if (t < B(42.1)) {
    const toPort = easeInOutQuart(seg(t, B(41.55), B(42.1)));
    omarX = lerp(REDIS_X + GRAB_OFFSET_X, ARROW_START_X, toPort);
    omarY = lerp(REDIS_END_Y + GRAB_OFFSET_Y, ARROW_START_Y, toPort);
  } else if (t < B(43.25)) {
    omarX = tipX;
    omarY = tipY;
  } else if (t < B(43.75)) {
    const settle = easeInOutQuart(seg(t, B(43.25), B(43.75)));
    omarX = lerp(ARROW_TARGET_X, 600, settle);
    omarY = lerp(ARROW_TARGET_Y, 618, settle);
  } else {
    omarX = lerp(600, 610, ease(seg(t, B(43.75), B(52.8))));
    omarY = 618;
  }

  const mayaChat1 =
    t >= B(36.1) && t < B(45.9)
      ? humanTypedText(MAYA_MSG_1, t, B(36.15), B(39.1), 7111)
      : null;
  const omarChat =
    t >= B(43.75) && t < B(51.4)
      ? humanTypedText(OMAR_MSG_1, t, B(43.8), B(45.8), 8221)
      : null;
  const mayaChat2 =
    t >= B(46.4) && t < B(52.2)
      ? humanTypedText(MAYA_MSG_2, t, B(46.45), B(49.1), 9331)
      : null;

  const mayaActiveChat = mayaChat2 ?? mayaChat1;

  const slashVisible =
    (t >= B(35.8) && t <= B(36.35)) || (t >= B(43.45) && t <= B(43.95));
  const slashIsOmar = t >= B(43.0);
  const slashLeft = (slashIsOmar ? omarX : mayaX) + camScrollX - 66;
  const slashTop = (slashIsOmar ? omarY : mayaY) + camScrollY - 12;

  const collaborators: readonly CollaboratorPresence[] = [
    {
      userId: 'user-omar',
      clientId: 'client-omar',
      name: 'Omar',
      color: '#6155F5',
      cursor: { x: omarX, y: omarY },
      selectedIds: t >= B(40.0) && t <= B(41.6) ? [REDIS_CARD_ID] : [],
      chatMessage: omarChat && omarChat.length > 0 ? omarChat : null,
      updatedAt: 1,
    },
    {
      userId: 'user-maya',
      clientId: 'client-maya',
      name: 'Maya',
      color: '#D97706',
      cursor: { x: mayaX, y: mayaY },
      selectedIds: [],
      chatMessage: mayaActiveChat && mayaActiveChat.length > 0 ? mayaActiveChat : null,
      updatedAt: 1,
    },
  ];

  return (
    <section
      className="absolute inset-0 overflow-hidden bg-[#141418]"
      style={{
        opacity,
        visibility: opacity > 0.002 ? 'visible' : 'hidden',
        zIndex: 26,
      }}
    >
      {/* Real production <CanvasView> (readOnly hides settings & style bars cleanly) */}
      <div className="absolute inset-0">
        <CanvasView
          store={store}
          readOnly
          theme="dark"
          defaultTheme="dark"
          defaultBackgroundColor="#141418"
          defaultGridMode="dots"
          collaborators={collaborators}
          className="h-full w-full"
        />
      </div>

      {/* Live Presence Pill */}
      <div
        className="pointer-events-none absolute right-14 top-[72px] z-[70] flex items-center gap-3.5 rounded-full border border-[#2C2C38] bg-[#1C1C23]/95 px-4 py-2 font-mono text-[13px] text-[#ECECF2]"
      >
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#8B85F9]" />
          Omar
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
          Maya
        </span>
        <span className="h-3.5 w-px bg-[#2C2C38]" />
        <span className="text-[#10B981]">● LIVE</span>
      </div>

      {/* Brief floating '/' keycap hint when teammate opens cursor chat */}
      <div
        className="pointer-events-none absolute z-[75] flex h-11 w-11 items-center justify-center rounded-xl border border-[#FCD34D] bg-[#22222B] font-mono text-[22px] font-bold text-[#FDE68A] shadow-[0_6px_0_#78350F,0_14px_28px_rgba(0,0,0,0.55)]"
        style={{
          left: slashLeft,
          top: slashTop,
          opacity: slashVisible ? 1 : 0,
          transform: 'scale(0.94)',
        }}
      >
        /
      </div>
    </section>
  );
}
