import DocumentsEditorLayout from '@/components/mdEditor/documentsEditorLayout';
import React from 'react';

interface PageProps {
  searchParams: Promise<{
    projectId?: string;
    folderId?: string;
    documentId?: string;
    splitDocumentId?: string;
  }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const params = await searchParams;

  return (
    <DocumentsEditorLayout
      projectId={params.projectId}
      folderId={params.folderId}
      documentId={params.documentId}
      splitDocumentId={params.splitDocumentId}
    />
  );
};

export default Page;
