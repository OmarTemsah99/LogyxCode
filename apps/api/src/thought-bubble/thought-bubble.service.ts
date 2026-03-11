import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { ThoughtBubble } from '@prisma/client';

@Injectable()
export class ThoughtBubbleService {
  constructor(private prisma: PrismaService) {}

  async createThoughtBubble(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    label?: string,
  ): Promise<ThoughtBubble> {
    return this.prisma.thoughtBubble.create({
      data: {
        thoughtsBoardId,
        positionX,
        positionY,
        label,
        width: 600,
        height: 500,
      },
    });
  }

  async updateThoughtBubble(
    id: string,
    label?: string,
    color?: string,
  ): Promise<ThoughtBubble> {
    return this.prisma.thoughtBubble.update({
      where: { id },
      data: {
        ...(label !== undefined ? { label } : {}),
        ...(color !== undefined ? { color } : {}),
      },
    });
  }

  async updateThoughtBubblePosition(
    id: string,
    positionX: number,
    positionY: number,
  ): Promise<ThoughtBubble> {
    return this.prisma.thoughtBubble.update({
      where: { id },
      data: { positionX, positionY },
    });
  }

  async updateThoughtBubbleSize(
    id: string,
    width: number,
    height: number,
  ): Promise<ThoughtBubble> {
    return this.prisma.thoughtBubble.update({
      where: { id },
      data: { width, height },
    });
  }

  async deleteThoughtBubble(
    id: string,
    deleteFokeras: boolean,
  ): Promise<boolean> {
    if (!deleteFokeras) {
      // Release fokeras by setting thoughtBubbleId to null
      await this.prisma.fokera.updateMany({
        where: { thoughtBubbleId: id },
        data: { thoughtBubbleId: null },
      });
    }
    // Deletion of bubble will cascade to fokeras if deleteFokeras logic is handled by DB?
    // Actually the schema has fokeras: Fokera[] in ThoughtBubble, but Fokera has thoughtBubbleId as SetNull on delete.
    // Wait, let's check schema.prisma again for Fokera.thoughtBubbleId relation.
    // Line 333: thoughtBubble ThoughtBubble? @relation(fields: [thoughtBubbleId], references: [id], onDelete: SetNull)
    // So if I delete the bubble, Prisma will set fokera.thoughtBubbleId to null automatically.
    // If deleteFokeras is true, I need to manually delete them first if I want to respect the flag.

    if (deleteFokeras) {
      await this.prisma.fokera.deleteMany({
        where: { thoughtBubbleId: id },
      });
    }

    await this.prisma.thoughtBubble.delete({
      where: { id },
    });

    return true;
  }
}
