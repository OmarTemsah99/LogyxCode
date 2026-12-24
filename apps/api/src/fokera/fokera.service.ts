import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { sanitizeJson } from '../lib/json-utils.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type FokeraRecord = Scalars<Models.public_Fokera>;

@Injectable()
export class FokeraService {
  constructor(
    private prisma8: Prisma8Service,
    private thoughtsBoardService: ThoughtsBoardService,
    private notificationService: NotificationService,
  ) {}

  async fokeras(params: {
    where?: any;
    orderBy?: any;
    select?: any;
  }): Promise<FokeraRecord[]> {
    const { where, orderBy, select } = params;
    let query: any = this.prisma8.orm.public.Fokera;
    if (where) {
      query = query.where(where);
    }
    if (orderBy?.createdAt === 'desc') {
      query = query.orderBy((f: any) => f.createdAt.desc());
    } else if (orderBy?.createdAt === 'asc') {
      query = query.orderBy((f: any) => f.createdAt.asc());
    }
    if (select) {
      if (Array.isArray(select)) {
        query = query.select(...select);
      } else if (typeof select === 'object') {
        const fields = Object.keys(select as object).filter((k) => (select as Record<string, unknown>)[k]);
        query = query.select(...fields);
      } else {
        query = query.select(select);
      }
    }
    return query.all();
  }

  async createFokera(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actorId?: string,
    name?: string,
  ): Promise<FokeraRecord> {
    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(
        thoughtsBoardId,
        actorId,
      );
    }

    return (this.prisma8.orm.public.Fokera as any).create({
      thoughtsBoardId,
      positionX,
      positionY,
      name: name ?? null,
      width: 400,
      height: 300,
    });
  }

  async updateFokeraContent(
    id: string,
    content: any,
    actorId?: string,
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    const fokera = await this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      content: sanitizeJson(content),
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
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    const fokera = await this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      name,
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
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    return this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      positionX,
      positionY,
      ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
    });
  }

  async updateFokeraSize(
    id: string,
    width: number,
    height: number,
    actorId?: string,
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    return this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      width,
      height,
    });
  }

  async updateFokeraColor(
    id: string,
    color?: string,
    actorId?: string,
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    return this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      color: color ?? null,
    });
  }

  async assignFokeraToBubble(
    id: string,
    actorId?: string,
    thoughtBubbleId?: string,
  ): Promise<FokeraRecord> {
    const focus = await this.prisma8.orm.public.Fokera.first({ id });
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

    return this.prisma8.orm.public.Fokera.where({ id }).updateFirst({
      thoughtBubbleId: thoughtBubbleId ?? null,
    });
  }

  async deleteFokera(
    id: string,
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
  ): Promise<boolean> {
    const fokera = await this.prisma8.orm.public.Fokera.first({ id });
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

    return (this.prisma8 as any).transaction(async (tx: any) => {
      // 1. Delete the fokera
      await tx.orm.public.Fokera.where({ id }).deleteFirst();

      // 2. Update the board strings
      await tx.orm.public.ThoughtsBoard.where({ id: boardId }).updateFirst({
        strings: strings as any,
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
    const fokeras = await this.prisma8.orm.public.Fokera.where((f: any) =>
      f.id.in(ids),
    ).all();

    if (fokeras.length !== ids.length) {
      throw new GraphQLError('One or more Fokeras not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    if (actorId) {
      await this.thoughtsBoardService.checkEditPermission(boardId, actorId);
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

    return (this.prisma8 as any).transaction(async (tx: any) => {
      // 1. Delete multiple fokeras
      await tx.orm.public.Fokera.where((f: any) => f.id.in(ids)).deleteAll();

      // 2. Update the board strings
      await tx.orm.public.ThoughtsBoard.where({ id: boardId }).updateFirst({
        strings: strings as any,
      });

      return true;
    });
  }

  private async notifyBoardChange(fokera: FokeraRecord, actorId: string) {
    const board = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: fokera.thoughtsBoardId,
    });
    const project = board?.projectId
      ? ((board as any).project ??
        (await this.prisma8.orm.public.Project.first({
          id: board.projectId,
        })))
      : null;

    if (board?.projectId && project) {
      const members = await this.prisma8.orm.public.Member.where({
        organizationId: project.organizationId,
      }).all();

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
