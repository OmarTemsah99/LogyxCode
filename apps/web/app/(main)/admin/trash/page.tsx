'use client';

import * as React from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  RotateCcw,
  Trash2,
  Clock,
  Search,
  FileText,
  FolderIcon,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

import {
  GetDeletedDocumentsDocument,
  GetDeletedFoldersDocument,
  GetDeletedProjectsDocument,
  RestoreDocumentDocument,
  RestoreFolderDocument,
  RestoreProjectDocument,
  GetMyProjectsDocument,
  GetMyFoldersDocument,
  GetMyDocumentsDocument,
} from '@/src/gql/graphql';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

// TODO: This page should be admin locked when we start adding roles

interface TrashItem {
  id: string;
  name: string;
  deletedAt: Date | string | null;
  author?: {
    id: string;
    name?: string | null;
    email: string;
  } | null;
}

export default function TrashPage() {
  const [search, setSearch] = React.useState('');

  // Queries
  const { data: docsData, loading: docsLoading } = useQuery(
    GetDeletedDocumentsDocument,
  );
  const { data: foldersData, loading: foldersLoading } = useQuery(
    GetDeletedFoldersDocument,
  );
  const { data: projectsData, loading: projectsLoading } = useQuery(
    GetDeletedProjectsDocument,
  );

  // Mutations
  const [restoreDoc] = useMutation(RestoreDocumentDocument, {
    refetchQueries: [GetDeletedDocumentsDocument, GetMyDocumentsDocument],
  });
  const [restoreFolder] = useMutation(RestoreFolderDocument, {
    refetchQueries: [GetDeletedFoldersDocument, GetMyFoldersDocument],
  });
  const [restoreProject] = useMutation(RestoreProjectDocument, {
    refetchQueries: [GetDeletedProjectsDocument, GetMyProjectsDocument],
  });

  const handleRestore = async (
    id: string,
    name: string,
    type: 'document' | 'folder' | 'project',
  ) => {
    try {
      if (type === 'document') await restoreDoc({ variables: { id } });
      else if (type === 'folder') await restoreFolder({ variables: { id } });
      else if (type === 'project') await restoreProject({ variables: { id } });

      toast.success(`${type} "${name}" restored successfully`);
    } catch (err) {
      console.error('Error restoring item:', err);
      toast.error(`Failed to restore ${type}`);
    }
  };

  const docs = docsData?.deletedDocuments ?? [];
  const folders = foldersData?.deletedFolders ?? [];
  const projects = projectsData?.deletedProjects ?? [];

  const filterItems = (items: TrashItem[]) =>
    items.filter((item) =>
      item.name?.toLowerCase().includes(search.toLowerCase()),
    );

  const renderTable = (
    items: TrashItem[],
    type: 'document' | 'folder' | 'project',
    isLoading: boolean,
  ) => {
    if (isLoading) {
      return (
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      );
    }

    const filtered = filterItems(items);

    if (filtered.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground border-2 border-dashed rounded-lg bg-muted/20">
          <Trash2 className="h-12 w-12 mb-4 opacity-20" />
          <p className="text-lg font-medium">Trash is empty</p>
          <p className="text-sm">
            Items you delete will show up here for 7 days.
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[40%]">Name</TableHead>
              <TableHead>Deleted By</TableHead>
              <TableHead>Deleted Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((item) => (
              <TableRow key={item.id} className="group transition-colors">
                <TableCell className="font-medium">
                  <div className="flex items-center gap-3">
                    {type === 'document' && (
                      <FileText className="h-4 w-4 text-blue-500" />
                    )}
                    {type === 'folder' && (
                      <FolderIcon className="h-4 w-4 text-yellow-500" />
                    )}
                    {type === 'project' && (
                      <LayoutGrid className="h-4 w-4 text-purple-500" />
                    )}
                    <span className="truncate max-w-[200px] sm:max-w-md">
                      {item.name}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-sm">
                      {item.author?.name || 'Unknown'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.author?.email}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {item.deletedAt
                        ? formatDistanceToNow(new Date(item.deletedAt), {
                            addSuffix: true,
                          })
                        : 'N/A'}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hover:bg-primary/10 hover:text-primary transition-colors gap-2"
                    onClick={() => handleRestore(item.id, item.name, type)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span className="hidden sm:inline">Restore</span>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="flex-1 space-y-6 p-8 pt-6 max-w-7xl mx-auto mt-40">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Trash Bin</h2>
          <p className="text-muted-foreground">
            Manage your recently deleted docs, folders, and projects. Items are
            permanently purged after 7 days.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="px-3 py-1 font-medium bg-muted/50"
          >
            Retention: 7 Days
          </Badge>
        </div>
      </div>

      <div className="flex items-center gap-4 py-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search trash..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-10 ring-offset-background transition-colors focus-visible:ring-primary"
          />
        </div>
      </div>

      <Tabs defaultValue="documents" className="space-y-6">
        <TabsList className="bg-muted p-1 rounded-lg">
          <TabsTrigger
            value="documents"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <FileText className="h-4 w-4" />
            Documents
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-[20px] px-1 hover:bg-transparent"
            >
              {docs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="folders"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <FolderIcon className="h-4 w-4" />
            Folders
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-[20px] px-1 hover:bg-transparent"
            >
              {folders.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="projects"
            className="flex items-center gap-2 rounded-md transition-all px-6 py-2"
          >
            <LayoutGrid className="h-4 w-4" />
            Projects
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-[20px] px-1 hover:bg-transparent"
            >
              {projects.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="documents"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(docs, 'document', docsLoading)}
        </TabsContent>
        <TabsContent
          value="folders"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(folders, 'folder', foldersLoading)}
        </TabsContent>
        <TabsContent
          value="projects"
          className="mt-0 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {renderTable(projects, 'project', projectsLoading)}
        </TabsContent>
      </Tabs>
    </div>
  );
}
