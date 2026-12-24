import { z } from 'zod';

export const redStringSchema = z
  .object({
    id: z.string().optional(),
    fromFokeraId: z.string(),
    toFokeraId: z.string(),
    color: z.string().nullable().optional(),
    label: z.string().nullable().optional(),
  })
  .catchall(z.unknown());
