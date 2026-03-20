import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Fokera } from '@prisma/client';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';

@Injectable()
export class FokeraService {
  constructor(
    private prisma: PrismaService,
    private thoughtsBoardService: ThoughtsBoardService,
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

  async updateFokeraContent(id: string, content: any): Promise<Fokera> {
    return this.prisma.fokera.update({
      where: { id },
      data: { content },
    });
  }

  async updateFokeraName(id: string, name: string): Promise<Fokera> {
    return this.prisma.fokera.update({
      where: { id },
      data: { name },
    });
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
}
