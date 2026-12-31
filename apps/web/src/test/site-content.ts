import type { SiteContent } from '../hooks/use-site.ts';

const titled = (name: string, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    title: `${name} ${String(index + 1)}`,
    text: `About ${name.toLowerCase()} ${String(index + 1)}.`,
  }));

/** Made-up public pages, with every field the real ones have. */
export const SITE_CONTENT: SiteContent = {
  details: {
    name: 'Maple Grove App',
    runBy: 'Example Homes Software',
    supportEmail: 'help@example.com',
    officer: 'Dana Cruz',
    address: '12 Sample Street, Sample City',
  },
  home: {
    title: 'Your village, in one app',
    lead: 'One place for {app name}.',
    quote: 'Everyday village life',
    statement: 'An association and its residents share one record.',
    audience: 'Made for residents, officers and guards.',
    ideaTitle: 'Everyone knows *where things stand*',
    ideaText: 'The association keeps the record.',
    whoTitle: 'Made for everyone',
    who: titled('Group', 3),
    trustTitle: 'Built around your association',
    trust: titled('Promise', 4),
    dues: titled('Dues card', 3),
    visitors: titled('Visit step', 3),
    map: titled('Map view', 3),
    officersTitle: 'The app is your office too',
    officersLine: 'Three jobs, one place',
    officers: titled('Officer job', 3).map((job) => ({ ...job, tags: 'One, Two, Three' })),
    joinTitle: 'Come on in',
    joinSteps: ['Ask your HOA for its join link.', 'Pick your lot.', 'Your HOA approves you.'],
    notYet: 'Not using it yet? Write to {support email}.',
    whyTitle: 'Why we ask for your details',
    why: 'Your HOA needs to know that you live there.',
    footLine: 'For homeowners associations.',
  },
  privacy: [
    {
      title: 'In short',
      text: '- We keep what your HOA needs.\n- We do not sell your details.',
      isFact: false,
    },
    {
      title: 'What we keep',
      text: '= Your home: Your HOA and your lot\nAsk {data protection officer} at {support email}.',
      isFact: true,
    },
  ],
  terms: [
    { title: 'Your account', text: 'Use your own account for {app name}.', isFact: false },
    { title: 'Emergencies', text: 'This app is not for emergencies.', isFact: false },
  ],
};

/** What `GET site` answers once a Product Owner has put the pages live. */
export const LIVE_SITE = { site: { content: SITE_CONTENT, policyAt: '2026-12-15T04:00:00.000Z' } };
