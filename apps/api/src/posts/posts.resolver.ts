import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { PostsService } from './posts.service.js';
import { Post } from './entities/post.entity.js';
import { CreatePostInput } from './dto/create-post.input.js';
import { UpdatePostInput } from './dto/update-post.input.js';

import { UseGuards } from '@nestjs/common';
import {
  AllowAnonymous,
  AuthGuard,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';

@Resolver(() => Post)
export class PostsResolver {
  constructor(private readonly postsService: PostsService) {}

  @UseGuards(AuthGuard)
  @Mutation(() => Post)
  createPost(
    @Args('createPostInput') createPostInput: CreatePostInput,
    @Session() session: UserSession,
  ) {
    return this.postsService.createPost({
      ...createPostInput,
      authorId: session.user.id,
    });
  }

  @AllowAnonymous()
  @Query(() => [Post], { name: 'posts' })
  findAll() {
    return this.postsService.posts({});
  }

  @AllowAnonymous()
  @Query(() => Post, { name: 'post' })
  findOne(@Args('id', { type: () => Int }) id: number) {
    return this.postsService.post({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Post)
  updatePost(@Args('updatePostInput') updatePostInput: UpdatePostInput) {
    return this.postsService.updatePost({
      where: { id: updatePostInput.id },
      data: updatePostInput,
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Post)
  removePost(@Args('id', { type: () => Int }) id: number) {
    return this.postsService.deletePost({ id });
  }
}
