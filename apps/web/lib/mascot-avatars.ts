/**
 * LogyxCode Neural Brain Mascot & Avatar Library
 *
 * Built 100% from the LogyxCode 44-node / 96-edge kinematic dual-hemisphere
 * neural brain geometry (viewBox="0 0 40 40") with pure geometric ASCII /
 * terminal character eyes and authentic mood postures inside every preset.
 */

export type AvatarMoodPreset =
  | 'idle'
  | 'thinking'
  | 'disconnected'
  | 'happy'
  | 'password-hidden'
  | 'password-peek'
  | 'sleeping'
  | 'guarded'
  | 'error'
  | 'loading'
  | 'dizzy'
  | 'overclock';

export interface MascotAvatarPreset {
  id: string;
  name: string;
  tagline: string;
  asciiEyes: string;
  badge: string;
  /** Corresponding LogyMascot mood preset (when this avatar represents a mood) */
  mood?: AvatarMoodPreset;
  accentColor: string;
  secondaryColor: string;
  bgColor: string;
  svg: string;
  /** Public WebP path (/avatars/logy-*.webp) */
  webpUrl: string;
  /** Used by <AvatarImage src={...} /> across the app (points to the generated .webp image) */
  dataUri: string;
}

/**
 * Exact Right Hemisphere path from LogyxCodeLogo.tsx (viewBox 0 0 40 40)
 */
export const LOGY_RIGHT_HEMISPHERE_PATH =
  'M24.9933 0.000760387C26.1535 -0.0259319 26.4863 0.652902 26.6005 1.59866C27.9049 2.26233 29.305 2.85805 30.6011 3.55387C31.1411 3.21718 31.6381 3.03519 32.2756 3.29059C32.7066 3.46287 33.0151 3.94819 33.0811 4.37648C33.1158 4.60336 32.8477 5.01224 32.9599 5.2458C33.4153 5.92039 34.3388 6.65867 34.7588 7.32173C35.3021 8.17831 35.3643 9.49412 35.708 10.3683C36.9208 10.9294 37.1087 10.8645 37.1888 12.2568C37.6346 12.5662 38.1072 12.8191 38.5536 13.1237C39.032 13.4688 38.8165 14.3115 38.8531 14.8217C38.9435 16.0926 38.7672 17.4515 38.8749 18.7096C39.0635 18.7903 39.304 18.8813 39.4803 18.9729C40.0832 19.2835 40.1152 20.2942 39.8125 20.802C39.6124 21.1386 39.1969 21.1987 38.8371 21.2854C38.7043 22.3877 38.8467 23.7472 38.8634 24.8604C38.8717 25.4652 38.9352 25.9196 38.8255 25.5353C38.4343 26.9824 37.6564 27.378 37.1318 27.7134C37.2344 28.9006 36.9387 29.2009 35.8023 29.5364C35.5958 29.9538 35.4547 30.6011 35.2995 31.0591C35.0975 31.6554 34.8704 32.2263 34.7184 32.8353C35.2488 33.4044 35.49 34.0723 34.9692 34.7426C34.7601 35.015 34.4433 35.1958 34.0906 35.2437C33.5538 35.3195 33.1978 35.157 32.7829 34.8646C32.2865 35.325 30.6453 36.2149 29.9713 36.6184C29.1049 37.137 28.0627 37.7734 27.1809 38.2575C27.1026 39.0613 27.1674 39.4162 26.3587 39.8979C25.82 40.0835 25.2537 40.021 24.8035 39.6698C24.352 39.3167 24.3904 38.7392 24.3635 38.2338C23.8883 38.0161 21.2902 36.4976 21.0004 36.1858C20.9215 35.8 20.9311 34.6219 20.926 34.153C20.9151 32.8226 20.9131 31.4916 20.9202 30.1606C20.924 29.5971 20.9657 28.974 20.9497 28.4226C20.6188 28.0544 20.3276 27.9798 20.2102 27.4374C20.0454 26.6779 20.4834 26.0124 21.2967 25.8559C21.8662 25.7455 22.2548 25.9511 22.7153 26.2472C22.8686 26.1641 23.0501 26.064 23.2104 25.9936C24.5219 25.4179 25.8257 24.8155 27.1603 24.2865C27.5394 24.1361 27.9133 23.9802 28.2718 23.7915C28.4372 22.8658 28.5399 22.739 29.3909 22.2421C29.2556 20.7425 29.2613 19.1537 29.3088 17.6498C28.5956 17.3447 28.3314 16.9061 28.2416 16.1951C26.5517 15.3877 24.3026 14.6658 22.7198 13.7673C22.0759 14.2205 21.4256 14.4868 20.6983 13.9305C20.3949 13.7012 20.207 13.3615 20.1814 12.9951C20.1256 12.2574 20.4956 12.0602 20.9407 11.5804C20.9882 10.796 20.9035 9.94486 20.9221 9.14166C20.9632 7.30899 20.8394 5.4466 20.9869 3.62242C21.0132 3.29787 21.8174 2.89809 22.0906 2.71731C22.6293 2.36 23.1963 2.02392 23.7555 1.69512C23.7844 0.758458 23.9415 0.267683 24.9933 0.000760387Z';

/**
 * Exact Left Hemisphere path from LogyxCodeLogo.tsx (viewBox 0 0 40 40)
 */
export const LOGY_LEFT_HEMISPHERE_PATH =
  'M14.6749 0.0383696C15.0629 -0.0222947 15.4945 0.0990339 15.7812 0.358677C16.2173 0.754815 16.2109 1.19099 16.2128 1.71392C16.5149 1.91714 16.9157 2.11612 17.2383 2.30904C17.8322 2.66392 18.4177 3.0182 18.9763 3.42283C19.0789 3.94758 19.0295 5.45023 19.0353 6.05748C19.0526 7.90107 19.0071 9.76832 19.0366 11.6125C19.3669 11.9377 19.8043 12.2762 19.7966 12.7457C19.7741 14.0634 18.3587 14.7301 17.3031 13.7691C15.8684 14.4468 14.3959 15.0394 12.9382 15.6697C12.5412 15.8414 12.03 15.9925 11.7068 16.2667L11.7043 16.2934C11.6157 17.1136 11.2688 17.2573 10.6473 17.7323C10.6012 18.1582 10.6294 18.7284 10.6223 19.1634C10.605 20.2074 10.655 21.2982 10.5986 22.3374C11.3894 22.648 11.651 23.0295 11.6927 23.8358C13.6359 24.5971 15.399 25.4282 17.2883 26.2193C17.6231 25.9912 17.9008 25.8377 18.3305 25.8244C18.7134 25.8104 19.0853 25.9475 19.3579 26.2029C19.6157 26.4474 19.7953 26.7998 19.7735 27.145C19.7331 27.8008 19.4778 27.9652 19.034 28.3789C19.0206 30.1703 19.0193 31.9618 19.0308 33.7538C19.0308 34.2979 19.0892 35.675 18.9789 36.1446C18.6582 36.4594 16.0685 38.0045 15.5971 38.2114C15.5933 38.4504 15.6048 38.7325 15.5439 38.9624C15.3316 39.7608 14.6351 40.1241 13.8117 39.9458C12.9343 39.7341 12.8234 38.9551 12.7727 38.2442C12.1307 37.9245 10.9885 37.2165 10.344 36.841C9.74626 36.4922 7.66194 35.325 7.2502 34.9119C6.86348 35.1005 6.56462 35.2613 6.10991 35.2601C5.32749 35.257 4.69385 34.5825 4.7349 33.8533C4.76184 33.3795 4.93371 33.1459 5.28516 32.8329C5.15625 32.3706 4.95872 31.9035 4.80673 31.4419C4.60792 30.837 4.44822 30.2073 4.21734 29.6147C3.06872 29.1943 2.82245 28.9389 2.85259 27.7407C2.33696 27.4459 1.43012 26.957 1.11586 26.5159C0.956173 24.8725 1.24926 23.0126 1.07674 21.3698C1.06199 21.226 0.367431 20.896 0.217359 20.8135C0.00636081 20.458 -0.0712403 19.8859 0.0756246 19.4904C0.244936 19.0336 0.654106 18.8813 1.08316 18.7048C1.15306 18.228 1.10817 17.5843 1.09983 17.085L1.08187 14.8744C1.07225 13.0321 1.19667 13.2838 2.84746 12.2738C2.82501 11.1187 3.09501 10.7596 4.26929 10.4283C4.49953 9.69067 4.91127 7.78824 5.26207 7.29018C5.593 6.82064 6.66146 5.73778 7.09179 5.22396C6.8731 4.71438 6.8141 4.23391 7.15849 3.75467C7.37205 3.45256 7.70683 3.24509 8.08457 3.18139C8.62201 3.08979 8.96961 3.28088 9.38968 3.55144C10.4158 3.09949 11.4137 2.52864 12.4367 2.06638C12.7669 1.91714 13.0825 1.77155 13.38 1.56711C13.4384 0.733583 13.7713 0.201557 14.6755 0.0383696Z';

