/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import DocumentGraphView from './document-graph';

let capturedOnNodeClick: ((node: Record<string, unknown>) => void) | null = null;
let capturedNodeLabel: ((node: Record<string, unknown>) => string) | null = null;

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
    graphData: { nodes: Array<Record<string, unknown>> };
    onNodeClick: (node: Record<string, unknown>) => void;
    nodeLabel: (node: Record<string, unknown>) => string;
  }) {
    capturedOnNodeClick = props.onNodeClick;
    capturedNodeLabel = props.nodeLabel;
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
  });
});
