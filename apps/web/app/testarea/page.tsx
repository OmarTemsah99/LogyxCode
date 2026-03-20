import DocumentsEditorLayout from '@/components/mdEditor/documentsEditorLayout';
import React, { Suspense } from 'react';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{
    projectId?: string;
    folderId?: string;
    documentId?: string;
    splitDocumentId?: string;
    attachmentId?: string;
    splitAttachmentId?: string;
    view?: string;
  }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const params = await searchParams;

  return (
    <Suspense fallback={null}>
      <DocumentsEditorLayout
        projectId={params.projectId}
        folderId={params.folderId}
        documentId={params.documentId}
        splitDocumentId={params.splitDocumentId}
        attachmentId={params.attachmentId}
        splitAttachmentId={params.splitAttachmentId}
      />
    </Suspense>
  );
};

export default Page;
