import { type SiteContent, siteContentSchema } from '../../hooks/use-site.ts';

/** One text the owner can change: where it is in the content, what the screen calls it, and how long it may be. */
export interface Field {
  /** Such as `home.who.0.title`. The backend names a wrong field the same way. */
  readonly path: string;
  readonly label: string;
  /** Left out, it is one line. */
  readonly isLong?: boolean;
  readonly max: number;
  readonly hint?: string;
}

const LINE = 120;
const TEXT = 700;

const pair = (path: string, name: string): Field[] => [
  { path: `${path}.title`, label: `${name}, title`, max: LINE },
  { path: `${path}.text`, label: `${name}, text`, isLong: true, max: TEXT },
];
const pairs = (path: string, names: readonly string[]): Field[] =>
  names.flatMap((name, index) => pair(`${path}.${String(index)}`, name));

/** The details of who runs the app. The pages fill them in where a text says `{app name}` and the like. */
export const DETAIL_FIELDS: readonly Field[] = [
  { path: 'details.name', label: 'App name', max: 40 },
  { path: 'details.runBy', label: 'Run by', max: LINE, hint: 'Your name or your company.' },
  { path: 'details.supportEmail', label: 'Support email', max: 254 },
  { path: 'details.officer', label: 'Data protection officer', max: LINE },
  { path: 'details.address', label: 'Address', isLong: true, max: 300 },
];

/** The texts of the home page, in the order they come on it. The limits are the backend's. */
export const HOME_GROUPS: readonly { readonly title: string; readonly fields: readonly Field[] }[] =
  [
    {
      title: 'The first screen',
      fields: [
        { path: 'home.title', label: 'Big line at the top', max: 60 },
        { path: 'home.lead', label: 'Text beside it', isLong: true, max: 300 },
      ],
    },
    {
      title: 'The sentence under it',
      fields: [
        { path: 'home.quote', label: 'Line above the photos', max: LINE },
        { path: 'home.statement', label: 'The sentence', isLong: true, max: 300 },
        { path: 'home.audience', label: 'Small text under it', isLong: true, max: 300 },
      ],
    },
    {
      title: 'The idea',
      fields: [
        {
          path: 'home.ideaTitle',
          label: 'Heading',
          max: 160,
          hint: 'Put a * before and after words to slant them.',
        },
        { path: 'home.ideaText', label: 'Text under it', isLong: true, max: 300 },
      ],
    },
    {
      title: 'Who it is for',
      fields: [
        { path: 'home.whoTitle', label: 'Heading', max: LINE },
        ...pairs('home.who', ['First group', 'Second group', 'Third group']),
      ],
    },
    {
      title: 'What you can count on',
      fields: [
        { path: 'home.trustTitle', label: 'Heading', max: LINE },
        ...pairs('home.trust', ['First box', 'Second box', 'Third box', 'Fourth box']),
      ],
    },
    { title: 'Dues', fields: pairs('home.dues', ['First card', 'Second card', 'Third card']) },
    {
      title: 'Visitors',
      fields: pairs('home.visitors', ['First step', 'Second step', 'Third step']),
    },
    { title: 'The map', fields: pairs('home.map', ['From above', 'At the gate', 'At the door']) },
    {
      title: 'For HOA officers',
      fields: [
        { path: 'home.officersTitle', label: 'Heading', max: LINE },
        { path: 'home.officersLine', label: 'Line on the large photo', max: 60 },
        ...['First slide', 'Second slide', 'Third slide'].flatMap((name, index): Field[] => [
          ...pair(`home.officers.${String(index)}`, name),
          {
            path: `home.officers.${String(index)}.tags`,
            label: `${name}, short words`,
            max: LINE,
            hint: 'With a comma between them.',
          },
        ]),
      ],
    },
    {
      title: 'How to join',
      fields: [
        { path: 'home.joinTitle', label: 'Heading', max: 60 },
        ...['First step', 'Second step', 'Third step'].map((label, index): Field => ({
          path: `home.joinSteps.${String(index)}`,
          label,
          max: 160,
        })),
        {
          path: 'home.notYet',
          label: 'For an HOA that does not use the app yet',
          isLong: true,
          max: 400,
        },
      ],
    },
    {
      title: 'Why we ask for your details',
      fields: [
        { path: 'home.whyTitle', label: 'Heading', max: LINE },
        { path: 'home.why', label: 'Text', isLong: true, max: 2000 },
      ],
    },
    {
      title: 'The foot of the page',
      fields: [{ path: 'home.footLine', label: 'Line under the name', max: 160 }],
    },
  ];

/** The limits of one part of the privacy policy or the terms. */
export const PART_TITLE_MAX = LINE;
export const PART_TEXT_MAX = 6000;

const isHolder = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** The text at a path such as `home.who.0.title`. */
export function textAt(content: SiteContent, path: string): string {
  let at: unknown = content;
  for (const key of path.split('.')) {
    at = isHolder(at) ? Reflect.get(at, key) : undefined;
  }
  return typeof at === 'string' ? at : '';
}

/** The content with another text at a path. The content it was given stays as it is. */
export function withTextAt(content: SiteContent, path: string, text: string): SiteContent {
  const next: unknown = structuredClone(content);
  const keys = path.split('.');
  let at = next;
  for (const key of keys.slice(0, -1)) {
    at = isHolder(at) ? Reflect.get(at, key) : undefined;
  }
  const last = keys.at(-1);
  if (isHolder(at) && last !== undefined) {
    Reflect.set(at, last, text);
  }
  // Checked instead of trusted, so a wrong path cannot add a field the pages do not have.
  const checked = siteContentSchema.safeParse(next);
  return checked.success ? checked.data : content;
}

/** Whether two versions of the content say the same. Both come from the same schema, so their fields are in the same order. */
export function isSame(one: SiteContent, other: SiteContent): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}
