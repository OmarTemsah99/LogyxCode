import { act, renderHook } from '@testing-library/react';
import { usePresence } from './usePresence';

let mockSessionUserId = 'local_owner';
let mockWorkspaceMode: {
  isDesktop: boolean;
  isRemoteLinked: boolean;
  isCollaborative: boolean;
  isLoading: boolean;
  serverUrl: string | null;
  cloudWorkspaceId: string | null;
  cloudUserId: string | null;
} = {
  isDesktop: true,
  isRemoteLinked: true,
  isCollaborative: true,
  isLoading: false,
  serverUrl: 'https://api.logyxcode.dev',
  cloudWorkspaceId: 'ws_cloud_1',
  cloudUserId: 'cloud_omar_1',
};

let onPresenceData: ((payload: { data: { data?: { presenceChanged?: Record<string, unknown> } } }) => void) | undefined;
const mockUpdatePresence = jest.fn().mockResolvedValue({ data: {} });
const mockRemovePresence = jest.fn().mockResolvedValue({ data: {} });

jest.mock('../lib/auth-client', () => ({
  useSession: () => ({
    data: {
      user: {
        id: mockSessionUserId,
        name: 'Omar Temsah',
        email: 'omar@logyxcode.dev',
      },
    },
  }),
}));

jest.mock('./use-workspace-mode', () => ({
  useWorkspaceMode: () => mockWorkspaceMode,
}));

jest.mock('../store/useActiveDocumentStore', () => ({
  useActiveDocumentStore: (selector: (s: { activeDocumentId: string | null }) => unknown) =>
    selector({ activeDocumentId: 'doc_1' }),
}));

jest.mock('@apollo/client/react', () => ({
  useMutation: (doc: { definitions?: Array<{ name?: { value?: string } }> }) => {
    const opName = doc?.definitions?.[0]?.name?.value;
    if (opName === 'RemovePresence') return [mockRemovePresence];
    return [mockUpdatePresence];
  },
  useSubscription: (
    _doc: unknown,
    opts: { onData?: typeof onPresenceData; skip?: boolean },
  ) => {
    if (!opts?.skip && opts?.onData) {
      onPresenceData = opts.onData;
    }
  },
}));

describe('usePresence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    onPresenceData = undefined;
    mockSessionUserId = 'local_owner';
    mockWorkspaceMode = {
      isDesktop: true,
      isRemoteLinked: true,
      isCollaborative: true,
      isLoading: false,
      serverUrl: 'https://api.logyxcode.dev',
      cloudWorkspaceId: 'ws_cloud_1',
      cloudUserId: 'cloud_omar_1',
    };
  });

  it('never marks a document as locked by other when lockedBy matches desktop cloudUserId', () => {
    const { result } = renderHook(() => usePresence('doc_1'));

    act(() => {
      onPresenceData?.({
        data: {
          data: {
            presenceChanged: {
              lockedBy: 'cloud_omar_1',
              lockedByName: 'Omar Temsah',
              activeUsers: [
                { userId: 'cloud_omar_1', blockId: '', name: 'Omar Temsah' },
              ],
              locks: [
                { blockId: '', userId: 'cloud_omar_1', name: 'Omar Temsah' },
              ],
            },
          },
        },
      });
    });

    expect(result.current.isLockedByOther).toBe(false);
    expect(result.current.remoteUsers).toHaveLength(0);
    expect(result.current.getBlockLock('')).toEqual({
      lockedBy: null,
      lockedByName: null,
    });
  });

  it('marks document as locked by other when lockedBy belongs to a different user', () => {
    const { result } = renderHook(() => usePresence('doc_1'));

    act(() => {
      onPresenceData?.({
        data: {
          data: {
            presenceChanged: {
              lockedBy: 'cloud_teammate_2',
              lockedByName: 'Cross',
              activeUsers: [
                { userId: 'cloud_teammate_2', blockId: '', name: 'Cross' },
              ],
              locks: [
                { blockId: '', userId: 'cloud_teammate_2', name: 'Cross' },
              ],
            },
          },
        },
      });
    });

    expect(result.current.isLockedByOther).toBe(true);
    expect(result.current.lockedByName).toBe('Cross');
    expect(result.current.remoteUsers).toHaveLength(1);
  });

  it('suppresses isLockedByOther while desktop workspace mode identity is still loading', () => {
    mockWorkspaceMode = { ...mockWorkspaceMode, isLoading: true, cloudUserId: null };
    const { result } = renderHook(() => usePresence('doc_1'));
    expect(result.current.isLockedByOther).toBe(false);
  });
});
