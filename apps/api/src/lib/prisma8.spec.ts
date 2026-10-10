import { describe, it, expect } from '@jest/globals';
import { prisma8 } from './prisma8.js';

describe('Prisma8 Client', () => {
  it('should be defined and instantiate public schema models', () => {
    expect(prisma8).toBeDefined();
    expect(prisma8.orm).toBeDefined();
    expect(prisma8.orm.public).toBeDefined();
    expect(prisma8.orm.public.User).toBeDefined();
  });
});
