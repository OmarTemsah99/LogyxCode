import {
  Resolver,
  Mutation,
  Args,
  ID,
  Float,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { FokeraService } from './fokera.service.js';
import { Fokera } from './entities/fokera.entity.js';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { PrismaService } from '../prisma.service.js';
import { GraphQLJSON } from 'graphql-type-json';

@Resolver(() => Fokera)
export class FokeraResolver {
  constructor(
    private readonly fokeraService: FokeraService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async createFokera(
    @Args('thoughtsBoardId', { type: () => ID }) thoughtsBoardId: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Args('name', { type: () => String, nullable: true }) name?: string,
  ) {
    return this.fokeraService.createFokera(
      thoughtsBoardId,
      positionX,
      positionY,
      name,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraName(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String }) name: string,
  ) {
    return this.fokeraService.updateFokeraName(id, name);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraContent(
    @Args('id', { type: () => ID }) id: string,
    @Args('content', { type: () => GraphQLJSON }) content: any,
  ) {
    return this.fokeraService.updateFokeraContent(id, content);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraPosition(
    @Args('id', { type: () => ID }) id: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
  ) {
    return this.fokeraService.updateFokeraPosition(
      id,
      positionX,
      positionY,
      thoughtBubbleId,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
  ) {
    return this.fokeraService.updateFokeraSize(id, width, height);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraColor(
    @Args('id', { type: () => ID }) id: string,
    @Args('color', { type: () => String, nullable: true }) color?: string,
  ) {
    return this.fokeraService.updateFokeraColor(id, color);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Fokera)
  async assignFokeraToBubble(
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Args('bubbleId', { type: () => ID, nullable: true }) bubbleId?: string,
  ) {
    return this.fokeraService.assignFokeraToBubble(fokeraId, bubbleId);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async deleteFokera(
    @Args('id', { type: () => ID }) id: string,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
  ) {
    return this.fokeraService.deleteFokera(id, boardId, strings);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async deleteFokeras(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
  ) {
    return this.fokeraService.deleteFokeras(ids, boardId, strings);
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(@Parent() fokera: Fokera) {
    return this.prisma.thoughtsBoard.findUnique({
      where: { id: fokera.thoughtsBoardId },
    });
  }

  @ResolveField(() => ThoughtBubble, { nullable: true })
  async thoughtBubble(@Parent() fokera: Fokera) {
    if (!fokera.thoughtBubbleId) return null;
    return this.prisma.thoughtBubble.findUnique({
      where: { id: fokera.thoughtBubbleId },
    });
  }
}
