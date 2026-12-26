/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import DocumentGraphView from './document-graph';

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
let capturedOnEngineTick: (() => void) | null = null;
const mockZoomToFit = jest.fn();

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
    onEngineTick?: () => void;
  }) {
    capturedOnNodeClick = props.onNodeClick;
    capturedNodeLabel = props.nodeLabel;
    capturedNodePointerAreaPaint = props.nodePointerAreaPaint ?? null;
    capturedOnEngineTick = props.onEngineTick ?? null;
    if (props.ref && typeof props.ref === 'object') {
      props.ref.current = {
        d3Force: () => ({ strength: jest.fn(), distance: jest.fn() }),
        zoomToFit: mockZoomToFit,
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
    capturedOnEngineTick = null;
    mockZoomToFit.mockClear();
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
