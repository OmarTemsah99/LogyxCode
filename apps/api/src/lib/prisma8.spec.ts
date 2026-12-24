import { describe, it, expect, jest } from '@jest/globals';
import {
  getRawPrisma8,
  hasPrisma8Instance,
  prepareCreateData,
  prepareUpdateData,
  prisma8,
  wrapModelDelegate,
} from './prisma8.js';

describe('Prisma8 Client', () => {
  it('should stay uninitialized until first runtime access and expose public schema models', async () => {
    expect(prisma8).toBeDefined();
    expect(hasPrisma8Instance()).toBe(false);
    expect((prisma8 as unknown as { then?: unknown }).then).toBeUndefined();
    expect(hasPrisma8Instance()).toBe(false);

    expect(prisma8.orm).toBeDefined();
    expect(hasPrisma8Instance()).toBe(true);
    expect(getRawPrisma8()).toBeDefined();
    expect(prisma8.orm.public).toBeDefined();
    expect(prisma8.orm.public.User).toBeDefined();
  });

  it('should auto-generate cuid id and updatedAt ISO timestamp when creating a Project or ThoughtsBoard without id', () => {
    const projectPayload = prepareCreateData('Project', {
      name: 'Onboarding Project',
      authorId: 'user-1',
      organizationId: 'org-1',
    });

    expect(typeof projectPayload.id).toBe('string');
    expect((projectPayload.id as string).length).toBeGreaterThan(8);
    expect(typeof projectPayload.updatedAt).toBe('string');
    expect(projectPayload.name).toBe('Onboarding Project');

    const explicitIdPayload = prepareCreateData('BoardElement', {
      id: 'custom-el-id',
      thoughtsBoardId: 'board-1',
      type: 'rect',
      index: 'a0',
      createdAt: new Date('2026-10-27T00:00:00.000Z'),
    });
    expect(explicitIdPayload.id).toBe('custom-el-id');
    expect(explicitIdPayload.createdAt).toBe('2026-10-27T00:00:00.000Z');
  });

  it('should normalize Date objects to ISO strings and inject updatedAt in prepareUpdateData', () => {
    const deleteDate = new Date('2026-10-27T01:00:00.000Z');
    const updated = prepareUpdateData('Project', {
      deletedAt: deleteDate,
    });

    expect(updated.deletedAt).toBe('2026-10-27T01:00:00.000Z');
    expect(typeof updated.updatedAt).toBe('string');
  });

  it('should wrap .create, .createAll, and chained .where().update() on a model delegate', async () => {
    const createMock = jest.fn(async (data: Record<string, unknown>) => data);
    const createAllMock = jest.fn(
      async (rows: Record<string, unknown>[]) => rows,
    );
    const updateMock = jest.fn(async (data: Record<string, unknown>) => data);

    const fakeDelegate = {
      create: createMock,
      createAll: createAllMock,
      where: () => ({
        where: () => ({
          update: updateMock,
        }),
      }),
    };

    const wrapped = wrapModelDelegate('Project', fakeDelegate);

    const created = await wrapped.create({
      name: 'First Project',
      authorId: 'u1',
      organizationId: 'o1',
    });
    expect(typeof created.id).toBe('string');
    expect(typeof created.updatedAt).toBe('string');

    const batch = await wrapped.createAll([
      { name: 'P1', authorId: 'u1', organizationId: 'o1' },
      { id: 'explicit-p2', name: 'P2', authorId: 'u1', organizationId: 'o1' },
    ]);
    expect(typeof batch[0]?.id).toBe('string');
    expect(batch[1]?.id).toBe('explicit-p2');

    const updated = await wrapped
      .where()
      .where()
      .update({ name: 'Renamed Project' });
    expect(updated.name).toBe('Renamed Project');
    expect(typeof updated.updatedAt).toBe('string');
  });
});
