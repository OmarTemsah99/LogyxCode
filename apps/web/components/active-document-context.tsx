'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

type ActiveDocumentContextType = {
  activeDocumentId: string | null;
  setActiveDocumentId: (id: string | null) => void;
};

const ActiveDocumentContext = createContext<ActiveDocumentContextType | null>(
  null,
);

export const ActiveDocumentProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  return (
    <ActiveDocumentContext.Provider
      value={{ activeDocumentId, setActiveDocumentId }}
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
