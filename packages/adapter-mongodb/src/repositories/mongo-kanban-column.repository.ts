import type { KanbanColumnEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  ColumnPositionRange,
  CreateKanbanColumnInput,
  IdGeneratorPort,
  KanbanColumnRepository,
  UpdateKanbanColumnInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import { cascadeDeleteTicketChildren } from './mongo-kanban-ticket.repository.js';
import {
  mapKanbanColumnEntity,
  sessionOptions,
  type KanbanColumnDoc,
  type KanbanTicketDoc,
} from './types.js';

function buildPositionFilter(range: ColumnPositionRange): Record<string, number> {
  const condition: Record<string, number> = {};
  if (range.gt !== undefined) {
    condition.$gt = range.gt;
  }
  if (range.gte !== undefined) {
    condition.$gte = range.gte;
  }
  if (range.lt !== undefined) {
    condition.$lt = range.lt;
  }
  if (range.lte !== undefined) {
    condition.$lte = range.lte;
  }
  return condition;
}

function buildUpdateFields(
  patch: UpdateKanbanColumnInput,
  updatedAt: Date,
): Partial<KanbanColumnDoc> {
  const fields: Partial<KanbanColumnDoc> = { updatedAt };
  if (patch.name !== undefined) {
    fields.name = patch.name;
  }
  if (patch.color !== undefined) {
    fields.color = patch.color;
  }
  if (patch.position !== undefined) {
    fields.position = patch.position;
  }
  return fields;
}

export function createMongoKanbanColumnRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): KanbanColumnRepository {
  const columns = db.collection<KanbanColumnDoc>(MONGO_COLLECTIONS.kanbanColumns);
  const tickets = db.collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<KanbanColumnEntity | null> {
      const doc = await columns.findOne({ _id: id }, opts);
      return doc ? mapKanbanColumnEntity(doc) : null;
    },

    async listByProject(projectId): Promise<KanbanColumnEntity[]> {
      const docs = await columns
        .find({ projectId }, opts)
        .sort({ position: 1, _id: 1 })
        .toArray();
      return docs.map(mapKanbanColumnEntity);
    },

    async listAll(): Promise<KanbanColumnEntity[]> {
      const docs = await columns
        .find({}, opts)
        .sort({ projectId: 1, position: 1, _id: 1 })
        .toArray();
      return docs.map(mapKanbanColumnEntity);
    },

    async getMaxPosition(projectId): Promise<number | null> {
      const docs = await columns
        .find({ projectId }, { projection: { position: 1 }, ...opts })
        .sort({ position: -1 })
        .limit(1)
        .toArray();
      return docs[0]?.position ?? null;
    },

    async create(input: CreateKanbanColumnInput): Promise<KanbanColumnEntity> {
      const now = clock.now();
      const doc: KanbanColumnDoc = {
        _id: input.id ?? ids.cuid(),
        name: input.name,
        projectId: input.projectId,
        position: input.position,
        color: input.color ?? null,
        createdAt: now,
        updatedAt: now,
      };
      await columns.insertOne(doc, opts);
      return mapKanbanColumnEntity(doc);
    },

    async update(id, data: UpdateKanbanColumnInput): Promise<KanbanColumnEntity> {
      const updated = await columns.findOneAndUpdate(
        { _id: id },
        { $set: buildUpdateFields(data, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`KanbanColumn ${id} not found`);
      }
      return mapKanbanColumnEntity(updated);
    },

    async shiftPositions(projectId, range, delta): Promise<void> {
      const positionFilter = buildPositionFilter(range);
      const filter: Filter<KanbanColumnDoc> =
        Object.keys(positionFilter).length > 0
          ? { projectId, position: positionFilter }
          : { projectId };
      await columns.updateMany(
        filter,
        { $inc: { position: delta }, $set: { updatedAt: clock.now() } },
        opts,
      );
    },

    async delete(id): Promise<boolean> {
      const deleted = await columns.findOneAndDelete({ _id: id }, opts);
      if (!deleted) {
        return false;
      }
      const dependentTickets = await tickets
        .find(
          { status: id, projectId: deleted.projectId },
          { projection: { _id: 1 }, ...opts },
        )
        .toArray();
      const ticketIds = dependentTickets.map((ticket) => ticket._id);
      if (ticketIds.length > 0) {
        await cascadeDeleteTicketChildren(db, ticketIds, session);
        await tickets.deleteMany({ _id: { $in: ticketIds } }, opts);
      }
      return true;
    },
  };
}
