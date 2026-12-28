import { z } from 'zod';

/** How many rows of a list are shown at a time. */
export const PAGE_SIZE = 50;

export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), total: z.number() });
}

export function listPath(path: string, page: number, more: Record<string, string> = {}): string {
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), ...more });
  return `${path}?${query.toString()}`;
}
