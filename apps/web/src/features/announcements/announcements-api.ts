import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
import { pageOf } from '../../lib/paging.ts';

/** The list loads this many at a time (add-announcements, "Many posts"). */
export const POSTS_A_PAGE = 10;
export const TITLE_LENGTH = 100;
export const TEXT_LENGTH = 2000;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export const AUDIENCES = ['everyone', 'residents', 'places'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** What only the admins of the HOA get of a post. A count, never who the readers are. */
const adminFacts = z.object({
  audience: z.enum(AUDIENCES),
  guardsSee: z.boolean(),
  hasEnded: z.boolean(),
  /** Its end date is before today where the HOA is. */
  endDatePassed: z.boolean(),
  /** The day an admin ended it by hand. */
  endedOn: z.string().nullable(),
  /** Empty when the admin's details were erased. */
  postedBy: z.string().nullable(),
  /** Empty for a post to so few residents that a count would say who has read it. */
  seenBy: z.object({ seen: z.number(), readers: z.number() }).nullable(),
});

const post = z.object({
  id: z.number(),
  title: z.string(),
  text: z.string(),
  hasPhoto: z.boolean(),
  isPinned: z.boolean(),
  isImportant: z.boolean(),
  /** Days where the HOA is, such as `2027-01-02`. */
  postedOn: z.string(),
  editedOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  /** The person has not had it on their screen before. */
  isNew: z.boolean(),
  /** What the phases and blocks it is for are called. Empty for everyone or all residents. */
  places: z.array(z.string()),
  admin: adminFacts.optional(),
});
export type Post = z.infer<typeof post>;
export type AdminPost = Post & { readonly admin: z.infer<typeof adminFacts> };

const postPage = pageOf(post).extend({ today: z.string() });
export type PostPage = z.infer<typeof postPage>;

const newPostFacts = z.object({
  today: z.string(),
  readers: z.object({ everyone: z.number(), residents: z.number() }),
  importantLeft: z.number(),
});
export type NewPostFacts = z.infer<typeof newPostFacts>;

/** One phase, or the village when it has no phases, with the blocks in its lot names. */
const areaChoice = z.object({
  /** Empty for the lots that are in no area. */
  areaId: z.number().nullable(),
  name: z.string().nullable(),
  residents: z.number(),
  blocks: z.array(z.object({ block: z.string(), residents: z.number() })),
});
export type AreaChoice = z.infer<typeof areaChoice>;

const placeChoices = z.object({
  areas: z.array(areaChoice),
  lotsWithoutBlock: z.number(),
  guards: z.number(),
});
export type PlaceChoices = z.infer<typeof placeChoices>;

/** Where a post goes: a whole area when it has no block. */
export interface Place {
  readonly areaId: number | null;
  readonly block: string | null;
}

const linkView = z.object({ hoaName: z.string(), isStopped: z.boolean() });
export type StopLinkView = z.infer<typeof linkView>;

/** One page of posts, or of those with every word of the search in them. What is on it counts as seen by the person from then on. */
export function fetchPosts(
  part: 'showing' | 'ended',
  page: number,
  search: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    part,
    page: String(page),
    ...(search === '' ? {} : { search }),
  });
  return apiGet(`announcements?${query.toString()}`, postPage, signal);
}

export function fetchPost(id: string, signal: AbortSignal) {
  return apiGet(`announcements/${encodeURIComponent(id)}`, post, signal);
}

/** Where the photo of a post can be loaded from, for about a minute. */
export async function fetchPhotoUrl(id: number, signal: AbortSignal): Promise<string> {
  const { url } = await apiGet(
    `announcements/${String(id)}/photo`,
    z.object({ url: z.string() }),
    signal,
  );
  return url;
}

export function fetchNewPostFacts(signal: AbortSignal) {
  return apiGet('announcements/about-new', newPostFacts, signal);
}

/** The phases and blocks a new post can go to, with how many residents each has. */
export function fetchPlaceChoices(signal: AbortSignal) {
  return apiGet('announcements/places', placeChoices, signal);
}

/** Posts it at once. The answer is the id of the new post. */
export async function sendPost(form: FormData): Promise<number> {
  const response = await apiPost('announcements', form);
  return z.object({ id: z.number() }).parse(await readJson(response)).id;
}

export async function editPost(id: number, form: FormData): Promise<void> {
  await apiPatch(`announcements/${String(id)}`, form);
}

export async function pinPost(id: number, isPinned: boolean): Promise<void> {
  await apiPut(`announcements/${String(id)}/pin`, { isPinned });
}

export async function endPost(id: number): Promise<void> {
  await apiPost(`announcements/${String(id)}/end`);
}

export async function showPostAgain(id: number): Promise<void> {
  await apiPost(`announcements/${String(id)}/show`);
}

export async function deletePost(id: number): Promise<void> {
  await apiDelete(`announcements/${String(id)}`);
}

/** A Product Owner's look at the posts of an HOA. Each call is written to that HOA's audit trail. */
export function fetchSupportPosts(hoaId: string, page: number) {
  const query = new URLSearchParams({ page: String(page) });
  return apiGet(`hoas/${encodeURIComponent(hoaId)}/announcements?${query.toString()}`, postPage);
}

/**
 * What the link in an Important email says before anything is pressed. The
 * token goes in the body, never in an address (SEC-7).
 */
export async function lookAtStopLink(token: string): Promise<StopLinkView> {
  const response = await apiPost('announcement-emails/look', { token });
  return linkView.parse(await readJson(response));
}

/** Stops the emails of Important announcements for the person the link was sent to. */
export async function stopEmails(token: string): Promise<StopLinkView> {
  const response = await apiPost('announcement-emails/stop', { token });
  return linkView.parse(await readJson(response));
}