/**
 * Exact native >_ and {/} symbol paths inside the Left and Right eye sockets of LogyxCodeLogo
 */
export const LOGY_CODE_PATHS = {
  rightCloseBrace:
    'M24.917 17.4775C26.292 17.432 26.0278 18.615 26.0874 19.4758C26.7935 19.8799 26.9391 20.0194 26.1297 20.4816C26.0656 21.0076 26.1092 21.4219 26.0002 21.9898C25.7943 22.2324 25.7033 22.3198 25.4147 22.4593C25.228 22.5297 25.0042 22.5885 24.8214 22.4902C24.613 22.1602 25.0658 21.9054 25.3056 21.7647C25.4403 20.9221 25.1139 20.6545 25.8213 19.9897C25.6147 19.8246 25.5404 19.7701 25.38 19.5674C25.3422 19.1264 25.3569 18.7054 25.2909 18.2565C24.9843 17.9695 24.6181 17.9525 24.917 17.4769',
  rightOpenBrace:
    'M21.8989 17.4909C22.1259 17.4581 22.3144 17.4472 22.3478 17.6959C22.2298 17.9968 22.122 18.0308 21.836 18.2043C21.7315 19.0324 22.0913 19.3624 21.296 19.9405C21.947 20.5702 21.8001 20.8426 21.8116 21.7101C22.0515 21.8751 22.5107 22.1517 22.3106 22.4769C22.1823 22.5643 22.1592 22.563 22.0002 22.5649C20.7534 22.2706 21.255 21.4001 21.06 20.5108L21.0504 20.4683C19.6677 19.8762 20.9638 19.6572 21.051 19.437C21.3736 18.6241 20.6322 17.8506 21.8989 17.4909Z',
  leftGreater:
    'M13.5346 18.106C13.6507 18.1121 13.7822 18.1382 13.8553 18.2061C14.1003 18.436 15.6715 19.7834 15.6074 20.0236C15.5272 20.3251 14.0342 21.6379 13.7565 21.8988C13.4936 21.9321 13.3089 21.9249 13.2248 21.6713C13.2992 21.1981 14.283 20.4847 14.6723 20.0176L14.7095 19.9721C14.2644 19.5019 13.6789 19.0936 13.2543 18.6059C13.1607 18.4979 13.1812 18.4627 13.2018 18.359C13.3037 18.2219 13.3826 18.1922 13.5346 18.106Z',
  leftUnderscore:
    'M16.1436 21.6767C16.5207 21.6773 18.85 21.6422 19.002 21.7647C19.052 21.9206 19.0481 21.9449 19.027 22.1081C18.9449 22.2173 18.9988 22.1754 18.8455 22.2185C18.4267 22.2209 16.15 22.2603 15.9165 22.1815C15.8165 22.0419 15.8485 21.9461 15.8729 21.772C15.9563 21.6792 15.9768 21.7052 16.1436 21.6767Z',
  rightSlash:
    'M24.2442 18.302C24.2923 18.3184 24.291 18.3305 24.3321 18.3748C24.3167 18.8571 23.4669 20.936 23.2437 21.4869C23.204 21.5839 23.0552 21.6027 22.9519 21.6325C22.8538 22.5973 22.8993 21.6197 22.8243 21.5366C22.7679 21.246 23.7459 18.8625 23.8883 18.4688C23.9312 18.3493 24.1166 18.3256 24.2442 18.302Z',
};

type AsciiEyeKind =
  | 'code'          // >_ {/}  (Native LogyxCodeLogo eyes)
  | 'pipes'         // |  |    (Grok-inspired clean vertical ASCII pipe bars)
  | 'thinking'      // ~  ?    (Thinking wave + question mark)
  | 'disconnected'  // !  ×    (Disconnected exclamation + cross)
  | 'loading'       // ◌  ◌    (Dashed orbital loader rings)
  | 'carets'        // ^  ^    (Happy ASCII carets)
  | 'brackets'      // >  <    (Focused / guarded ASCII angle brackets)
  | 'dashes'        // -  -    (Sleeping / zen ASCII dashes)
  | 'wink'          // >  |    (ASCII caret wink)
  | 'equals'        // =  =    (Password-hidden shutter bars)
  | 'rings'         // o  o    (Curious ASCII rings)
  | 'tildes'        // ~  ~    (Wave / dizzy ASCII tildes)
  | 'plus'          // +  +    (Overclock ASCII pluses)
  | 'peek'          // -  o    (One-eye ASCII password peek)
  | 'crosses';      // ×  ×    (Debug / error ASCII crosses)

interface AvatarSpec {
  id: string;
  name: string;
  tagline: string;
  asciiEyes: string;
  badge: string;
  mood?: AvatarMoodPreset;
  meshStart: string;
  meshEnd: string;
  bgStart: string;
  bgEnd: string;
  eyeColor: string;
  nodeColor: string;
  axonColor: string;
  eyeKind: AsciiEyeKind;
  lookX: number;
  lookY: number;
}

type NodeRingGroup = 'inner' | 'relay' | 'outer';

interface AvatarMeshVertex {
  id: string;
  hemisphere: 'left' | 'right';
  x: number;
  y: number;
  r: number;
  ring: NodeRingGroup;
  isPrimarySphere: boolean;
  scatterAngle: number;
  scatterMag: number;
}

interface AvatarMeshEdge {
  id: string;
  fromIdx: number;
  toIdx: number;
  hemisphere: 'left' | 'right' | 'bridge';
  restLength: number;
  breakThreshold: number;
}

