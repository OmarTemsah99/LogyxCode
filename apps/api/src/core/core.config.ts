export type DbDriver = 'prisma-postgres' | 'sqlite' | 'mysql' | 'mongodb';
export type StorageDriver = 'supabase' | 'local-fs' | 'memory';
export type MailDriver = 'resend' | 'noop';
export type CryptoDriver = 'aes-gcm' | 'noop';
export type DocFormatDriver = 'blocknote' | 'plain-markdown';

export interface CoreConfig {
  readonly dbDriver: DbDriver;
  readonly localSqlitePath: string;
  readonly mysqlUrl?: string;
  readonly mongodbUrl?: string;
  readonly mongodbDbName: string;
  readonly storageDriver: StorageDriver;
  readonly localStorageDir: string;
  readonly localStorageSecret: string;
  readonly localBlobBaseUrl: string;
  readonly supabaseUrl?: string;
  readonly supabaseServiceRoleKey?: string;
  readonly mailDriver: MailDriver;
  readonly resendApiKey?: string;
  readonly mailFrom: string;
  readonly isProduction: boolean;
  readonly cryptoDriver: CryptoDriver;
  readonly encryptionMasterKey?: string;
  readonly docFormatDriver: DocFormatDriver;
  readonly appUrl: string;
}

const DB_DRIVERS: readonly DbDriver[] = [
  'prisma-postgres',
  'sqlite',
  'mysql',
  'mongodb',
];
const STORAGE_DRIVERS: readonly StorageDriver[] = [
  'supabase',
  'local-fs',
  'memory',
];
const MAIL_DRIVERS: readonly MailDriver[] = ['resend', 'noop'];
const CRYPTO_DRIVERS: readonly CryptoDriver[] = ['aes-gcm', 'noop'];
const DOC_FORMAT_DRIVERS: readonly DocFormatDriver[] = [
  'blocknote',
  'plain-markdown',
];

function parseEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  fallback: T,
  envName: string,
): T {
  const normalized = raw?.trim();
  if (!normalized) {
    return fallback;
  }
  if ((allowed as readonly string[]).includes(normalized)) {
    return normalized as T;
  }
  throw new Error(
    `Invalid ${envName} value '${normalized}'. Allowed values: ${allowed.join(', ')}`,
  );
}

function resolveApiBaseUrl(env: NodeJS.ProcessEnv): string {
  const configured = env.BETTER_AUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const port = env.PORT?.trim() || '8000';
  return `http://localhost:${port}`;
}

export function loadCoreConfig(
  env: NodeJS.ProcessEnv = process.env,
): CoreConfig {
  const isProduction = env.NODE_ENV === 'production';
  const dbDriver = parseEnum(
    env.DB_DRIVER,
    DB_DRIVERS,
    'prisma-postgres',
    'DB_DRIVER',
  );
  const storageDriver = parseEnum(
    env.STORAGE_DRIVER,
    STORAGE_DRIVERS,
    'supabase',
    'STORAGE_DRIVER',
  );
  const resendApiKey = env.RESEND_API_KEY?.trim() || undefined;
  const mailDriver = parseEnum(
    env.MAIL_DRIVER,
    MAIL_DRIVERS,
    resendApiKey ? 'resend' : 'noop',
    'MAIL_DRIVER',
  );
  const cryptoDriver = parseEnum(
    env.CRYPTO_DRIVER,
    CRYPTO_DRIVERS,
    'aes-gcm',
    'CRYPTO_DRIVER',
  );
  const docFormatDriver = parseEnum(
    env.DOC_FORMAT_DRIVER,
    DOC_FORMAT_DRIVERS,
    'blocknote',
    'DOC_FORMAT_DRIVER',
  );

  const mysqlUrl = env.MYSQL_URL?.trim() || undefined;
  const mongodbUrl = env.MONGODB_URL?.trim() || undefined;
  const mongodbDbName = env.MONGODB_DB_NAME?.trim() || 'logyxcode';

  if (dbDriver === 'mysql' && !mysqlUrl) {
    throw new Error(
      'Missing MySQL connection string: MYSQL_URL must be set when DB_DRIVER=mysql',
    );
  }
  if (dbDriver === 'mongodb' && !mongodbUrl) {
    throw new Error(
      'Missing MongoDB connection string: MONGODB_URL must be set when DB_DRIVER=mongodb',
    );
  }

  return {
    dbDriver,
    localSqlitePath: env.LOCAL_SQLITE_PATH?.trim() || './.logyx-data/local.db',
    mysqlUrl,
    mongodbUrl,
    mongodbDbName,
    storageDriver,
    localStorageDir: env.LOCAL_STORAGE_DIR?.trim() || './.logyx-data/blobs',
    localStorageSecret:
      env.LOCAL_STORAGE_SECRET?.trim() ||
      env.BETTER_AUTH_SECRET?.trim() ||
      'logyxcode-local-dev-storage-secret',
    localBlobBaseUrl: `${resolveApiBaseUrl(env)}/internal/local-blobs`,
    supabaseUrl: env.PROJECT_URL?.trim() || undefined,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
    mailDriver,
    resendApiKey,
    mailFrom: isProduction
      ? env.MAIL_FROM?.trim() || 'noreply@logyxcode.dev'
      : 'onboarding@resend.dev',
    isProduction,
    cryptoDriver,
    encryptionMasterKey:
      env.ENCRYPTION_MASTER_KEY?.trim() ||
      env.BETTER_AUTH_SECRET?.trim() ||
      undefined,
    docFormatDriver,
    appUrl: env.FRONTEND_URL?.trim() || 'http://localhost:3001',
  };
}
