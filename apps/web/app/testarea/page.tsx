import React from 'react';
import DocumentsEditor from './components/documentsEditor';

interface PageProps {
  searchParams: Promise<{
    projectId?: string;
    folderId?: string;
    documentId?: string;
  }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const params = await searchParams;

  return (
    <div className="w-full h-full">
      <DocumentsEditor
        projectId={params.projectId}
        folderId={params.folderId}
        documentId={params.documentId}
      />
    </div>
  );
};

export default Page;
