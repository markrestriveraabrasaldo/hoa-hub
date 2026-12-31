import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { liveSiteSchema, type SiteContent, siteContentSchema } from '../../hooks/use-site.ts';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

const versionSchema = z.object({
  id: z.number(),
  publishedAt: z.coerce.date(),
  /** Who put it live. Empty when that account was erased since. */
  publishedBy: z.string().nullable(),
});
export type SiteVersion = z.infer<typeof versionSchema>;

const draftSchema = z.object({
  content: siteContentSchema,
  /** When the draft was saved last. Empty while there is none, and `content` is then what is live. */
  savedAt: z.coerce.date().nullable(),
  live: versionSchema.nullable(),
});
export type SiteDraft = z.infer<typeof draftSchema>;

/** Under the key of the public pages, so that putting a version live refreshes both. */
const DRAFT_KEY = ['site', 'draft'] as const;

/** What the Product Owner works on. Nobody else may ask for it. */
export const draftQuery = queryOptions({
  queryKey: DRAFT_KEY,
  queryFn: ({ signal }) => apiGet('site/draft', draftSchema, signal),
  // The owner's typing is in the page. A reload behind their back would not show it.
  refetchOnWindowFocus: false,
});

/** The versions that went live, the newest first. */
export const versionsQuery = (page: number) =>
  queryOptions({
    queryKey: ['site', 'versions', page],
    queryFn: ({ signal }) => apiGet(listPath('site/versions', page), pageOf(versionSchema), signal),
  });

/** One version as people saw it. It never changes. */
export const versionQuery = (id: number) =>
  queryOptions({
    queryKey: ['site', 'versions', 'one', id],
    queryFn: ({ signal }) => apiGet(`site/versions/${String(id)}`, liveSiteSchema, signal),
    staleTime: Infinity,
  });

export async function saveDraft(content: SiteContent): Promise<void> {
  await apiPut('site/draft', content);
}

export async function dropDraft(): Promise<void> {
  await apiDelete('site/draft');
}

/** Shows the draft to everyone. `tellEveryone` puts a line in the bell of each member and admin. */
export async function putLive(tellEveryone: boolean): Promise<void> {
  await apiPost('site/publish', { tellEveryone });
}
