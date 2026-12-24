import { describe, expect, it } from '@jest/globals';
import {
  createAnonymousActor,
  toActorContext,
} from '../actor-context.helper.js';
import { loadCoreConfig } from '../core.config.js';
import { createBlobStorageAdapter } from '../core.module.js';
import type { UserSession } from '@thallesp/nestjs-better-auth';

describe('loadCoreConfig', () => {
  it('should use backward-compatible production defaults when env is empty', () => {
    const config = loadCoreConfig({});

    expect(config.dbDriver).toBe('prisma-postgres');
    expect(config.localSqlitePath).toBe('./.logyx-data/local.db');
    expect(config.storageDriver).toBe('supabase');
    expect(config.localStorageDir).toBe('./.logyx-data/blobs');
    expect(config.mailDriver).toBe('noop');
    expect(config.cryptoDriver).toBe('aes-gcm');
    expect(config.docFormatDriver).toBe('blocknote');
    expect(config.localBlobBaseUrl).toBe(
      'http://localhost:8000/internal/local-blobs',
    );
    expect(config.appUrl).toBe('http://localhost:3001');
  });

  it('should default mailDriver to resend when RESEND_API_KEY is set and honor explicit override', () => {
    const autoResend = loadCoreConfig({ RESEND_API_KEY: 're_test_123' });
    expect(autoResend.mailDriver).toBe('resend');

    const overridden = loadCoreConfig({
      RESEND_API_KEY: 're_test_123',
      MAIL_DRIVER: 'noop',
    });
    expect(overridden.mailDriver).toBe('noop');
  });

  it('should fall back localStorageSecret to BETTER_AUTH_SECRET', () => {
    const config = loadCoreConfig({
      BETTER_AUTH_SECRET: 'better-auth-secret-value',
    });
    expect(config.localStorageSecret).toBe('better-auth-secret-value');
  });

  it('should accept mysql and mongodb configs and require URLs only for the selected driver', () => {
    expect(() => loadCoreConfig({ DB_DRIVER: 'mysql' })).toThrow(
      /Missing MySQL connection string/,
    );
    const mysqlCfg = loadCoreConfig({
      DB_DRIVER: 'mysql',
      MYSQL_URL: 'mysql://logyx_test:pw@127.0.0.1:3307/logyxcode_test',
    });
    expect(mysqlCfg.dbDriver).toBe('mysql');
    expect(mysqlCfg.mysqlUrl).toBe(
      'mysql://logyx_test:pw@127.0.0.1:3307/logyxcode_test',
    );
    expect(mysqlCfg.mongodbUrl).toBeUndefined();

    expect(() => loadCoreConfig({ DB_DRIVER: 'mongodb' })).toThrow(
      /Missing MongoDB connection string/,
    );
    const mongoDefaultCfg = loadCoreConfig({
      DB_DRIVER: 'mongodb',
      MONGODB_URL: 'mongodb://127.0.0.1:27018/logyxcode_test?replicaSet=rs0',
    });
    expect(mongoDefaultCfg.dbDriver).toBe('mongodb');
    expect(mongoDefaultCfg.mongodbDbName).toBe('logyxcode');

    const mongoCustomCfg = loadCoreConfig({
      DB_DRIVER: 'mongodb',
      MONGODB_URL: 'mongodb://127.0.0.1:27018/logyxcode_test?replicaSet=rs0',
      MONGODB_DB_NAME: 'logyxcode_test',
    });
    expect(mongoCustomCfg.mongodbDbName).toBe('logyxcode_test');
  });

  it('should reject invalid driver overrides clearly', () => {
    expect(() => loadCoreConfig({ DB_DRIVER: 'mongo' })).toThrow(
      /Invalid DB_DRIVER/,
    );
    expect(() => loadCoreConfig({ STORAGE_DRIVER: 's3' })).toThrow(
      /Invalid STORAGE_DRIVER/,
    );
    expect(() => loadCoreConfig({ DOC_FORMAT_DRIVER: 'html' })).toThrow(
      /Invalid DOC_FORMAT_DRIVER/,
    );
  });

  it('should create local-fs and memory blob adapters without Supabase credentials', () => {
    const localCfg = loadCoreConfig({
      STORAGE_DRIVER: 'local-fs',
      LOCAL_STORAGE_DIR: './tmp-blobs-test',
    });
    expect(() => createBlobStorageAdapter(localCfg)).not.toThrow();

    const memoryCfg = loadCoreConfig({ STORAGE_DRIVER: 'memory' });
    expect(() => createBlobStorageAdapter(memoryCfg)).not.toThrow();
  });

  it('should require Supabase credentials only when STORAGE_DRIVER is supabase', () => {
    const supabaseCfg = loadCoreConfig({ STORAGE_DRIVER: 'supabase' });
    expect(() => createBlobStorageAdapter(supabaseCfg)).toThrow(
      'Missing Supabase credentials: PROJECT_URL and SUPABASE_SERVICE_ROLE_KEY must be set',
    );
  });
});

describe('actor-context.helper', () => {
  it('should convert a Better Auth session and read-only flag to ActorContext', () => {
    const session = {
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        emailVerified: true,
      },
      session: {
        activeOrganizationId: 'org-1',
      },
    } as unknown as UserSession;

    expect(toActorContext(session, { apiKeyReadOnly: true })).toEqual({
      userId: 'user-1',
      name: 'Alice',
      email: 'alice@example.com',
      emailVerified: true,
      activeOrganizationId: 'org-1',
      mode: 'cloud',
      readOnly: true,
    });
  });

  it('should return null when session has no user id', () => {
    expect(toActorContext(undefined)).toBeNull();
    expect(toActorContext(null)).toBeNull();
    expect(toActorContext({ user: {} } as unknown as UserSession)).toBeNull();
  });

  it('should create a read-only anonymous cloud actor', () => {
    expect(createAnonymousActor()).toEqual({
      userId: 'anonymous',
      name: null,
      email: null,
      emailVerified: false,
      activeOrganizationId: null,
      mode: 'cloud',
      readOnly: true,
    });
  });
});
