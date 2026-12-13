import { z } from 'zod';

/** Ids are UUIDs; anything else cannot exist, so callers answer 404 without a query. */
export const isUuid = (id: string): boolean => z.uuid().safeParse(id).success;
