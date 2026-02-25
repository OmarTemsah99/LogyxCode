'use client';

import { useQuery } from '@apollo/client/react';
import { DocumentBacklinksDocument } from '@/src/gql/graphql';
import { Network } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function BacklinksPanel({
  documentId,
  onSelectDocument,
}: {
  documentId?: string;
  onSelectDocument: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const { data, loading } = useQuery(DocumentBacklinksDocument, {
    variables: { documentId: documentId || '' },
    skip: !documentId || !isOpen,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!isOpen) return null;

  return (
    <div className="flex flex-col w-64 border-l border-border bg-background h-full overflow-y-auto">
      <div className="p-4 border-b border-border flex items-center gap-2">
        <Network size={16} className="text-muted-foreground" />
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Linked from
        </h3>
      </div>

      <div className="p-2 flex-1">
        {!documentId ? (
          <p className="p-2 text-sm text-muted-foreground italic">
            No document selected.
          </p>
        ) : loading ? (
          <p className="p-2 text-sm text-muted-foreground">Loading...</p>
        ) : data?.documentBacklinks?.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground italic">
            No documents link here yet.
          </p>
        ) : (
          <ul className="space-y-1">
            {data?.documentBacklinks?.map((doc) => (
              <li key={doc.id}>
                <button
                  onClick={() => onSelectDocument(doc.id)}
                  className="w-full text-left px-2 py-1.5 text-sm rounded bg-transparent hover:bg-muted text-foreground transition-colors"
                >
                  📄 {doc.name || 'Untitled'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="p-2 text-xs text-muted-foreground text-center border-t border-border">
        Ctrl + Shift + G to toggle
      </div>
    </div>
  );
}
