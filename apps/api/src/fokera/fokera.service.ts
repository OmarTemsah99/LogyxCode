import { Injectable } from '@nestjs/common';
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
  }): Promise<Fokera[]> {
    const { where, orderBy } = params;
    return this.prisma.fokera.findMany({
      where,
      orderBy,
    });
  }

  async createFokera(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    name?: string,
  ): Promise<Fokera> {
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
    thoughtBubbleId?: string | null,
  ): Promise<Fokera> {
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
  ): Promise<Fokera> {
    return this.prisma.fokera.update({
      where: { id },
      data: { width, height },
    });
  }

  async updateFokeraColor(id: string, color?: string): Promise<Fokera> {
    return this.prisma.fokera.update({
      where: { id },
      data: { color: color ?? null },
    });
  }

  async assignFokeraToBubble(
    id: string,
    thoughtBubbleId?: string,
  ): Promise<Fokera> {
    return this.prisma.fokera.update({
      where: { id },
      data: { thoughtBubbleId: thoughtBubbleId ?? null },
    });
  }

  async deleteFokera(
    id: string,
    boardId: string,
    strings: RedStringInput[],
  ): Promise<boolean> {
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
  ): Promise<boolean> {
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

      const recipientIds = members
        .map((m) => m.userId)
        .filter((userId) => userId !== actorId);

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