const RIGHT_HEMISPHERE_TEMPLATE: readonly {
  suffix: string;
  x: number;
  y: number;
  r: number;
  ring: NodeRingGroup;
  isPrimarySphere: boolean;
}[] = [
  { suffix: 'eye-tl', x: 21.5, y: 12.9, r: 1.24, ring: 'inner', isPrimarySphere: true },
  { suffix: 'eye-tr', x: 29.6, y: 16.3, r: 1.18, ring: 'inner', isPrimarySphere: true },
  { suffix: 'eye-br', x: 29.6, y: 23.7, r: 1.18, ring: 'inner', isPrimarySphere: true },
  { suffix: 'eye-bl', x: 21.5, y: 27.1, r: 1.24, ring: 'inner', isPrimarySphere: true },
  { suffix: 'eye-mid', x: 29.8, y: 20.0, r: 0.72, ring: 'inner', isPrimarySphere: false },
  { suffix: 'upper-hub', x: 27.5, y: 7.8, r: 1.02, ring: 'relay', isPrimarySphere: true },
  { suffix: 'mid-up-hub', x: 33.1, y: 16.9, r: 0.82, ring: 'relay', isPrimarySphere: false },
  { suffix: 'mid-hub', x: 31.6, y: 20.0, r: 1.02, ring: 'relay', isPrimarySphere: true },
  { suffix: 'mid-low-hub', x: 33.1, y: 23.1, r: 0.82, ring: 'relay', isPrimarySphere: false },
  { suffix: 'lower-hub', x: 28.4, y: 31.8, r: 1.02, ring: 'relay', isPrimarySphere: true },
  { suffix: 'spine-top', x: 21.4, y: 3.6, r: 0.82, ring: 'outer', isPrimarySphere: false },
  { suffix: 'top', x: 25.2, y: 1.3, r: 1.3, ring: 'outer', isPrimarySphere: true },
  { suffix: 'ur1', x: 31.8, y: 4.4, r: 1.24, ring: 'outer', isPrimarySphere: true },
  { suffix: 'ur2', x: 34.5, y: 7.8, r: 0.82, ring: 'outer', isPrimarySphere: false },
  { suffix: 'mr1', x: 35.8, y: 11.8, r: 1.24, ring: 'outer', isPrimarySphere: true },
  { suffix: 'eq-top', x: 38.3, y: 13.8, r: 0.82, ring: 'outer', isPrimarySphere: false },
  { suffix: 'mid', x: 38.8, y: 20.0, r: 1.3, ring: 'outer', isPrimarySphere: true },
  { suffix: 'eq-bot', x: 38.3, y: 26.2, r: 0.82, ring: 'outer', isPrimarySphere: false },
  { suffix: 'lr1', x: 35.8, y: 28.2, r: 1.24, ring: 'outer', isPrimarySphere: true },
  { suffix: 'br', x: 34.0, y: 34.0, r: 1.26, ring: 'outer', isPrimarySphere: true },
  { suffix: 'bot', x: 25.6, y: 38.7, r: 1.3, ring: 'outer', isPrimarySphere: true },
  { suffix: 'spine-bot', x: 21.4, y: 35.8, r: 0.82, ring: 'outer', isPrimarySphere: false },
];

const HEMISPHERE_LOCAL_EDGES: readonly [number, number][] = [
  [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16],
  [16, 17], [17, 18], [18, 19], [19, 20], [20, 21],
  [10, 0], [0, 1], [1, 4], [4, 2], [2, 3], [3, 21],
  [5, 10], [5, 11], [5, 12], [5, 13], [5, 14], [5, 1], [5, 0], [1, 14],
  [14, 6], [15, 6], [16, 6], [16, 7], [16, 8], [17, 8], [18, 8],
  [1, 6], [1, 7], [4, 7], [2, 7], [2, 8], [6, 7], [7, 8],
  [2, 18], [9, 2], [9, 3], [9, 18], [9, 19], [9, 20], [9, 21],
];

const AVATAR_MESH_VERTICES: readonly AvatarMeshVertex[] = [
  ...RIGHT_HEMISPHERE_TEMPLATE.map((t, idx) => {
    const lx = Number((40 - t.x).toFixed(2));
    const ly = t.y;
    const baseAngle = Math.atan2(ly - 20, lx - 20);
    const jitter = (((idx * 7) % 11) - 5) * 0.14;
    return {
      id: `nl-${t.suffix}`,
      hemisphere: 'left' as const,
      x: lx,
      y: ly,
      r: t.r,
      ring: t.ring,
      isPrimarySphere: t.isPrimarySphere,
      scatterAngle: baseAngle + jitter,
      scatterMag: 2.6 + ((idx * 5) % 7) * 0.45,
    };
  }),
  ...RIGHT_HEMISPHERE_TEMPLATE.map((t, idx) => {
    const rx = t.x;
    const ry = t.y;
    const baseAngle = Math.atan2(ry - 20, rx - 20);
    const jitter = (((idx * 9) % 11) - 5) * 0.14;
    return {
      id: `nr-${t.suffix}`,
      hemisphere: 'right' as const,
      x: rx,
      y: ry,
      r: t.r,
      ring: t.ring,
      isPrimarySphere: t.isPrimarySphere,
      scatterAngle: baseAngle + jitter,
      scatterMag: 2.6 + ((idx * 3) % 7) * 0.45,
    };
  }),
];

const AVATAR_MESH_EDGES: readonly AvatarMeshEdge[] = (() => {
  const edges: AvatarMeshEdge[] = [];
  HEMISPHERE_LOCAL_EDGES.forEach(([u, v], idx) => {
    const p1 = AVATAR_MESH_VERTICES[u]!;
    const p2 = AVATAR_MESH_VERTICES[v]!;
    edges.push({
      id: `edge-l-${idx}`,
      fromIdx: u,
      toIdx: v,
      hemisphere: 'left',
      restLength: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      breakThreshold: 1.18 + ((idx * 3) % 6) * 0.07,
    });
  });
  HEMISPHERE_LOCAL_EDGES.forEach(([u, v], idx) => {
    const ru = u + 22;
    const rv = v + 22;
    const p1 = AVATAR_MESH_VERTICES[ru]!;
    const p2 = AVATAR_MESH_VERTICES[rv]!;
    edges.push({
      id: `edge-r-${idx}`,
      fromIdx: ru,
      toIdx: rv,
      hemisphere: 'right',
      restLength: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      breakThreshold: 1.18 + ((idx * 5) % 6) * 0.07,
    });
  });
  const bridgePairs: readonly [number, number][] = [
    [11, 33],
    [0, 22],
    [3, 25],
    [20, 42],
  ];
  bridgePairs.forEach(([u, v], idx) => {
    const p1 = AVATAR_MESH_VERTICES[u]!;
    const p2 = AVATAR_MESH_VERTICES[v]!;
    edges.push({
      id: `edge-bridge-${idx}`,
      fromIdx: u,
      toIdx: v,
      hemisphere: 'bridge',
      restLength: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      breakThreshold: 1.14,
    });
  });
  return edges;
})();

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

