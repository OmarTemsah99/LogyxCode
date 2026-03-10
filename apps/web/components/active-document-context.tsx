'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

type ActiveDocumentContextType = {
  activeDocumentId: string | null;
  activeDocumentName: string | null;
  setActiveDocumentId: (id: string | null) => void;
  setActiveDocumentName: (name: string | null) => void;
  activeAttachmentId: string | null;
  setActiveAttachmentId: (id: string | null) => void;
};

/**
 * ActiveDocumentProvider manages the state of the currently viewed document,
 * including its identity, name, and any active attachments (e.g., images).
 * This state is shared across the editor and sidebar.
 */
const ActiveDocumentContext = createContext<ActiveDocumentContextType | null>(
  null,
);

export const ActiveDocumentProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [activeDocumentName, setActiveDocumentName] = useState<string | null>(
    null,
  );
  const [activeAttachmentId, setActiveAttachmentId] = useState<string | null>(
    null,
  );
  return (
    <ActiveDocumentContext.Provider
      value={{
        activeDocumentId,
        activeDocumentName,
        setActiveDocumentId,
        setActiveDocumentName,
        activeAttachmentId,
        setActiveAttachmentId,
      }}
    >
      {children}
    </ActiveDocumentContext.Provider>
  );
};

export const useActiveDocument = () => {
  const context = useContext(ActiveDocumentContext);
  if (!context) {
    throw new Error(
      'useActiveDocument must be used within an ActiveDocumentProvider',
    );
  }
  return context;
};
