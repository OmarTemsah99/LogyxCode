/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import DocumentGraphView, { computeNeighborhood } from './document-graph';

let capturedOnNodeClick: ((node: Record<string, unknown>) => void) | null = null;
let capturedNodeLabel: ((node: Record<string, unknown>) => string) | null = null;
let capturedNodePointerAreaPaint:
  | ((
      node: Record<string, unknown>,
      color: string,
      ctx: CanvasRenderingContext2D,
      globalScale: number,
    ) => void)
  | null = null;
let capturedNodeCanvasObject:
  | ((
      node: Record<string, unknown>,
      ctx: CanvasRenderingContext2D,
      globalScale: number,
    ) => void)
  | null = null;
let capturedOnEngineTick: (() => void) | null = null;
const mockZoomToFit = jest.fn();
const mockCenterAt = jest.fn();
const mockZoom = jest.fn();

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
}));

jest.mock('next-themes', () => ({
  useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark' }),
}));

jest.mock('../workspace-context', () => ({
  useWorkspace: () => ({ workspaceId: 'ws_1' }),
}));

jest.mock('../Loaders/LogyxLoader', () => () => null);
jest.mock('../mascot/LogyMascot', () => ({ LogyMascot: () => null }));
jest.mock('../ui/button', () => ({
  Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
}));
jest.mock('../ui/input', () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));
jest.mock('../ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipContent: () => null,
}));
jest.mock('../../src/gql/graphql', () => ({
  DocumentGraphDocument: {},
}));

jest.mock('next/dynamic', () => () => {
  return function MockForceGraph(props: {
    ref?: React.RefObject<Record<string, unknown>>;
    graphData: { nodes: Array<Record<string, unknown>> };
    onNodeClick: (node: Record<string, unknown>) => void;
    nodeLabel: (node: Record<string, unknown>) => string;
    nodePointerAreaPaint?: (
      node: Record<string, unknown>,
      color: string,
      ctx: CanvasRenderingContext2D,
      globalScale: number,
    ) => void;
    nodeCanvasObject?: (
      node: Record<string, unknown>,
      ctx: CanvasRenderingContext2D,
      globalScale: number,
    ) => void;
    onEngineTick?: () => void;
  }) {
    capturedOnNodeClick = props.onNodeClick;
    capturedNodeLabel = props.nodeLabel;
    capturedNodePointerAreaPaint = props.nodePointerAreaPaint ?? null;
    capturedNodeCanvasObject = props.nodeCanvasObject ?? null;
    capturedOnEngineTick = props.onEngineTick ?? null;
    if (props.ref && typeof props.ref === 'object') {
      props.ref.current = {
        d3Force: () => ({ strength: jest.fn(), distance: jest.fn() }),
        zoomToFit: mockZoomToFit,
        centerAt: mockCenterAt,
        zoom: mockZoom,
      };
    }
    return (
      <div data-testid="mock-force-graph">
        {props.graphData.nodes.map((node) => (
          <button
            key={String(node.id)}
            type="button"
            onClick={() => props.onNodeClick(node)}
          >
            {String(node.name)}
          </button>
        ))}
      </div>
    );
  };
});

class MockResizeObserver {
  observe() {}
  disconnect() {}
}

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const mockedUseQuery = useQuery as unknown as jest.Mock;

