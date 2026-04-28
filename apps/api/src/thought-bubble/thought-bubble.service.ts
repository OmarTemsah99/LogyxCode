import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { PrismaService } from '../prisma.service.js';
import { ThoughtBubble } from '@prisma/client';

import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';

@Injectable()
export class ThoughtBubbleService {
  constructor(
    private prisma: PrismaService,
    private thoughtsBoardService: ThoughtsBoardService,
  ) {}

  async createThoughtBubble(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    label?: string,
    thoughtBubbleId?: string,
  ): Promise<ThoughtBubble> {
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.thoughtBubble.create({
      data: {
        thoughtsBoardId,
        positionX,
        positionY,
        label,
        thoughtBubbleId: thoughtBubbleId ?? null,
        width: 600,
        height: 500,
      },
    });
  }

  async updateThoughtBubble(
    id: string,
    actorId?: string,
    label?: string,
    color?: string,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubble> {
    const bubble = await this.prisma.thoughtBubble.findUnique({
      where: { id },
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

    return this.prisma.thoughtBubble.update({
      where: { id },
      data: {
        ...(label !== undefined ? { label } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
    });
  }

  async updateThoughtBubblePosition(
    id: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubble> {
    const bubble = await this.prisma.thoughtBubble.findUnique({
      where: { id },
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

    return this.prisma.thoughtBubble.update({
      where: { id },
      data: {
        positionX,
        positionY,
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
    });
  }

  async updateThoughtBubbleSize(
    id: string,
    width: number,
    height: number,
    actorId?: string,
  ): Promise<ThoughtBubble> {
    const bubble = await this.prisma.thoughtBubble.findUnique({
      where: { id },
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

    return this.prisma.thoughtBubble.update({
      where: { id },
      data: { width, height },
    });
  }

  async deleteThoughtBubble(
    id: string,
    deleteFokeras: boolean,
    actorId?: string,
  ): Promise<boolean> {
    const bubble = await this.prisma.thoughtBubble.findUnique({
      where: { id },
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
      await this.prisma.fokera.updateMany({
        where: { thoughtBubbleId: id },
        data: { thoughtBubbleId: null },
      });
    } else {
      await this.prisma.fokera.deleteMany({
        where: { thoughtBubbleId: id },
      });
    }

    // 2. Handle sub-bubbles
    // We ungroup them by default when parent is deleted
    await this.prisma.thoughtBubble.updateMany({
      where: { thoughtBubbleId: id },
      data: { thoughtBubbleId: null },
    });

    // 3. Delete the bubble
    await this.prisma.thoughtBubble.delete({
      where: { id },
    });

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
      const bubbles = await this.prisma.thoughtBubble.findMany({
        where: { id: { in: ids } },
        select: { thoughtsBoardId: true },
      });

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

    return this.prisma.$transaction(async (tx) => {
      // 1. Handle child fokeras
      if (!deleteFokeras) {
        // Release fokeras by setting thoughtBubbleId to null
        await tx.fokera.updateMany({
          where: { thoughtBubbleId: { in: ids } },
          data: { thoughtBubbleId: null },
        });
      } else {
        await tx.fokera.deleteMany({
          where: { thoughtBubbleId: { in: ids } },
        });
      }

      // 2. Handle sub-bubbles
      // We ungroup them by default when parents are deleted
      await tx.thoughtBubble.updateMany({
        where: { thoughtBubbleId: { in: ids } },
        data: { thoughtBubbleId: null },
      });

      // 3. Delete the bubbles
      await tx.thoughtBubble.deleteMany({
        where: { id: { in: ids } },
      });

      return true;
    });
  }
}
