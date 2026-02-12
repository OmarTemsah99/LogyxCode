'use client';

import { Post } from '@/src/gql/graphql';
import { GetPostsDocument } from '@/src/gql/graphql';
import { useQuery } from '@apollo/client/react';

const PostsPage = () => {
  const { data, loading, error } = useQuery(GetPostsDocument);
  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  const posts = data?.posts as Post[] | undefined;
  return (
    <div className="flex flex-col gap-4 items-center mt-40">
      <h1>Posts</h1>
      <ul>
        {posts?.map((post: Post) => (
          <li key={post.id}>
            <h2>{post.title}</h2>
            <p>{post.content}</p>
            <p>{post.published ? 'Published' : 'Not Published'}</p>
            <p>Author ID: {post.authorId}</p>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PostsPage;
