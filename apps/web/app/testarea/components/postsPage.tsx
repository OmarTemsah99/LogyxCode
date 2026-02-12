'use client';

import { useState } from 'react';
import {
  Post,
  UpdatePostDocument,
  CreatePostDocument,
  DeletePostDocument,
  GetPostsDocument,
} from '@/src/gql/graphql';
import { useQuery, useMutation } from '@apollo/client/react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Trash2, Edit, Plus } from 'lucide-react';

const PostsPage = () => {
  const { data, loading, error } = useQuery(GetPostsDocument);
  const [createPost] = useMutation(CreatePostDocument, {
    refetchQueries: [{ query: GetPostsDocument }],
  });
  const [updatePost] = useMutation(UpdatePostDocument, {
    refetchQueries: [{ query: GetPostsDocument }],
  });
  const [deletePost] = useMutation(DeletePostDocument, {
    refetchQueries: [{ query: GetPostsDocument }],
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isUpdateOpen, setIsUpdateOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);

  const [newPost, setNewPost] = useState({ title: '', content: '' });

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  const handleCreate = async () => {
    try {
      await createPost({
        variables: {
          createPostInput: {
            title: newPost.title,
            content: newPost.content,
            published: true,
          },
        },
      });
      setIsCreateOpen(false);
      setNewPost({ title: '', content: '' });
    } catch (err) {
      console.error('Error creating post:', err);
    }
  };

  const handleUpdate = async () => {
    if (!selectedPost) return;
    try {
      await updatePost({
        variables: {
          updatePostInput: {
            id: selectedPost.id,
            title: selectedPost.title,
            content: selectedPost.content,
          },
        },
      });
      setIsUpdateOpen(false);
      setSelectedPost(null);
    } catch (err) {
      console.error('Error updating post:', err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this post?')) return;
    try {
      await deletePost({
        variables: { id },
      });
    } catch (err) {
      console.error('Error deleting post:', err);
    }
  };

  const posts = data?.posts as Post[] | undefined;

  return (
    <div className="flex flex-col gap-8 items-center mt-20 px-4">
      <div className="flex justify-between items-center w-full max-w-4xl">
        <h1 className="text-4xl font-bold tracking-tight">Posts Explorer</h1>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="size-4" />
              Create Post
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Post</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Title</label>
                <Input
                  placeholder="Post title"
                  value={newPost.title}
                  onChange={(e) =>
                    setNewPost({ ...newPost, title: e.target.value })
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Content</label>
                <Textarea
                  placeholder="What's on your mind?"
                  value={newPost.content || ''}
                  onChange={(e) =>
                    setNewPost({ ...newPost, content: e.target.value })
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreate} disabled={!newPost.title}>
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-6xl">
        {posts?.map((post: Post) => (
          <Card
            key={post.id}
            className="flex flex-col overflow-hidden transition-all hover:shadow-md"
          >
            <CardHeader>
              <CardTitle className="line-clamp-1">{post.title}</CardTitle>
            </CardHeader>
            <CardContent className="flex-1">
              <p className="text-muted-foreground text-sm line-clamp-3">
                {post.content || (
                  <span className="italic">No content provided</span>
                )}
              </p>
              <div className="mt-4 flex items-center gap-2">
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${post.published ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}
                >
                  {post.published ? 'Published' : 'Draft'}
                </span>
                <span className="text-[10px] text-muted-foreground uppercase">
                  ID: {post.id}
                </span>
              </div>
            </CardContent>
            <CardFooter className="bg-muted/30 border-t flex justify-end gap-2 p-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSelectedPost({ ...post });
                  setIsUpdateOpen(true);
                }}
                className="size-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
              >
                <Edit className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleDelete(post.id)}
                className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="size-4" />
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>

      {/* Update Dialog */}
      <Dialog open={isUpdateOpen} onOpenChange={setIsUpdateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Post</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                placeholder="Post title"
                value={selectedPost?.title || ''}
                onChange={(e) =>
                  selectedPost &&
                  setSelectedPost({ ...selectedPost, title: e.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">Content</label>
              <Textarea
                placeholder="Content"
                value={selectedPost?.content || ''}
                onChange={(e) =>
                  selectedPost &&
                  setSelectedPost({ ...selectedPost, content: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUpdateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleUpdate} disabled={!selectedPost?.title}>
              Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PostsPage;
