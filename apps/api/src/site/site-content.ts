import { z } from 'zod';
import { emailSchema } from '../auth/auth-input.js';

/** One line, such as a heading. */
const line = (max = 120) => z.string().trim().max(max, `Use at most ${max} characters.`);
/** A paragraph or two. */
const text = (max = 700) => z.string().trim().max(max, `Use at most ${max} characters.`);

const titledSchema = z.strictObject({ title: line(), text: text() });
const three = <T extends z.ZodType>(item: T) => z.array(item).length(3);

/** Who runs the app. A draft may leave these empty. A version that goes live may not. */
const detailsSchema = z.strictObject({
  name: line(40),
  runBy: line(),
  supportEmail: z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), emailSchema], 'Enter a valid email address.')),
  officer: line(),
  address: text(300),
});

/** Every text of the home page. Its layout, photos and sample pictures are in the PWA. */
const homeSchema = z.strictObject({
  title: line(60),
  lead: text(300),
  quote: line(),
  statement: text(300),
  audience: text(300),
  ideaTitle: line(160),
  ideaText: text(300),
  whoTitle: line(),
  who: three(titledSchema),
  trustTitle: line(),
  trust: z.array(titledSchema).length(4),
  dues: three(titledSchema),
  visitors: three(titledSchema),
  map: three(titledSchema),
  officersTitle: line(),
  officersLine: line(60),
  officers: three(z.strictObject({ title: line(), text: text(), tags: line() })),
  joinTitle: line(60),
  joinSteps: three(line(160)),
  notYet: text(400),
  whyTitle: line(),
  why: text(2000),
  footLine: line(160),
});

/** One part of the privacy policy or the terms, with a heading. */
const partSchema = z.strictObject({
  title: line(),
  text: text(6000),
  /** It says what the app really does, so its words have to stay true. */
  isFact: z.boolean(),
});
const partsSchema = z.array(partSchema).min(1, 'Keep at least one part.').max(30);

/** Everything a Product Owner can change on the public pages (Decision 2). */
export const siteContentSchema = z.strictObject({
  details: detailsSchema,
  home: homeSchema,
  privacy: partsSchema,
  terms: partsSchema,
});

export type SiteContent = z.infer<typeof siteContentSchema>;
export type SiteDetails = SiteContent['details'];

/** What each detail is called, where the screen says that one is still empty. */
export const DETAIL_NAMES: readonly (readonly [keyof SiteDetails, string])[] = [
  ['name', 'the app name'],
  ['runBy', 'who runs the app'],
  ['supportEmail', 'the support email'],
  ['officer', 'the data protection officer'],
  ['address', 'the address'],
];

/** Whether two pieces of content say the same, whatever order their fields are stored in. */
export function isSameContent(one: unknown, other: unknown): boolean {
  if (Array.isArray(one) || Array.isArray(other)) {
    return (
      Array.isArray(one) &&
      Array.isArray(other) &&
      one.length === other.length &&
      one.every((item, index) => isSameContent(item, other[index]))
    );
  }
  if (isRecord(one) && isRecord(other)) {
    const keys = Object.keys(one);
    return (
      keys.length === Object.keys(other).length &&
      keys.every((key) => key in other && isSameContent(one[key], other[key]))
    );
  }
  return one === other;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
