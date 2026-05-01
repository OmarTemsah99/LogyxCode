import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { PrismaService } from '../prisma.service.js';
import { Fokera } from '@prisma/client';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { NotificationService } from '../notifications/notifications.service.js';

@Injectable()
export class FokeraService {
  constructor(
    private prisma: PrismaService,
    private thoughtsBoardService: ThoughtsBoardService,
    private notificationService: NotificationService,
  ) {}

  async fokeras(params: {
    where?: import('@prisma/client').Prisma.FokeraWhereInput;
    orderBy?: import('@prisma/client').Prisma.FokeraOrderByWithRelationInput;
    select?: any;
  }): Promise<Fokera[]> {
    const { where, orderBy, select } = params;
    return this.prisma.fokera.findMany({
      where,
      orderBy,
      ...(select ? { select } : {}),
    }) as any;
  }

  async createFokera(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    name?: string,
  ): Promise<Fokera> {
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.fokera.create({
      data: {
        thoughtsBoardId,
        positionX,
        positionY,
        name,
        width: 400,
        height: 300,
      },
    });
  }

  async updateFokeraContent(
    id: string,
    content: any,
    actorId?: string,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    const fokera = await this.prisma.fokera.update({
      where: { id },
      data: { content },
    });

    if (actorId) {
      await this.notifyBoardChange(fokera, actorId);
    }

    return fokera;
  }

  async updateFokeraName(
    id: string,
    name: string,
    actorId?: string,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    const fokera = await this.prisma.fokera.update({
      where: { id },
      data: { name },
    });

    if (actorId) {
      await this.notifyBoardChange(fokera, actorId);
    }

    return fokera;
  }

  async updateFokeraPosition(
    id: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    thoughtBubbleId?: string | null,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.fokera.update({
      where: { id },
      data: {
        positionX,
        positionY,
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
    });
  }

  async updateFokeraSize(
    id: string,
    width: number,
    height: number,
    actorId?: string,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.fokera.update({
      where: { id },
      data: { width, height },
    });
  }

  async updateFokeraColor(
    id: string,
    color?: string,
    actorId?: string,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.fokera.update({
      where: { id },
      data: { color: color ?? null },
    });
  }

  async assignFokeraToBubble(
    id: string,
    actorId?: string,
    thoughtBubbleId?: string,
  ): Promise<Fokera> {
    const focus = await this.prisma.fokera.findUnique({ where: { id } });
    if (!focus)
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        focus.thoughtsBoardId,
        actorId,
      );
    }

    return this.prisma.fokera.update({
      where: { id },
      data: { thoughtBubbleId: thoughtBubbleId ?? null },
    });
  }

  async deleteFokera(
    id: string,
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
  ): Promise<boolean> {
    const fokera = await this.prisma.fokera.findUnique({ where: { id } });
    if (!fokera) {
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        fokera.thoughtsBoardId,
        actorId,
      );
    }

    if (fokera.thoughtsBoardId !== boardId) {
      throw new GraphQLError('Fokera does not belong to the specified board', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Delete the fokera
      await tx.fokera.delete({ where: { id } });

      // 2. Update the board strings
      await tx.thoughtsBoard.update({
        where: { id: boardId },
        data: { strings: strings as any },
      });

      return true;
    });
  }

  async deleteFokeras(
    ids: string[],
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
  ): Promise<boolean> {
    const fokeras = await this.prisma.fokera.findMany({
      where: { id: { in: ids } },
    });

    if (fokeras.length !== ids.length) {
      throw new GraphQLError('One or more Fokeras not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    if (actorId) {
      const uniqueBoardIds = [
        ...new Set(fokeras.map((f) => f.thoughtsBoardId)),
      ];
      for (const bId of uniqueBoardIds) {
        await this.thoughtsBoardService.checkEditPermission(bId, actorId);
      }
    }

    const invalidFokeras = fokeras.filter((f) => f.thoughtsBoardId !== boardId);
    if (invalidFokeras.length > 0) {
      throw new GraphQLError(
        'One or more Fokeras do not belong to the specified board',
        {
          extensions: { code: 'FORBIDDEN' },
        },
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Delete multiple fokeras
      await tx.fokera.deleteMany({
        where: { id: { in: ids } },
      });

      // 2. Update the board strings
      await tx.thoughtsBoard.update({
        where: { id: boardId },
        data: { strings: strings as any },
      });

      return true;
    });
  }

  private async notifyBoardChange(fokera: Fokera, actorId: string) {
    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { id: fokera.thoughtsBoardId },
      select: {
        projectId: true,
        project: { select: { organizationId: true } },
      },
    });

    if (board?.projectId && board.project) {
      const members = await this.prisma.member.findMany({
        where: { organizationId: board.project.organizationId },
        select: { userId: true },
      });

      const recipientIds: string[] = [];
      for (const m of members) {
        if (m.userId !== actorId) {
          recipientIds.push(m.userId);
        }
      }

      await this.notificationService.createNotifications(
        {
          actorId,
          type: 'FOKERA_UPDATED',
          projectId: board.projectId,
          boardId: fokera.thoughtsBoardId,
          action: 'updated',
          message: `updated ${fokera.name || 'a node'} in team thoughts`,
          metadata: { fokeraName: fokera.name },
        },
        recipientIds,
      );
    }
  }
}