function computeAvatarVertexPosition(
  v: AvatarMeshVertex,
  idx: number,
  mood: AvatarMoodPreset | undefined,
  lookX: number,
  lookY: number,
): { x: number; y: number; scale: number } {
  const isLeft = v.hemisphere === 'left';
  const socketCenter = isLeft ? { x: 15.3, y: 20.0 } : { x: 24.3, y: 20.0 };
  const parallaxFactor =
    v.ring === 'inner' ? 0.62 : v.ring === 'relay' ? 0.34 : 0.14;

  let tx = v.x;
  let ty = v.y;
  let scale = 1;

  switch (mood) {
    case 'disconnected': {
      const hemiSplit = isLeft ? -2.7 : 2.7;
      tx = v.x + hemiSplit + Math.cos(v.scatterAngle) * v.scatterMag;
      ty = v.y + Math.sin(v.scatterAngle) * v.scatterMag;
      scale = v.isPrimarySphere ? 1.1 : 0.9;
      break;
    }
    case 'error': {
      const faultPulse = 0.72 + 0.28 * Math.sin(idx * 1.7);
      const hemiSplit = isLeft ? -1.35 : 1.35;
      tx =
        v.x +
        hemiSplit +
        Math.cos(v.scatterAngle) * (v.scatterMag * 0.52 * faultPulse);
      ty =
        v.y + Math.sin(v.scatterAngle) * (v.scatterMag * 0.52 * faultPulse);
      scale = 0.96 + 0.22 * faultPulse;
      break;
    }
    case 'loading': {
      const dist = Math.hypot(v.x - 20, v.y - 20) || 1;
      const ux = (v.x - 20) / dist;
      const uy = (v.y - 20) / dist;
      const rawAngle = Math.atan2(v.x - 20, -(v.y - 20));
      const normAngle = (rawAngle + Math.PI) / (2 * Math.PI);
      const cycleProgress = 0.68; // 68% clockwise snapped in, top-left actively snapping in
      const snapProgress = Math.max(
        0,
        Math.min(1, (cycleProgress - normAngle) * 6.5),
      );
      const detachDist =
        (1 - snapProgress) * (v.ring === 'outer' ? 2.25 : 1.35);
      tx = v.x + ux * detachDist;
      ty = v.y + uy * detachDist;
      scale = snapProgress >= 1 ? 1.06 : 0.9;
      break;
    }
    case 'thinking': {
      const gyroWave = 0.85;
      const leftScaleX = 1 + gyroWave * 0.14;
      const rightScaleX = 1 - gyroWave * 0.14;
      const hemiScaleX = isLeft ? leftScaleX : rightScaleX;
      const spineX = isLeft ? 18.8 : 21.2;
      const verticalLift = (isLeft ? -gyroWave : gyroWave) * 0.95;
      tx = spineX + (v.x - spineX) * hemiScaleX + lookX * parallaxFactor;
      ty = v.y + verticalLift * (v.ring === 'outer' ? 1 : 0.55);
      scale = isLeft ? 1.1 : 0.94;
      break;
    }
    case 'happy': {
      const distFromCenter = Math.hypot(v.x - 20, v.y - 20) || 1;
      const radialUnitX = (v.x - 20) / distFromCenter;
      const radialUnitY = (v.y - 20) / distFromCenter;
      tx = v.x + radialUnitX * 0.85 + lookX * parallaxFactor;
      ty = v.y + radialUnitY * 0.85 - 0.6 + lookY * parallaxFactor;
      scale = 1.12;
      break;
    }
    case 'password-hidden': {
      if (v.ring === 'inner' || v.ring === 'relay') {
        const pull = v.ring === 'inner' ? 0.42 : 0.22;
        tx = v.x + (socketCenter.x - v.x) * pull;
        ty = v.y + (socketCenter.y - v.y) * pull;
        scale = 1.1;
      } else {
        tx = v.x + (20 - v.x) * 0.05;
        ty = v.y + (20 - v.y) * 0.05;
      }
      break;
    }
    case 'password-peek': {
      if (isLeft) {
        if (v.ring === 'inner' || v.ring === 'relay') {
          const pull = v.ring === 'inner' ? 0.44 : 0.22;
          tx = v.x + (socketCenter.x - v.x) * pull;
          ty = v.y + (socketCenter.y - v.y) * pull;
        }
      } else if (v.ring === 'inner') {
        tx = v.x + (v.x - socketCenter.x) * 0.12 + lookX * parallaxFactor;
        ty = v.y + (v.y - socketCenter.y) * 0.12 + lookY * parallaxFactor;
        scale = 1.12;
      }
      break;
    }
    case 'dizzy': {
      const phase = 0.75;
      const swayX = Math.sin(phase) * 1.1;
      const tiltScaleX = 1 + (isLeft ? 1 : -1) * Math.cos(phase) * 0.12;
      const seeSawY = (isLeft ? 1 : -1) * 1.35;
      const hemiCenterX = isLeft ? 11.5 : 28.5;
      tx = hemiCenterX + (v.x - hemiCenterX) * tiltScaleX + swayX;
      ty = 20 + (v.y - 20) + seeSawY * (v.ring === 'outer' ? 1 : 0.65);
      scale = 1.04;
      break;
    }
    case 'overclock': {
      const dist = Math.hypot(v.x - 20, v.y - 20) || 1;
      const ux = (v.x - 20) / dist;
      const uy = (v.y - 20) / dist;
      const hemiSplit = isLeft ? -1.15 : 1.15;
      tx = v.x + hemiSplit + ux * 0.55;
      ty = v.y + uy * 0.55;
      scale = 1.16;
      break;
    }
    case 'guarded': {
      const dx = v.x - 20;
      const dy = v.y - 20;
      const angle = Math.atan2(dy, dx);
      if (v.ring === 'outer') {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const octNorm =
          Math.pow(Math.abs(cosA), 1.75) + Math.pow(Math.abs(sinA), 1.75);
        const shieldRadius = 19.9 / Math.pow(octNorm, 1 / 1.75);
        const isSpineClosure =
          v.id.endsWith('spine-top') || v.id.endsWith('spine-bot');
        if (isSpineClosure) {
          tx = 20 + (isLeft ? -1.4 : 1.4);
          ty = v.y < 20 ? 0.6 : 39.4;
        } else {
          tx = 20 + cosA * shieldRadius;
          ty = 20 + sinA * shieldRadius;
        }
        scale = 1.22;
      } else {
        const coreContract = v.ring === 'inner' ? 0.82 : 0.78;
        tx = 20 + dx * coreContract;
        ty = 20 + dy * coreContract;
        scale = 0.94;
      }
      break;
    }
    case 'sleeping': {
      const floatX = Math.sin(1.2 + idx * 0.75) * 0.65;
      const floatY = Math.cos(1.0 + idx * 0.65) * 0.65;
      tx = v.x + floatX;
      ty = v.y + floatY;
      scale = 0.94;
      break;
    }
    default: {
      tx = v.x + lookX * parallaxFactor;
      ty = v.y + lookY * parallaxFactor;
      scale = 1.02;
      break;
    }
  }

  return { x: r3(tx), y: r3(ty), scale: r3(scale) };
}

