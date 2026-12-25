#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3/contract';
import endContract from '../../snapshots/1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/343abd9039dac56028051bda308950890f71fb8ebfcff1078f0593c2a2f039e2/contract';
import startContract from '../../snapshots/343abd9039dac56028051bda308950890f71fb8ebfcff1078f0593c2a2f039e2/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropIndex({
        schema: 'public',
        table: 'DocumentOperation',
        index: 'DocumentOperation_blockId_createdAt_idx',
      }),
      this.createIndex({
        schema: 'public',
        table: 'DocumentOperation',
        index: 'DocumentOperation_blockId_createdAt_idx',
        columns: ['blockId', { name: 'createdAt', direction: 'desc' }],
      }),
      this.dropIndex({
        schema: 'public',
        table: 'DocumentOperation',
        index: 'DocumentOperation_docId_createdAt_idx',
      }),
      this.createIndex({
        schema: 'public',
        table: 'DocumentOperation',
        index: 'DocumentOperation_docId_createdAt_idx',
        columns: ['docId', { name: 'createdAt', direction: 'desc' }],
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Notification',
        index: 'Notification_userId_createdAt_idx',
      }),
      this.createIndex({
        schema: 'public',
        table: 'Notification',
        index: 'Notification_userId_createdAt_idx',
        columns: ['userId', { name: 'createdAt', direction: 'desc' }],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