describe('DocumentGraphView', () => {
  beforeEach(() => {
    capturedOnNodeClick = null;
    capturedNodeLabel = null;
    capturedNodePointerAreaPaint = null;
    capturedNodeCanvasObject = null;
    capturedOnEngineTick = null;
    mockZoomToFit.mockClear();
    mockCenterAt.mockClear();
    mockZoom.mockClear();
    jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('routes click events for DOCUMENT, TICKET, FOKERA, and BUBBLE nodes with the right IDs', () => {
    mockedUseQuery.mockReturnValue({
      loading: false,
      data: {
        documentGraph: {
          nodes: [
            { id: 'doc_1', name: 'README', linkCount: 2, kind: 'DOCUMENT', elementId: null },
            { id: 'tkt_1', name: 'Fix Sync', linkCount: 1, kind: 'TICKET', elementId: null },
            { id: 'fok_1', name: 'Kernel Card', linkCount: 1, kind: 'FOKERA', elementId: 'el_card_1' },
            { id: 'bbl_1', name: 'Core Bubble', linkCount: 1, kind: 'BUBBLE', elementId: 'el_bbl_1' },
          ],
          edges: [],
        },
      },
    });

    const onSelectDocument = jest.fn();
    const onSelectTicket = jest.fn();
    const onSelectCanvasNode = jest.fn();

    render(
      <DocumentGraphView
        projectId="proj_1"
        onSelectDocument={onSelectDocument}
        onSelectTicket={onSelectTicket}
        onSelectCanvasNode={onSelectCanvasNode}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'README' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fix Sync' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kernel Card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Core Bubble' }));

    expect(onSelectDocument).toHaveBeenCalledWith('doc_1');
    expect(onSelectTicket).toHaveBeenCalledWith('tkt_1');
    expect(onSelectCanvasNode).toHaveBeenNthCalledWith(1, 'el_card_1');
    expect(onSelectCanvasNode).toHaveBeenNthCalledWith(2, 'el_bbl_1');
    expect(capturedOnNodeClick).toBeTruthy();
    expect(
      capturedNodeLabel?.({ kind: 'TICKET', name: 'Fix Sync' }),
    ).toBe('[TICKET] Fix Sync — Click to open');

    capturedOnEngineTick?.();
    expect(mockZoomToFit).toHaveBeenCalledWith(300, 60);

    const mockCtx = {
      fillStyle: '',
      font: '',
      beginPath: jest.fn(),
      arc: jest.fn(),
      fill: jest.fn(),
      measureText: () => ({ width: 40 }),
      fillRect: jest.fn(),
    } as unknown as CanvasRenderingContext2D;
    capturedNodePointerAreaPaint?.(
      { id: 'doc_1', name: 'README', x: 10, y: 20, linkCount: 2 },
      '#123456',
      mockCtx,
      1,
    );
    expect(mockCtx.arc).toHaveBeenCalled();
    expect(mockCtx.fillRect).toHaveBeenCalled();

    const docFilter = screen.getByRole('button', { name: /Documents/ });
    expect(docFilter.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(docFilter);
    expect(docFilter.getAttribute('aria-pressed')).toBe('false');

    const drawCtx = {
      fillStyle: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      globalAlpha: 1,
      save: jest.fn(),
      restore: jest.fn(),
      beginPath: jest.fn(),
      arc: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      quadraticCurveTo: jest.fn(),
      closePath: jest.fn(),
      fill: jest.fn(),
      fillText: jest.fn(),
    } as unknown as CanvasRenderingContext2D;
    capturedNodeCanvasObject?.(
      { id: 'doc_1', name: 'README', x: 10, y: 20, linkCount: 2, kind: 'DOCUMENT' },
      drawCtx,
      0.3,
    );
    expect(drawCtx.fillText).not.toHaveBeenCalled();
    capturedNodeCanvasObject?.(
      { id: 'doc_1', name: 'README', x: 10, y: 20, linkCount: 2, kind: 'DOCUMENT' },
      drawCtx,
      0.525,
    );
    expect(drawCtx.fillText).toHaveBeenCalled();
    expect(drawCtx.fillStyle).toBe('rgba(236, 236, 242, 0.460)');

    // Distinct shapes for TICKET (rounded rect), FOKERA (diamond), BUBBLE (hexagon)
    capturedNodeCanvasObject?.(
      { id: 'tkt_1', name: 'Fix Sync', x: 0, y: 0, linkCount: 1, kind: 'TICKET' },
      drawCtx,
      1,
    );
    expect(drawCtx.quadraticCurveTo).toHaveBeenCalled();
    capturedNodeCanvasObject?.(
      { id: 'fok_1', name: 'Kernel Card', x: 0, y: 0, linkCount: 1, kind: 'FOKERA' },
      drawCtx,
      1,
    );
    capturedNodeCanvasObject?.(
      { id: 'bbl_1', name: 'Core Bubble', x: 0, y: 0, linkCount: 1, kind: 'BUBBLE' },
      drawCtx,
      1,
    );
    expect(drawCtx.moveTo).toHaveBeenCalled();
    expect(drawCtx.lineTo).toHaveBeenCalled();
    expect(drawCtx.closePath).toHaveBeenCalled();
  });

  it('supports graph search focus, center/zoom, depth toggles, and reset', () => {
    mockedUseQuery.mockReturnValue({
      loading: false,
      data: {
        documentGraph: {
          nodes: [
            { id: 'a', name: 'Alpha Doc', linkCount: 1, kind: 'DOCUMENT', elementId: null },
            { id: 'b', name: 'Beta Ticket', linkCount: 2, kind: 'TICKET', elementId: null },
            { id: 'c', name: 'Gamma Fokera', linkCount: 1, kind: 'FOKERA', elementId: 'el_c' },
            { id: 'd', name: 'Delta Bubble', linkCount: 0, kind: 'BUBBLE', elementId: 'el_d' },
          ],
          edges: [
            { sourceId: 'a', targetId: 'b', relation: 'DOC_TO_TICKET' },
            { sourceId: 'b', targetId: 'c', relation: 'TICKET_TO_FOKERA' },
          ],
        },
      },
    });

    render(
      <DocumentGraphView
        projectId="proj_1"
        onSelectDocument={jest.fn()}
      />,
    );

    const searchInput = screen.getByRole('textbox', { name: 'Search graph nodes' });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });

    const matchOption = screen.getByRole('option', { name: /Alpha Doc/ });
    fireEvent.mouseDown(matchOption);

    expect(mockCenterAt).toHaveBeenCalled();
    expect(mockZoom).toHaveBeenCalledWith(2.2, 450);

    const allDepthBtn = screen.getByRole('button', { name: 'All' });
    const oneHopBtn = screen.getByRole('button', { name: '1-hop' });
    const twoHopBtn = screen.getByRole('button', { name: '2-hop' });

    expect(allDepthBtn.getAttribute('aria-pressed')).toBe('true');
    expect(oneHopBtn.getAttribute('aria-pressed')).toBe('false');
    expect(twoHopBtn.getAttribute('aria-pressed')).toBe('false');

    // 1-hop around Alpha Doc keeps Alpha + Beta only
    fireEvent.click(oneHopBtn);
    expect(oneHopBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Alpha Doc' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Beta Ticket' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Gamma Fokera' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delta Bubble' })).toBeNull();

    // 2-hop around Alpha Doc includes Gamma Fokera, still excludes disconnected Delta Bubble
    fireEvent.click(twoHopBtn);
    expect(twoHopBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Gamma Fokera' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delta Bubble' })).toBeNull();

    // Clear resets search, focus, and depth back to All
    fireEvent.click(screen.getByRole('button', { name: 'Clear focused node' }));
    expect(allDepthBtn.getAttribute('aria-pressed')).toBe('true');
    expect((searchInput as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Delta Bubble' })).toBeTruthy();

    // Focus via Enter key
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Beta' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect((searchInput as HTMLInputElement).value).toBe('Beta Ticket');
  });

  it('computes 1-hop, 2-hop, and disconnected neighborhoods', () => {
    const edges = [
      { sourceId: 'a', targetId: 'b' },
      { sourceId: 'b', targetId: 'c' },
      { sourceId: 'c', targetId: 'd' },
      { sourceId: 'x', targetId: 'y' },
    ];

    const oneHop = computeNeighborhood(edges, 'a', 1);
    expect(Array.from(oneHop).sort()).toEqual(['a', 'b']);

    const twoHop = computeNeighborhood(edges, 'a', 2);
    expect(Array.from(twoHop).sort()).toEqual(['a', 'b', 'c']);

    // Reverse direction (undirected BFS)
    const reverseTwoHop = computeNeighborhood(edges, 'd', 2);
    expect(Array.from(reverseTwoHop).sort()).toEqual(['b', 'c', 'd']);

    const disconnected = computeNeighborhood(edges, 'isolated', 2);
    expect(Array.from(disconnected)).toEqual(['isolated']);
  });

  it('renders an error fallback with Retry button when the graph query fails', () => {
    const refetch = jest.fn();
    mockedUseQuery.mockReturnValue({
      loading: false,
      error: new Error('Network unavailable'),
      data: undefined,
      refetch,
    });

    render(
      <DocumentGraphView
        projectId="proj_1"
        onSelectDocument={jest.fn()}
      />,
    );

    expect(
      screen.getByText('Unable to Load Knowledge Graph'),
    ).toBeTruthy();
    expect(screen.getByText('Network unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
