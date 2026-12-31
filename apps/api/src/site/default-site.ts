import type { SiteContent } from './site-content.js';

const part = (title: string, lines: readonly string[], isFact = false) => ({
  title,
  text: lines.join('\n'),
  isFact,
});

/**
 * What a Product Owner starts from. The texts say what the proposals say the
 * app does: change them here when a proposal changes that. A `{…}` is filled in
 * from the details where the text is shown (Decision 3).
 */
export const DEFAULT_SITE: SiteContent = {
  details: { name: '', runBy: '', supportEmail: '', officer: '', address: '' },
  home: {
    title: 'Your village, in one app',
    lead: 'One well-kept place where a homeowners association and its residents handle the business of living together.',
    quote: 'Everyday village life, in one place',
    statement:
      'A homeowners association and its residents share one orderly place for the business of the village, so everyone works from the same record.',
    audience:
      'It is made for the people who live there, the officers who run the association and the guards at the gate. Each sees only what their part needs.',
    ideaTitle: 'In a well-run village, everyone knows *where things stand*',
    ideaText: 'The association keeps the record. Each resident sees their own part of it.',
    whoTitle: 'Made for everyone who has a part in the village',
    who: [
      {
        title: 'Residents',
        text: 'See what your lot owes and send proof of payment. Invite your visitors, find any lot on the map, and reach the office when you need it.',
      },
      {
        title: 'HOA officers',
        text: 'Approve who joins, keep track of dues and receipts, set up the gates and the guards, and keep a record of each decision.',
      },
      {
        title: 'Guards',
        text: 'Check a visitor’s pass at the gate and see which lot they are headed to. Residents’ names and phone numbers stay private.',
      },
    ],
    trustTitle: 'Built around how an association already works',
    trust: [
      {
        title: 'Your HOA stays in charge',
        text: 'The association sets the dues, approves who joins and decides who may come in. The app keeps the record. It never moves anyone’s money.',
      },
      {
        title: 'Privacy by default',
        text: 'Guards see a lot number, not a name or a phone number. The map shows lots and streets, never who lives where.',
      },
      {
        title: 'Only people your HOA approves',
        text: 'Residents join through the association’s own link and wait for approval. Each association’s records are kept apart from every other’s.',
      },
      {
        title: 'A record of what happened',
        text: 'Payments, passes and approvals stay on record, so a question asked later still has an answer.',
      },
    ],
    dues: [
      {
        title: 'Your bill comes on the first',
        text: 'Each lot gets its bill on the 1st of the month, due on the 15th. You see what is paid and what is still owed.',
      },
      {
        title: 'Pay your HOA, then show the receipt',
        text: 'Pay your HOA the way you already do. Then send a photo of the receipt or its reference number, and the office confirms it. The app never moves your money.',
      },
      {
        title: 'The office is one tap away',
        text: 'Your HOA office’s phone, email and hours are in the app. The bell tells you when a visitor is let in or a payment is confirmed.',
      },
    ],
    visitors: [
      {
        title: 'You make a pass',
        text: 'Say who is coming, when, and through which gate. Your visitor gets a link with a QR code, and doesn’t need the app.',
      },
      {
        title: 'The guard scans it',
        text: 'The guard’s phone says if the pass is good at that gate. The guard checks an ID, and only the kind of ID is kept.',
      },
      {
        title: 'You know they’re here',
        text: 'The app tells you the moment they are let in, so you can meet them at the door.',
      },
    ],
    map: [
      {
        title: 'Find any lot',
        text: 'Every lot, gate and shared place of your village is on the map. Your HOA draws it, so it matches your real streets.',
      },
      {
        title: 'From the gate',
        text: 'A visitor’s pass opens the way from the gate to your lot, and nothing else. The guard sees the same way.',
      },
      {
        title: 'To the right door',
        text: 'Lots show their numbers, never who lives there. Yours is marked “Your home”.',
      },
    ],
    officersTitle: 'If you run the HOA, the app is your office too',
    officersLine: 'Three jobs, one place',
    officers: [
      {
        title: 'You decide who joins',
        text: 'Residents ask to join through your HOA’s link and pick their lot. They see nothing of the village until you approve them.',
        tags: 'Join link, Approvals, Lots and members',
      },
      {
        title: 'Every receipt comes to you',
        text: 'Set the monthly dues and see which lots have paid. Check each payment against your own records, then approve or reject it.',
        tags: 'Monthly bills, Receipts, Lots that are behind',
      },
      {
        title: 'Your guards work from the same list',
        text: 'Invite your guards and set up your gates. Passes that need your approval wait for you, and each decision is kept in the audit trail.',
        tags: 'Guards, Gates, Audit trail',
      },
    ],
    joinTitle: 'Come on in',
    joinSteps: [
      'Ask your HOA for its join link.',
      'Pick your lot, and fill in your name and email.',
      'Your HOA approves you, and you can sign in.',
    ],
    notYet:
      'Your HOA doesn’t use it yet? If you are one of its officers, write to {support email} and we’ll set up your village with you.',
    whyTitle: 'Why we ask for your details',
    why: [
      'Your HOA needs your name, email and lot to know that you live there, and to send you news about your visitors and your dues.',
      'If you sign in with Google, we get your name and email address from Google, and nothing else from your Google account.',
      'We don’t sell your details or show ads.',
    ].join('\n'),
    footLine: 'Visitor passes, dues, the map and the HOA office, for homeowners associations.',
  },
  privacy: [
    part('In short', [
      '- We keep what your HOA needs: who you are, your lot, your visitors and your dues.',
      '- We don’t sell your details, show ads or follow you around.',
      '- Names of visitors are erased after 90 days.',
      '- You can ask to see, correct or erase what is kept about you.',
    ]),
    part('Who is responsible', [
      'Your homeowners association (HOA) decides who may join, what the dues are and how the gates work. It is responsible for the details of its residents. {app name} is run by {run by}, who keeps those details for your HOA and runs the app.',
      'For most questions about your details, ask your HOA first.',
    ]),
    part(
      'What we keep',
      [
        '= Your account: Your name, email address, and your mobile number if you give one. Your password is stored scrambled, so nobody can read it.',
        '= Your home: Your HOA, your lot, and whether you are the owner or a tenant.',
        '= Your visitors: Their name, the kind of visit, how many people, the times, and a note or plate number if you add them. We never keep an ID number or a photo of an ID.',
        '= Your dues: Bills, payments, reference numbers, refunds and the photo of your receipt.',
      ],
      true,
    ),
    part(
      'If you sign in with Google',
      [
        'We get your name, your email address and the number Google uses for your account. We use them only to make your account and to sign you in.',
        'We don’t use what we get for ads, we don’t sell it, and we don’t use it to train AI.',
      ],
      true,
    ),
    part(
      'Companies that help us',
      [
        '= Render: Runs the app and its database, in Singapore.',
        '= Cloudflare: Keeps the receipt photos and map pictures.',
        '= Resend: Sends our emails.',
        '= Google: Only if you sign in with Google.',
        '= OpenFreeMap: Sends the street map to your browser.',
      ],
      true,
    ),
    part(
      'How long we keep it',
      [
        '= Names of visitors: Erased 90 days after the pass ends.',
        '= The visit itself: Deleted 1 year after the pass ends.',
        '= Receipt photos: Deleted when the payment is approved, or 30 days after it is rejected or cancelled.',
        '= Bills and payments: Kept, because your HOA needs them for its books.',
      ],
      true,
    ),
    part('Your rights', [
      'The Data Privacy Act of 2012 gives you the right to:',
      '- know what is kept about you, and get a copy',
      '- have mistakes corrected',
      '- object to how your details are used',
      '- have them erased or blocked, when the law allows it',
      'You can also complain to the National Privacy Commission at privacy.gov.ph.',
    ]),
    part('Contact', [
      'Write to {support email}. Our data protection officer is {data protection officer}, at {address}.',
    ]),
  ],
  terms: [
    part('In short', [
      '- Use your own account and real details.',
      '- Your HOA sets the rules, the dues and who may join.',
      '- The app never takes your money.',
    ]),
    part('What this app is', [
      '{app name} helps homeowners associations (HOAs) with gate passes, dues and a map of the village. It is run by {run by}. By using it you agree to these terms.',
    ]),
    part('Your account', [
      '- Use your real name and your own lot. Your HOA decides who may join, and can end your access.',
      '- Keep your password to yourself.',
      '- Tell your HOA when you move out.',
    ]),
    part(
      'Dues and payments',
      [
        '- Your HOA sets the dues. Ask it when you think a bill is wrong.',
        '- You pay your HOA directly, then send your receipt here.',
        '- A payment counts once your HOA approves it.',
      ],
      true,
    ),
    part('Emergencies', ['This app is not for emergencies. Call your guards, or 911.']),
    part('The law and contact', [
      'Philippine law applies. For questions, write to {support email}.',
    ]),
  ],
};