function renderAsciiSocketEye(
  kind: AsciiEyeKind,
  side: 'left' | 'right',
  spec: AvatarSpec,
): string {
  const isLeft = side === 'left';
  const c = spec.eyeColor;
  const sw = '1.2';

  switch (kind) {
    case 'code':
      return ''; // Rendered via native LOGY_CODE_PATHS
    case 'pipes':
      return `<line x1="0" y1="-2.1" x2="0" y2="2.1" stroke="${c}" stroke-width="1.65" stroke-linecap="round" />`;
    case 'thinking':
      return isLeft
        ? `<path d="M -2.2 0.2 C -1.2 -1.3, -0.4 -1.3, 0 0 C 0.4 1.3, 1.2 1.3, 2.2 -0.2" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`
        : `<g><path d="M -1.15 -1.15 C -1.15 -2.25, 1.25 -2.25, 1.25 -0.95 C 1.25 -0.15, 0 0.05, 0 0.85" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" /><circle cx="0" cy="1.95" r="0.58" fill="${c}" /></g>`;
    case 'disconnected':
      return isLeft
        ? `<g><line x1="0" y1="-2.0" x2="0" y2="0.5" stroke="${c}" stroke-width="1.25" stroke-linecap="round" /><circle cx="0" cy="1.85" r="0.6" fill="${c}" /></g>`
        : `<path d="M -1.75 -1.75 L 1.75 1.75 M 1.75 -1.75 L -1.75 1.75" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`;
    case 'loading':
      return `<circle cx="0" cy="0" r="2.1" fill="none" stroke="${c}" stroke-width="1.15" stroke-linecap="round" stroke-dasharray="6.2 4.5" transform="rotate(${isLeft ? -35 : 145})" />`;
    case 'carets':
      return `<path d="M -2.1 1.0 L 0 -1.5 L 2.1 1.0" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`;
    case 'brackets':
      return isLeft
        ? `<path d="M -1.75 -1.7 L 1.6 0 L -1.75 1.7" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`
        : `<path d="M 1.75 -1.7 L -1.6 0 L 1.75 1.7" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`;
    case 'dashes':
      return `<line x1="-2.1" y1="0" x2="2.1" y2="0" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`;
    case 'wink':
      return isLeft
        ? `<path d="M -1.7 -1.6 L 1.5 0 L -1.7 1.6" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`
        : `<line x1="0" y1="-2.0" x2="0" y2="2.0" stroke="${c}" stroke-width="1.55" stroke-linecap="round" />`;
    case 'equals':
      return `<line x1="-2.0" y1="-0.95" x2="2.0" y2="-0.95" stroke="${c}" stroke-width="1.05" stroke-linecap="round" /><line x1="-2.0" y1="0.95" x2="2.0" y2="0.95" stroke="${c}" stroke-width="1.05" stroke-linecap="round" />`;
    case 'rings':
      return `<circle cx="0" cy="0" r="1.85" fill="none" stroke="${c}" stroke-width="${sw}" />`;
    case 'tildes':
      return `<path d="M -2.3 0.25 C -1.3 -1.35, -0.4 -1.35, 0 0 C 0.4 1.35, 1.3 1.35, 2.3 -0.25" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" transform="rotate(${isLeft ? -12 : 12})" />`;
    case 'plus':
      return `<path d="M 0 -2.1 L 0 2.1 M -2.1 0 L 2.1 0" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`;
    case 'peek':
      return isLeft
        ? `<line x1="-2.1" y1="0" x2="2.1" y2="0" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`
        : `<circle cx="0" cy="0" r="1.85" fill="none" stroke="${c}" stroke-width="${sw}" />`;
    case 'crosses':
    default:
      return `<path d="M -1.75 -1.75 L 1.75 1.75 M 1.75 -1.75 L -1.75 1.75" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" />`;
  }
}

