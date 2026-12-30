'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import DocumentsEditorLayout from '@/components/mdEditor/documentsEditorLayout';
import { WhatsNewNotice } from '@/components/WhatsNewNotice';

export function WorkspaceClientPage() {
  const searchParams = useSearchParams();

  return (
    <>
      <WhatsNewNotice />
      <DocumentsEditorLayout
        projectId={searchParams.get('projectId') ?? undefined}
        folderId={searchParams.get('folderId') ?? undefined}
        documentId={searchParams.get('documentId') ?? undefined}
        splitDocumentId={searchParams.get('splitDocumentId') ?? undefined}
        attachmentId={searchParams.get('attachmentId') ?? undefined}
        splitAttachmentId={searchParams.get('splitAttachmentId') ?? undefined}
      />
    </>
  );
}
