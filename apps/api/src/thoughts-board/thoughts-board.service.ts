import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { ThoughtsBoard } from '@prisma/client';
import { RedStringInput } from './dto/red-string.input.js';

@Injectable()
export class ThoughtsBoardService {
  constructor(private prisma: PrismaService) {}

  async getOrCreateBoard(projectId: string): Promise<ThoughtsBoard> {
    const existing = await this.prisma.thoughtsBoard.findUnique({
      where: { projectId },
      include: { fokeras: true, bubbles: true },
    });
    if (existing) return existing;

    return this.prisma.thoughtsBoard.create({
      data: { projectId },
      include: { fokeras: true, bubbles: true },
    });
  }

  async getBoardByProject(projectId: string): Promise<ThoughtsBoard | null> {
    return this.prisma.thoughtsBoard.findUnique({
      where: { projectId },
      include: { fokeras: true, bubbles: true },
    });
  }

  async updateStrings(boardId: string, strings: RedStringInput[]): Promise<ThoughtsBoard> {
    return this.prisma.thoughtsBoard.update({
      where: { id: boardId },
      data: { strings: strings as any },
      include: { fokeras: true, bubbles: true },
    });
  }

  async clearBoard(boardId: string): Promise<boolean> {
    await this.prisma.$transaction([
      this.prisma.fokera.deleteMany({ where: { thoughtsBoardId: boardId } }),
      this.prisma.thoughtBubble.deleteMany({ where: { thoughtsBoardId: boardId } }),
      this.prisma.thoughtsBoard.update({
        where: { id: boardId },
        data: { strings: [] },
      }),
    ]);
    return true;
  }
}
