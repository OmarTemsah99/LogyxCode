import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type ThoughtBubbleRecord = Scalars<Models.public_ThoughtBubble>;

@Injectable()
export class ThoughtBubbleService {
  constructor(
    private prisma8: Prisma8Service,
    private thoughtsBoardService: ThoughtsBoardService,
  ) {}

  async createThoughtBubble(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    label?: string,
    thoughtBubbleId?: string,
  ): Promise<ThoughtBubbleRecord> {
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        thoughtsBoardId,
        actorId,
      );
    }

    return (this.prisma8.orm.public.ThoughtBubble as any).create({
      thoughtsBoardId,
      positionX,
      positionY,
      label: label ?? null,
      thoughtBubbleId: thoughtBubbleId ?? null,
      width: 600,
      height: 500,
    });
  }

  async updateThoughtBubble(
    id: string,
    actorId?: string,
    label?: string,
    color?: string,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubbleRecord> {
    const bubble = await this.prisma8.orm.public.ThoughtBubble.first({
      id,
    });
    if (!bubble)
      throw new GraphQLError('Bubble not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        bubble.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma8.orm.public.ThoughtBubble.where({ id }).updateFirst({
      ...(label !== undefined ? { label } : {}),
      ...(color !== undefined ? { color } : {}),
      ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
    });
  }

  async updateThoughtBubblePosition(
    id: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubbleRecord> {
    const bubble = await this.prisma8.orm.public.ThoughtBubble.first({
      id,
    });
    if (!bubble)
      throw new GraphQLError('Bubble not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        bubble.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma8.orm.public.ThoughtBubble.where({ id }).updateFirst({
      positionX,
      positionY,
      ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
    });
  }

  async updateThoughtBubbleSize(
    id: string,
    width: number,
    height: number,
    actorId?: string,
  ): Promise<ThoughtBubbleRecord> {
    const bubble = await this.prisma8.orm.public.ThoughtBubble.first({
      id,
    });
    if (!bubble)
      throw new GraphQLError('Bubble not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        bubble.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma8.orm.public.ThoughtBubble.where({ id }).updateFirst({
      width,
      height,
    });
  }

  async deleteThoughtBubble(
    id: string,
    deleteFokeras: boolean,
    actorId?: string,
  ): Promise<boolean> {
    const bubble = await this.prisma8.orm.public.ThoughtBubble.first({
      id,
    });
    if (!bubble)
      throw new GraphQLError('Bubble not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        bubble.thoughtsBoardId,
        actorId,
      );
    }

    // 1. Handle child fokeras
    if (!deleteFokeras) {
      // Release fokeras by setting thoughtBubbleId to null
      await this.prisma8.orm.public.Fokera.where({ thoughtBubbleId: id }).updateAll({
        thoughtBubbleId: null,
      });
    } else {
      await this.prisma8.orm.public.Fokera.where({ thoughtBubbleId: id }).deleteAll();
    }

    // 2. Handle sub-bubbles
    // We ungroup them by default when parent is deleted
    await this.prisma8.orm.public.ThoughtBubble.where({
      thoughtBubbleId: id,
    }).updateAll({ thoughtBubbleId: null });

    // 3. Delete the bubble
    await this.prisma8.orm.public.ThoughtBubble.where({ id }).deleteFirst();

    return true;
  }

  async deleteThoughtBubbles(
    ids: string[],
    deleteFokeras: boolean,
    actorId?: string,
  ): Promise<boolean> {
    if (ids.length === 0) return true;

    if (actorId) {
      // SECURITY: Find all unique boards affected by the bubbles
      const bubbles = await this.prisma8.orm.public.ThoughtBubble.where(
        (b: any) => b.id.in(ids),
      ).all();

      const uniqueBoardIds = Array.from(
        new Set(bubbles.map((b) => b.thoughtsBoardId)),
      );

      // Enforce permissions on all affected boards
      await Promise.all(
        uniqueBoardIds.map((boardId) =>
          this.thoughtsBoardService.checkEditPermission(boardId, actorId),
        ),
      );
    }

    return (this.prisma8 as any).transaction(async (tx: any) => {
      // 1. Handle child fokeras
      if (!deleteFokeras) {
        // Release fokeras by setting thoughtBubbleId to null
        await tx.orm.public.Fokera.where((f: any) =>
          f.thoughtBubbleId.in(ids),
        ).updateAll({ thoughtBubbleId: null });
      } else {
        await tx.orm.public.Fokera.where((f: any) =>
          f.thoughtBubbleId.in(ids),
        ).deleteAll();
      }

      // 2. Handle sub-bubbles
      // We ungroup them by default when parents are deleted
      await tx.orm.public.ThoughtBubble.where((b: any) =>
        b.thoughtBubbleId.in(ids),
      ).updateAll({ thoughtBubbleId: null });

      // 3. Delete the bubbles
      await tx.orm.public.ThoughtBubble.where((b: any) =>
        b.id.in(ids),
      ).deleteAll();

      return true;
    });
  }
}
