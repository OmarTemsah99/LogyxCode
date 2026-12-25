import React, { Suspense } from 'react';
import { WorkspaceClientPage } from './workspace-client';

const Page = () => {
  return (
    <Suspense fallback={null}>
      <WorkspaceClientPage />
    </Suspense>
  );
};

export default Page;