export function buildLogoMascotSvg(spec: AvatarSpec): string {
  const uid = spec.id;
  const mood = spec.mood;
  const positions = AVATAR_MESH_VERTICES.map((v, i) =>
    computeAvatarVertexPosition(v, i, mood, spec.lookX, spec.lookY),
  );

  // 0. Guarded Aegis Shield Dome
  let shieldMarkup = '';
  if (mood === 'guarded') {
    const shieldOrder = [
      10, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 21, 20, 19, 18, 17,
      16, 15, 14, 13, 12, 11,
    ];
    const pts = shieldOrder
      .map((idx) => {
        const p = positions[idx]!;
        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      })
      .join(' ');
    shieldMarkup = `<g>
      <polygon points="${pts}" fill="${spec.axonColor}" fill-opacity="0.13" stroke="${spec.nodeColor}" stroke-width="1.35" stroke-linejoin="round" />
      <polygon points="${pts}" fill="none" stroke="#FFFFFF" stroke-width="0.85" stroke-linejoin="round" stroke-dasharray="12 32" opacity="0.82" />
    </g>`;
  }

  // 1. Kinematic Neural Edges (with snapped tether stubs on disconnect/error, plasma bridges on overclock/thinking)
  const edgesMarkup = AVATAR_MESH_EDGES.map((edge, edgeIdx) => {
    const p1 = positions[edge.fromIdx]!;
    const p2 = positions[edge.toIdx]!;
    const currLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const stretchRatio = currLen / (edge.restLength || 1);

    const v1 = AVATAR_MESH_VERTICES[edge.fromIdx]!;
    const v2 = AVATAR_MESH_VERTICES[edge.toIdx]!;
    const isOuterShieldEdge = v1.ring === 'outer' && v2.ring === 'outer';
    const isShieldStrutEdge =
      (v1.ring === 'outer' && v2.ring !== 'outer') ||
      (v2.ring === 'outer' && v1.ring !== 'outer');

    if (edge.hemisphere === 'bridge') {
      const showBridge =
        mood === 'thinking' ||
        mood === 'loading' ||
        mood === 'overclock' ||
        mood === 'guarded' ||
        mood === 'disconnected';
      if (!showBridge) return '';
    }

    const isRuptured =
      (mood === 'disconnected' || mood === 'error') &&
      stretchRatio > edge.breakThreshold;

    if (isRuptured) {
      const stubFactor = Math.max(
        0.1,
        0.3 - (stretchRatio - edge.breakThreshold) * 0.18,
      );
      const s1x = r3(p1.x + (p2.x - p1.x) * stubFactor);
      const s1y = r3(p1.y + (p2.y - p1.y) * stubFactor);
      const s2x = r3(p2.x + (p1.x - p2.x) * stubFactor);
      const s2y = r3(p2.y + (p1.y - p2.y) * stubFactor);
      return `<g opacity="0.72">
        <line x1="${p1.x}" y1="${p1.y}" x2="${s1x}" y2="${s1y}" stroke="${spec.axonColor}" stroke-width="0.6" stroke-linecap="round" stroke-dasharray="0.9 0.7" />
        <line x1="${p2.x}" y1="${p2.y}" x2="${s2x}" y2="${s2y}" stroke="${spec.axonColor}" stroke-width="0.6" stroke-linecap="round" stroke-dasharray="0.9 0.7" />
      </g>`;
    }

    const midX = (v1.x + v2.x) * 0.5;
    const midY = (v1.y + v2.y) * 0.5;
    const edgeNormAngle =
      (Math.atan2(midX - 20, -(midY - 20)) + Math.PI) / (2 * Math.PI);
    const isLoadedEdge = 0.68 >= edgeNormAngle;

    const isHighlighted =
      mood === 'overclock' ||
      (mood === 'loading' && isLoadedEdge) ||
      (mood === 'thinking' &&
        (edge.hemisphere === 'left' || edge.hemisphere === 'bridge')) ||
      (mood === 'guarded' && isOuterShieldEdge);

    const strokeWidth = r3(
      mood === 'guarded' && isOuterShieldEdge
        ? 1.25
        : mood === 'guarded' && isShieldStrutEdge
          ? 0.5
          : edge.hemisphere === 'bridge'
            ? mood === 'overclock'
              ? 1.1
              : 0.7
            : isHighlighted
              ? 0.98
              : 0.85,
    );

    const opacity =
      mood === 'sleeping'
        ? 0.58
        : mood === 'guarded' && isShieldStrutEdge
          ? 0.4
          : mood === 'loading' && !isLoadedEdge
            ? 0.36
            : 0.95;

    const dashAttr =
      mood === 'loading' && !isLoadedEdge
        ? ' stroke-dasharray="0.9 1.1"'
        : mood === 'guarded' && isShieldStrutEdge
          ? ' stroke-dasharray="1.0 1.0"'
          : '';

    const packet =
      (mood === 'thinking' && edgeIdx % 6 === 0) ||
      (mood === 'overclock' &&
        (edge.hemisphere === 'bridge' || edgeIdx % 4 === 0))
        ? `<circle cx="${r3((p1.x + p2.x) * 0.5)}" cy="${r3((p1.y + p2.y) * 0.5)}" r="0.58" fill="#FFFFFF" opacity="0.95" />`
        : '';

    return `<g>
      <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${isHighlighted ? spec.nodeColor : `url(#mesh-${uid})`}" stroke-width="${strokeWidth}" stroke-linecap="round"${dashAttr} opacity="${opacity}" />
      ${packet}
    </g>`;
  }).join('');

  // 2. Kinematic Neural Spheres (All 44 Vertices)
  const spheresMarkup = AVATAR_MESH_VERTICES.map((v, idx) => {
    const pos = positions[idx]!;
    const effectiveRadius = r3(v.r * pos.scale);
    const nodeNormAngle =
      (Math.atan2(v.x - 20, -(v.y - 20)) + Math.PI) / (2 * Math.PI);
    const isLoadedNode = 0.68 >= nodeNormAngle;

    const isLit =
      (mood === 'guarded' && v.ring === 'outer') ||
      (v.isPrimarySphere &&
        (mood === 'overclock' ||
          mood === 'disconnected' ||
          mood === 'dizzy' ||
          mood === 'happy' ||
          (mood === 'loading' && isLoadedNode) ||
          (mood === 'thinking' && v.hemisphere === 'left') ||
          (mood === 'error' && idx % 2 === 0) ||
          v.ring === 'inner'));

    return `<g transform="translate(${pos.x}, ${pos.y})">
      <circle r="${effectiveRadius}" fill="${isLit ? spec.nodeColor : `url(#mesh-${uid})`}" />
      ${isLit ? `<circle r="${r3(effectiveRadius * 0.44)}" fill="#FFFFFF" opacity="${mood === 'sleeping' ? 0.5 : 0.92}" />` : ''}
    </g>`;
  }).join('');

  // 3. Dizzy Orbiting Halo Satellites
  const dizzyHaloMarkup =
    mood === 'dizzy'
      ? `<g>
          <ellipse cx="20.6" cy="-1.2" rx="9.5" ry="2.1" fill="none" stroke="${spec.nodeColor}" stroke-width="0.5" stroke-dasharray="1.8 1.4" opacity="0.75" />
          <circle cx="11.2" cy="-1.2" r="0.95" fill="#FFFFFF" stroke="${spec.axonColor}" stroke-width="0.45" />
          <circle cx="25.3" cy="-3.0" r="0.95" fill="#FFFFFF" stroke="${spec.axonColor}" stroke-width="0.45" />
          <circle cx="25.3" cy="0.6" r="0.95" fill="#FFFFFF" stroke="${spec.axonColor}" stroke-width="0.45" />
        </g>`
      : '';

  // 4. Password Privacy Shutter X-Lattice Web
  let shutterWebMarkup = '';
  if (mood === 'password-hidden' || mood === 'password-peek') {
    const p0 = positions[0]!;
    const p1 = positions[1]!;
    const p2 = positions[2]!;
    const p3 = positions[3]!;
    const p22 = positions[22]!;
    const p23 = positions[23]!;
    const p24 = positions[24]!;
    const p25 = positions[25]!;
    shutterWebMarkup = `<g opacity="0.88">
      <line x1="${p0.x}" y1="${p0.y}" x2="${p2.x}" y2="${p2.y}" stroke="${spec.nodeColor}" stroke-width="0.6" stroke-dasharray="1.1 0.7" />
      <line x1="${p1.x}" y1="${p1.y}" x2="${p3.x}" y2="${p3.y}" stroke="${spec.nodeColor}" stroke-width="0.6" stroke-dasharray="1.1 0.7" />
      ${
        mood === 'password-hidden'
          ? `<line x1="${p22.x}" y1="${p22.y}" x2="${p24.x}" y2="${p24.y}" stroke="${spec.nodeColor}" stroke-width="0.6" stroke-dasharray="1.1 0.7" />
             <line x1="${p23.x}" y1="${p23.y}" x2="${p25.x}" y2="${p25.y}" stroke="${spec.nodeColor}" stroke-width="0.6" stroke-dasharray="1.1 0.7" />`
          : ''
      }
    </g>`;
  }

  // 5. Sleeping zZ Tokens
  const sleepZzzMarkup =
    mood === 'sleeping'
      ? `<g fill="${spec.nodeColor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-weight="bold">
          <text x="29.5" y="4.2" font-size="3.8" opacity="0.9">z</text>
          <text x="33.2" y="1.0" font-size="5.0" opacity="0.68">Z</text>
        </g>`
      : '';

  // 6. Expressive ASCII Eyes
  const disconnectEyeSplit = mood === 'disconnected' ? 2.0 : 0;
  const lx = r3(15.3 + spec.lookX - disconnectEyeSplit);
  const ly = r3(20.0 + spec.lookY);
  const rx = r3(24.3 + spec.lookX + disconnectEyeSplit);
  const ry = r3(20.0 + spec.lookY);

  const eyesMarkup =
    spec.eyeKind === 'code'
      ? `<g transform="translate(${spec.lookX}, ${spec.lookY})" fill="${spec.eyeColor}">
          <path d="${LOGY_CODE_PATHS.leftGreater}" />
          <path d="${LOGY_CODE_PATHS.leftUnderscore}" />
          <path d="${LOGY_CODE_PATHS.rightOpenBrace}" />
          <path d="${LOGY_CODE_PATHS.rightSlash}" />
          <path d="${LOGY_CODE_PATHS.rightCloseBrace}" />
        </g>`
      : `<g transform="translate(${lx}, ${ly})">${renderAsciiSocketEye(spec.eyeKind, 'left', spec)}</g>
         <g transform="translate(${rx}, ${ry})">${renderAsciiSocketEye(spec.eyeKind, 'right', spec)}</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-7 -7 54 54" width="512" height="512">
    <defs>
      <linearGradient id="bg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${spec.bgStart}" />
        <stop offset="100%" stop-color="${spec.bgEnd}" />
      </linearGradient>
      <linearGradient id="mesh-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${spec.meshStart}" />
        <stop offset="100%" stop-color="${spec.meshEnd}" />
      </linearGradient>
      <radialGradient id="glow-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${spec.nodeColor}" stop-opacity="0.24" />
        <stop offset="100%" stop-color="${spec.nodeColor}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect x="-7" y="-7" width="54" height="54" fill="url(#bg-${uid})" />
    <circle cx="20" cy="20" r="22" fill="url(#glow-${uid})" />
    ${shieldMarkup}
    ${edgesMarkup}
    ${spheresMarkup}
    ${dizzyHaloMarkup}
    ${shutterWebMarkup}
    ${eyesMarkup}
    ${sleepZzzMarkup}
  </svg>`
    .replace(/\s+/g, ' ')
    .trim();
}

export const AVATAR_SPECS: AvatarSpec[] = [
  // ── 1. IDLE (Native Code >_ {/}) ──
  {
    id: 'logy-classic',
    name: 'Code Architect',
    tagline: 'Idle · Native >_ {/} Core',
    asciiEyes: '>_ {/}',
    badge: 'IDLE · >_ {/}',
    mood: 'idle',
    meshStart: '#818CF8',
    meshEnd: '#4F46E5',
    bgStart: '#090D16',
    bgEnd: '#1E1B4B',
    eyeColor: '#FFFFFF',
    nodeColor: '#A5B4FC',
    axonColor: '#6366F1',
    eyeKind: 'code',
    lookX: 0,
    lookY: 0,
  },
  // ── 2. IDLE (Minimal Pipe |  |) ──
  {
    id: 'logy-grok-noir',
    name: 'Pulse Terminal',
    tagline: 'Idle · Minimal | | Pipe Eyes',
    asciiEyes: '|  |',
    badge: 'IDLE · |  |',
    mood: 'idle',
    meshStart: '#A78BFA',
    meshEnd: '#6D28D9',
    bgStart: '#09090B',
    bgEnd: '#1E1B4B',
    eyeColor: '#F8FAFC',
    nodeColor: '#C4B5FD',
    axonColor: '#8B5CF6',
    eyeKind: 'pipes',
    lookX: 0.35,
    lookY: -0.15,
  },
  // ── 3. THINKING (~  ?) ──
  {
    id: 'logy-thinking',
    name: 'Deep Thought',
    tagline: 'Thinking · 3D Gyro ~ ? Core',
    asciiEyes: '~  ?',
    badge: 'THINKING · ~ ?',
    mood: 'thinking',
    meshStart: '#A78BFA',
    meshEnd: '#4F46E5',
    bgStart: '#0F0A1F',
    bgEnd: '#1E1B4B',
    eyeColor: '#F3E8FF',
    nodeColor: '#DDD6FE',
    axonColor: '#A78BFA',
    eyeKind: 'thinking',
    lookX: 0.2,
    lookY: -0.15,
  },
  // ── 4. DISCONNECTED (!  ×) ──
  {
    id: 'logy-disconnected',
    name: 'Zero-G Drift',
    tagline: 'Disconnected · Severed ! × Links',
    asciiEyes: '!  ×',
    badge: 'OFFLINE · ! ×',
    mood: 'disconnected',
    meshStart: '#F97316',
    meshEnd: '#DC2626',
    bgStart: '#180B08',
    bgEnd: '#3B0D0C',
    eyeColor: '#FFEDD5',
    nodeColor: '#FDBA74',
    axonColor: '#FB923C',
    eyeKind: 'disconnected',
    lookX: 0,
    lookY: 0,
  },
  // ── 5. HAPPY (^  ^) ──
  {
    id: 'logy-crystal-sky',
    name: 'Ship-It Captain',
    tagline: 'Happy · Supernova ^ ^ Carets',
    asciiEyes: '^  ^',
    badge: 'HAPPY · ^ ^',
    mood: 'happy',
    meshStart: '#38BDF8',
    meshEnd: '#2563EB',
    bgStart: '#082F49',
    bgEnd: '#172554',
    eyeColor: '#F0F9FF',
    nodeColor: '#7DD3FC',
    axonColor: '#38BDF8',
    eyeKind: 'carets',
    lookX: 0,
    lookY: -0.1,
  },
  // ── 6. PASSWORD COVER (=  =) ──
  {
    id: 'logy-peach-pill',
    name: 'Privacy Shutter',
    tagline: 'Password Cover · Iris = = Web',
    asciiEyes: '=  =',
    badge: 'COVER · = =',
    mood: 'password-hidden',
    meshStart: '#FB923C',
    meshEnd: '#E11D48',
    bgStart: '#1F1218',
    bgEnd: '#431407',
    eyeColor: '#FFF7ED',
    nodeColor: '#FDBA74',
    axonColor: '#FB923C',
    eyeKind: 'equals',
    lookX: 0,
    lookY: 0,
  },
  // ── 7. PASSWORD PEEK (-  o) ──
  {
    id: 'logy-droplet-iris',
    name: 'Stealth Peek',
    tagline: 'Password Peek · One-Eye - o Scan',
    asciiEyes: '-  o',
    badge: 'PEEK · - o',
    mood: 'password-peek',
    meshStart: '#38BDF8',
    meshEnd: '#475569',
    bgStart: '#09090B',
    bgEnd: '#1E293B',
    eyeColor: '#F8FAFC',
    nodeColor: '#7DD3FC',
    axonColor: '#38BDF8',
    eyeKind: 'peek',
    lookX: 0.3,
    lookY: 0,
  },
  // ── 8. SLEEPING (-  - zZ) ──
  {
    id: 'logy-violet-gem',
    name: 'Night Owl',
    tagline: 'Sleeping · Zero-G - - zZ Drift',
    asciiEyes: '-  -',
    badge: 'SLEEP · - - zZ',
    mood: 'sleeping',
    meshStart: '#C084FC',
    meshEnd: '#7E22CE',
    bgStart: '#140924',
    bgEnd: '#2E1065',
    eyeColor: '#FAF5FF',
    nodeColor: '#E9D5FF',
    axonColor: '#C084FC',
    eyeKind: 'dashes',
    lookX: 0,
    lookY: 0.2,
  },
  // ── 9. GUARDED (>  < Aegis Shield) ──
  {
    id: 'logy-amber-hex',
    name: 'Aegis Guardian',
    tagline: 'Guarded · 360° > < Shield Dome',
    asciiEyes: '>  <',
    badge: 'GUARDED · > <',
    mood: 'guarded',
    meshStart: '#FBBF24',
    meshEnd: '#D97706',
    bgStart: '#1C1917',
    bgEnd: '#451A03',
    eyeColor: '#FEF3C7',
    nodeColor: '#FDE68A',
    axonColor: '#F59E0B',
    eyeKind: 'brackets',
    lookX: 0,
    lookY: 0,
  },
  // ── 10. ERROR (×  × Fault Scatter) ──
  {
    id: 'logy-rose-sprout',
    name: 'Bug Hunter',
    tagline: 'Error · Fault × × Diagnostic',
    asciiEyes: '×  ×',
    badge: 'ERROR · × ×',
    mood: 'error',
    meshStart: '#FB7185',
    meshEnd: '#BE123C',
    bgStart: '#1F0812',
    bgEnd: '#4C0519',
    eyeColor: '#FFE4E6',
    nodeColor: '#FDA4AF',
    axonColor: '#F43F5E',
    eyeKind: 'crosses',
    lookX: 0,
    lookY: 0,
  },
  // ── 11. LOADING (◌  ◌ Node Assembly) ──
  {
    id: 'logy-loading',
    name: 'Synapse Loader',
    tagline: 'Loading · Clockwise ◌ ◌ Snap-In',
    asciiEyes: '◌  ◌',
    badge: 'LOADING · ◌ ◌',
    mood: 'loading',
    meshStart: '#38BDF8',
    meshEnd: '#2563EB',
    bgStart: '#061826',
    bgEnd: '#0F2942',
    eyeColor: '#E0F2FE',
    nodeColor: '#7DD3FC',
    axonColor: '#38BDF8',
    eyeKind: 'loading',
    lookX: 0,
    lookY: 0,
  },
  // ── 12. DIZZY (~  ~ Orbiting Halo) ──
  {
    id: 'logy-pink-delta',
    name: 'Vortex Compiler',
    tagline: 'Dizzy · Orbiting ~ ~ Halo Ring',
    asciiEyes: '~  ~',
    badge: 'DIZZY · ~ ~',
    mood: 'dizzy',
    meshStart: '#F472B6',
    meshEnd: '#9333EA',
    bgStart: '#1F0924',
    bgEnd: '#3B0764',
    eyeColor: '#FDF2F8',
    nodeColor: '#F9A8D4',
    axonColor: '#D946EF',
    eyeKind: 'tildes',
    lookX: 0,
    lookY: 0,
  },
  // ── 13. OVERCLOCK (+  + Split-Core Reactor) ──
  {
    id: 'logy-cube-amber',
    name: 'Overclock 10x',
    tagline: 'Overclock · Plasma + + Reactor',
    asciiEyes: '+  +',
    badge: 'OVERCLOCK · + +',
    mood: 'overclock',
    meshStart: '#34D399',
    meshEnd: '#059669',
    bgStart: '#052E16',
    bgEnd: '#14532D',
    eyeColor: '#DCFCE7',
    nodeColor: '#6EE7B7',
    axonColor: '#10B981',
    eyeKind: 'plus',
    lookX: 0,
    lookY: 0,
  },
  // ── 14. CYBER WINK (>  |) ──
  {
    id: 'logy-synapse-teal',
    name: 'Cyber Wink',
    tagline: 'Classic · Synapse > | Wink',
    asciiEyes: '>  |',
    badge: 'WINK · > |',
    meshStart: '#34D399',
    meshEnd: '#0D9488',
    bgStart: '#042F2E',
    bgEnd: '#064E3B',
    eyeColor: '#ECFDF5',
    nodeColor: '#6EE7B7',
    axonColor: '#14B8A6',
    eyeKind: 'wink',
    lookX: 0.25,
    lookY: 0,
  },
  // ── 15. NODE EXPLORER (o  o) ──
  {
    id: 'logy-cloud-mint',
    name: 'Node Explorer',
    tagline: 'Classic · Curious o o Rings',
    asciiEyes: 'o  o',
    badge: 'EXPLORER · o o',
    meshStart: '#22D3EE',
    meshEnd: '#0284C7',
    bgStart: '#082F49',
    bgEnd: '#0F172A',
    eyeColor: '#E0F2FE',
    nodeColor: '#7DD3FC',
    axonColor: '#06B6D4',
    eyeKind: 'rings',
    lookX: -0.3,
    lookY: -0.15,
  },
];

export const MASCOT_AVATARS: MascotAvatarPreset[] = AVATAR_SPECS.map((spec) => {
  const svg = buildLogoMascotSvg(spec);
  const webpUrl = `/avatars/${spec.id}.webp`;
  return {
    id: spec.id,
    name: spec.name,
    tagline: spec.tagline,
    asciiEyes: spec.asciiEyes,
    badge: spec.badge,
    mood: spec.mood,
    accentColor: spec.meshStart,
    secondaryColor: spec.meshEnd,
    bgColor: spec.bgStart,
    svg,
    webpUrl,
    dataUri: webpUrl,
  };
});

/**
 * Deterministic FNV-1a 32-bit string hash for consistent user-to-mascot assignment.
 */
export function hashStringToIndex(seed: string, modulo: number): number {
  const normalized = seed.trim().toLowerCase() || 'logyxcode-default';
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % modulo;
}

/**
 * Deterministically returns a MascotAvatarPreset for a given user seed (userId, email, or name).
 */
export function getMascotAvatarBySeed(
  seed?: string | null,
): MascotAvatarPreset {
  const idx = hashStringToIndex(
    seed || 'logyxcode-default',
    MASCOT_AVATARS.length,
  );
  return MASCOT_AVATARS[idx] ?? MASCOT_AVATARS[0]!;
}

/**
 * Picks a random MascotAvatarPreset (optionally excluding the currently active preset id/URI).
 */
export function getRandomMascotAvatar(excludeId?: string): MascotAvatarPreset {
  const pool = excludeId
    ? MASCOT_AVATARS.filter(
        (a) => a.id !== excludeId && a.dataUri !== excludeId,
      )
    : MASCOT_AVATARS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? MASCOT_AVATARS[0]!;
}

/**
 * Looks up a MascotAvatarPreset by its id.
 */
export function getMascotAvatarById(
  id?: string | null,
): MascotAvatarPreset | undefined {
  if (!id) return undefined;
  return MASCOT_AVATARS.find((p) => p.id === id);
}

/**
 * Looks up a MascotAvatarPreset by its MascotMood name (e.g. 'guarded', 'disconnected', 'thinking').
 */
export function getMascotAvatarByMood(
  mood?: AvatarMoodPreset | null,
): MascotAvatarPreset | undefined {
  if (!mood) return undefined;
  return MASCOT_AVATARS.find((p) => p.mood === mood);
}

/**
 * Checks whether an image URL / data URI matches one of our curated MascotAvatarPresets.
 */
export function findMascotPresetByUri(
  uri?: string | null,
): MascotAvatarPreset | undefined {
  if (!uri) return undefined;
  return MASCOT_AVATARS.find(
    (p) => p.dataUri === uri || p.webpUrl === uri || p.id === uri,
  );
}

/**
 * Returns true if the given URI matches a curated Logy mascot avatar.
 */
export function isMascotAvatarUri(uri?: string | null): boolean {
  return Boolean(findMascotPresetByUri(uri));
}

/**
 * Resolves the avatar URL to display for any user:
 * - If the user has a valid custom image or mascot WebP URL (excluding the generic shadcn placeholder), use it.
 * - Otherwise, deterministically assign a Logy mascot avatar based on their userId/email/name seed.
 */
export function resolveUserAvatar(
  image?: string | null,
  seed?: string | null,
): string {
  if (
    image &&
    image.trim() !== '' &&
    !image.includes('github.com/shadcn.png')
  ) {
    return image;
  }
  return getMascotAvatarBySeed(seed).dataUri;
}
