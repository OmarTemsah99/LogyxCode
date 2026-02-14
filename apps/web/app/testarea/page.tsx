import React from 'react';
import PostsPage from './components/postsPage';
import DocumentsEditor from './components/documentsEditor';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const page = () => {
  return (
    <Tabs defaultValue="posts" className="w-full mt-20">
      <div className="px-4 py-4 border-b">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="posts">Posts</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="posts">
        <PostsPage />
      </TabsContent>
      <TabsContent value="documents">
        <DocumentsEditor />
      </TabsContent>
    </Tabs>
  );
};

export default page;
