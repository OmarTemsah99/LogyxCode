#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/db05b9853a06d2efb9d1bad87d56aeb4b7e7ab4d9eaa05d600d9da1df82dd20a/contract';
import startContract from '../../snapshots/db05b9853a06d2efb9d1bad87d56aeb4b7e7ab4d9eaa05d600d9da1df82dd20a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/dbfd747411119cdf0a33c96d3751e1b655425e354aa626ed8ec8505c16a53de3/contract';
import endContract from '../../snapshots/dbfd747411119cdf0a33c96d3751e1b655425e354aa626ed8ec8505c16a53de3/contract.json' with { type: 'json' };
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
