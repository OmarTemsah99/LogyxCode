import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import type { Contract } from '../../generated/prisma8/contract.js';
import rawContractJson from '../../generated/prisma8/contract.json' with { type: 'json' };

const connectionString =
  process.env.DIRECT_URL || process.env.DATABASE_URL || '';

const contractJson = JSON.parse(
  JSON.stringify((rawContractJson as any)?.default ?? rawContractJson),
);

export const prisma8 = postgres<Contract>({
  url: connectionString,
  contractJson,
});
