#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3/contract';
import startContract from '../../snapshots/1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ec3cfc43a3f8b5f13d0aa1c95b0b9bc40327e1332c9d23c5ad6594608fb073bb/contract';
import endContract from '../../snapshots/ec3cfc43a3f8b5f13d0aa1c95b0b9bc40327e1332c9d23c5ad6594608fb073bb/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'PluginRecord',
        columns: [
          col('deletedAt', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('namespace', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pluginId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('value', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('version', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('workspaceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'PluginRecord_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'SyncChange',
        columns: [
          col('actorId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('baseVersion', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('deviceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('entityId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('entityType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('mutationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('operation', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('payload', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('seq', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('serverVersion', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('workspaceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'SyncChange_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'SyncCursor',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('deviceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastPulledAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('lastPushedAt', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('lastSeq', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('workspaceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'SyncCursor_pkey' })],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PluginRecord',
        index: 'PluginRecord_scope_idx',
        columns: ['workspaceId', 'pluginId', 'namespace'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PluginRecord',
        index: 'PluginRecord_scope_key_key',
        columns: ['workspaceId', 'pluginId', 'namespace', 'key'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'PluginRecord',
        index: 'PluginRecord_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncChange',
        index: 'SyncChange_actorId_idx',
        columns: ['actorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncChange',
        index: 'SyncChange_workspaceId_entity_idx',
        columns: ['workspaceId', 'entityType', 'entityId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncChange',
        index: 'SyncChange_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncChange',
        index: 'SyncChange_workspaceId_mutationId_key',
        columns: ['workspaceId', 'mutationId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncChange',
        index: 'SyncChange_workspaceId_seq_key',
        columns: ['workspaceId', 'seq'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncCursor',
        index: 'SyncCursor_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncCursor',
        index: 'SyncCursor_userId_workspaceId_idx',
        columns: ['userId', 'workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncCursor',
        index: 'SyncCursor_workspaceId_deviceId_key',
        columns: ['workspaceId', 'deviceId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'SyncCursor',
        index: 'SyncCursor_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PluginRecord',
        foreignKey: {
          name: 'PluginRecord_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Organization', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SyncChange',
        foreignKey: {
          name: 'SyncChange_actorId_fkey',
          columns: ['actorId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SyncChange',
        foreignKey: {
          name: 'SyncChange_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Organization', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SyncCursor',
        foreignKey: {
          name: 'SyncCursor_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SyncCursor',
        foreignKey: {
          name: 'SyncCursor_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Organization', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
