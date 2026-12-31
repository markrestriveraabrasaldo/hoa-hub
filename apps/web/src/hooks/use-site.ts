import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet } from '../lib/api-client.ts';

const titled = z.object({ title: z.string(), text: z.string() });
const part = z.object({ title: z.string(), text: z.string(), isFact: z.boolean() });

/** Everything a Product Owner can change on the public pages: words only. */
export const siteContentSchema = z.object({
  details: z.object({
    name: z.string(),
    runBy: z.string(),
    supportEmail: z.string(),
    officer: z.string(),
    address: z.string(),
  }),
  home: z.object({
    title: z.string(),
    lead: z.string(),
    quote: z.string(),
    statement: z.string(),
    audience: z.string(),
    ideaTitle: z.string(),
    ideaText: z.string(),
    whoTitle: z.string(),
    who: z.array(titled),
    trustTitle: z.string(),
    trust: z.array(titled),
    dues: z.array(titled),
    visitors: z.array(titled),
    map: z.array(titled),
    officersTitle: z.string(),
    officersLine: z.string(),
    officers: z.array(titled.extend({ tags: z.string() })),
    joinTitle: z.string(),
    joinSteps: z.array(z.string()),
    notYet: z.string(),
    whyTitle: z.string(),
    why: z.string(),
    footLine: z.string(),
  }),
  privacy: z.array(part),
  terms: z.array(part),
});
export type SiteContent = z.infer<typeof siteContentSchema>;
export type SiteDetails = SiteContent['details'];
export type HomeText = SiteContent['home'];
export type SitePart = z.infer<typeof part>;

/** The pages with the day from which the privacy policy and the terms count. */
export const liveSiteSchema = z.object({ content: siteContentSchema, policyAt: z.coerce.date() });
export type LiveSite = z.infer<typeof liveSiteSchema>;

const HOUR_MS = 60 * 60 * 1000;

/** What everyone sees of the public pages. Nothing until a Product Owner put them live. */
export const siteQuery = queryOptions({
  queryKey: ['site'],
  queryFn: async ({ signal }) =>
    (await apiGet('site', z.object({ site: liveSiteSchema.nullable() }), signal)).site,
  // The pages change a few times a year.
  staleTime: HOUR_MS,
  // Nothing waits for these: without them `/` is the sign-in form, and the links are left out.
  retry: false,
});

/** Whether there are public pages to link to. Not while that is unknown, and not when asking failed. */
export function useSiteIsLive(): boolean {
  const { data } = useQuery(siteQuery);
  return data !== undefined && data !== null;
}
