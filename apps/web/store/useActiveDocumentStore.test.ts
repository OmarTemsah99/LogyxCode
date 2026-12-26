import {
  useActiveDocumentStore,
  type DocumentHeading,
} from './useActiveDocumentStore';

describe('useActiveDocumentStore', () => {
  beforeEach(() => {
    useActiveDocumentStore.setState({
      activeDocumentId: null,
      activeDocumentName: null,
      activeDocumentProjectId: null,
      activeDocumentHeadings: [],
      activeAttachmentId: null,
      activeSlot: 'main',
    });
  });

  it('should have correct initial state', () => {
    const state = useActiveDocumentStore.getState();
    expect(state.activeDocumentId).toBeNull();
    expect(state.activeDocumentName).toBeNull();
    expect(state.activeDocumentProjectId).toBeNull();
    expect(state.activeDocumentHeadings).toEqual([]);
    expect(state.activeAttachmentId).toBeNull();
    expect(state.activeSlot).toBe('main');
  });

  it('should set and clear active document id', () => {
    useActiveDocumentStore.getState().setActiveDocumentId('doc-123');
    expect(useActiveDocumentStore.getState().activeDocumentId).toBe('doc-123');

    useActiveDocumentStore.getState().setActiveDocumentId(null);
    expect(useActiveDocumentStore.getState().activeDocumentId).toBeNull();
  });

  it('should set and clear active document name', () => {
    useActiveDocumentStore.getState().setActiveDocumentName('Architecture Plan');
    expect(useActiveDocumentStore.getState().activeDocumentName).toBe('Architecture Plan');

    useActiveDocumentStore.getState().setActiveDocumentName(null);
    expect(useActiveDocumentStore.getState().activeDocumentName).toBeNull();
  });

  it('should set and clear active document project id', () => {
    useActiveDocumentStore.getState().setActiveDocumentProjectId('proj-42');
    expect(useActiveDocumentStore.getState().activeDocumentProjectId).toBe(
      'proj-42',
    );

    useActiveDocumentStore.getState().setActiveDocumentProjectId(null);
    expect(useActiveDocumentStore.getState().activeDocumentProjectId).toBeNull();
  });

  it('should set and clear active document headings', () => {
    const headings: DocumentHeading[] = [
      { id: 'h-1', text: 'Overview', level: 1 },
      { id: 'h-2', text: 'Data Model', level: 2 },
      { id: 'h-3', text: 'Indexes', level: 3 },
    ];
    useActiveDocumentStore.getState().setActiveDocumentHeadings(headings);
    expect(useActiveDocumentStore.getState().activeDocumentHeadings).toEqual(
      headings,
    );

    useActiveDocumentStore.getState().setActiveDocumentHeadings([]);
    expect(useActiveDocumentStore.getState().activeDocumentHeadings).toEqual([]);
  });

  it('should set and clear active attachment id', () => {
    useActiveDocumentStore.getState().setActiveAttachmentId('att-456');
    expect(useActiveDocumentStore.getState().activeAttachmentId).toBe('att-456');

    useActiveDocumentStore.getState().setActiveAttachmentId(null);
    expect(useActiveDocumentStore.getState().activeAttachmentId).toBeNull();
  });

  it('should toggle activeSlot between main and split', () => {
    useActiveDocumentStore.getState().setActiveSlot('split');
    expect(useActiveDocumentStore.getState().activeSlot).toBe('split');

    useActiveDocumentStore.getState().setActiveSlot('main');
    expect(useActiveDocumentStore.getState().activeSlot).toBe('main');
  });

  it('should set active document, name, and slot atomically with setActiveDocument', () => {
    useActiveDocumentStore.getState().setActiveDocument('doc-999', 'RFC-101', 'split');
    const state = useActiveDocumentStore.getState();
    expect(state.activeDocumentId).toBe('doc-999');
    expect(state.activeDocumentName).toBe('RFC-101');
    expect(state.activeSlot).toBe('split');

    // Clear via setActiveDocument
    useActiveDocumentStore.getState().setActiveDocument(null, null, 'main');
    const resetState = useActiveDocumentStore.getState();
    expect(resetState.activeDocumentId).toBeNull();
    expect(resetState.activeDocumentName).toBeNull();
    expect(resetState.activeSlot).toBe('main');
  });
});
