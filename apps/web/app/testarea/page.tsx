import DocumentsEditor from '@/components/mdEditor/documentsEditor';
import React from 'react';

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
    <div className="w-full h-full flex flex-col min-h-0">
      <DocumentsEditor
        projectId={params.projectId}
        folderId={params.folderId}
        documentId={params.documentId}
      />
    </div>
  );
};

export default Page;
