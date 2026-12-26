import { create } from 'zustand';

export interface DocumentHeading {
  id: string;
  text: string;
  level: 1 | 2 | 3;
}

interface ActiveDocumentState {
  activeDocumentId: string | null;
  activeDocumentName: string | null;
  activeDocumentProjectId: string | null;
  activeDocumentHeadings: DocumentHeading[];
  activeAttachmentId: string | null;
  activeSlot: 'main' | 'split';
  setActiveDocumentId: (id: string | null) => void;
  setActiveDocumentName: (name: string | null) => void;
  setActiveDocumentProjectId: (projectId: string | null) => void;
  setActiveDocumentHeadings: (headings: DocumentHeading[]) => void;
  setActiveAttachmentId: (id: string | null) => void;
  setActiveSlot: (slot: 'main' | 'split') => void;
  /** Sets the active document and its slot in one call */
  setActiveDocument: (
    id: string | null,
    name: string | null,
    slot: 'main' | 'split',
  ) => void;
}

export const useActiveDocumentStore = create<ActiveDocumentState>((set) => ({
  activeDocumentId: null,
  activeDocumentName: null,
  activeDocumentProjectId: null,
  activeDocumentHeadings: [],
  activeAttachmentId: null,
  activeSlot: 'main',

  setActiveDocumentId: (id) => set({ activeDocumentId: id }),
  setActiveDocumentName: (name) => set({ activeDocumentName: name }),
  setActiveDocumentProjectId: (projectId) =>
    set({ activeDocumentProjectId: projectId }),
  setActiveDocumentHeadings: (headings) =>
    set({ activeDocumentHeadings: headings }),
  setActiveAttachmentId: (id) => set({ activeAttachmentId: id }),
  setActiveSlot: (slot) => set({ activeSlot: slot }),

  setActiveDocument: (id, name, slot) =>
    set({
      activeDocumentId: id,
      activeDocumentName: name,
      activeSlot: slot,
    }),
}));
