#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3cae37d77f050086fe5ff29015d2d19ddd7cd9262fae98d53378a0ac90d87bfc/contract';
import startContract from '../../snapshots/3cae37d77f050086fe5ff29015d2d19ddd7cd9262fae98d53378a0ac90d87bfc/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/343abd9039dac56028051bda308950890f71fb8ebfcff1078f0593c2a2f039e2/contract';
import endContract from '../../snapshots/343abd9039dac56028051bda308950890f71fb8ebfcff1078f0593c2a2f039e2/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addNativeEnumValue({
        schema: 'public',
        typeName: 'UploadContext',
        value: 'BOARD_IMAGE',
      }),
      this.createTable({
        schema: 'public',
        table: 'BoardElement',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn('now()'),
            codecRef: {
              codecId: 'pg/timestamp-string@1',
              typeParams: { precision: 3 },
            },
          }),
          col('createdById', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('data', 'jsonb', {
            notNull: true,
            default: lit({}),
            codecRef: { codecId: 'pg/jsonb@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('index', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('isDeleted', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('parentId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('seq', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('thoughtsBoardId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            default: fn('now()'),
            codecRef: {
              codecId: 'pg/timestamp-string@1',
              typeParams: { precision: 3 },
            },
          }),
          col('version', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('versionNonce', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'BoardElement_pkey' })],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Fokera',
        column: col('elementId', 'text', {
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ThoughtsBoard',
        column: col('engineVersion', 'int4', {
          notNull: true,
          default: lit(1),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ThoughtsBoard',
        column: col('seq', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'BoardElement',
        index: 'BoardElement_createdById_idx',
        columns: ['createdById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BoardElement',
        index: 'BoardElement_parentId_idx',
        columns: ['parentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BoardElement',
        index: 'BoardElement_thoughtsBoardId_idx',
        columns: ['thoughtsBoardId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BoardElement',
        index: 'BoardElement_thoughtsBoardId_seq_idx',
        columns: ['thoughtsBoardId', 'seq'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Fokera',
        index: 'Fokera_elementId_key',
        columns: ['elementId'],
        extras: { unique: true },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BoardElement',
        foreignKey: {
          name: 'BoardElement_thoughtsBoardId_fkey',
          columns: ['thoughtsBoardId'],
          references: {
            schema: 'public',
            table: 'ThoughtsBoard',
            columns: ['id'],
          },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BoardElement',
        foreignKey: {
          name: 'BoardElement_parentId_fkey',
          columns: ['parentId'],
          references: {
            schema: 'public',
            table: 'BoardElement',
            columns: ['id'],
          },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BoardElement',
        foreignKey: {
          name: 'BoardElement_createdById_fkey',
          columns: ['createdById'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.enableRowLevelSecurity({ schema: 'public', table: 'BoardElement' }),
      this.createRlsPolicy({
        schema: 'public',
        table: 'BoardElement',
        policy: {
          naming: {
            kind: 'wire',
            prefix: 'Members_can_manage_BoardElement',
            hash: '480a0d77',
          },
          tableName: 'BoardElement',
          namespaceId: 'public',
          operation: 'all',
          roles: ['public'],
          using:
            '(EXISTS ( SELECT 1\n   FROM (("ThoughtsBoard"\n     JOIN "Project" ON (("Project".id = "ThoughtsBoard"."projectId")))\n     JOIN "Member" ON (("Member"."organizationId" = "Project"."organizationId")))\n  WHERE (("ThoughtsBoard".id = "BoardElement"."thoughtsBoardId") AND ("Member"."userId" = (auth.uid())::text))))',
          withCheck:
            '(EXISTS ( SELECT 1\n   FROM (("ThoughtsBoard"\n     JOIN "Project" ON (("Project".id = "ThoughtsBoard"."projectId")))\n     JOIN "Member" ON (("Member"."organizationId" = "Project"."organizationId")))\n  WHERE (("ThoughtsBoard".id = "BoardElement"."thoughtsBoardId") AND ("Member"."userId" = (auth.uid())::text))))',
          permissive: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
