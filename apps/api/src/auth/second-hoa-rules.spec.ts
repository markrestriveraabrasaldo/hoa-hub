import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Type } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { AnnouncementsModule } from '../announcements/announcements.module.js';
import { FeaturesModule } from '../features/features.module.js';
import { GatePassModule } from '../gate-pass/gate-pass.module.js';
import { MapModule } from '../map/map.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { PushModule } from '../push/push.module.js';
import { SiteModule } from '../site/site.module.js';
import { ABOUT_THE_ACCOUNT } from './access.js';
import { AuthModule } from './auth.module.js';

const SOURCE = fileURLToPath(new URL('..', import.meta.url));

/**
 * Files that look for a membership by the account it belongs to. Since an
 * account can be in several HOAs, each of them also has to say which HOA, or to
 * be about the account itself. Look at that before you add a file here.
 */
const LOOKS_BY_ACCOUNT = {
  'about one HOA, by `data.owns`, or by the HOA of the row next to it': [
    'announcements/announcement-mailer.service.ts',
    'announcements/announcements.service.ts',
    'auth/audit-trail.service.ts',
    'auth/hoa-contact.service.ts',
    'auth/member-requests.service.ts',
    'auth/members.service.ts',
    'auth/people.ts',
    'auth/request-deadlines.service.ts',
    'gate-pass/gates.service.ts',
    'gate-pass/notifications.service.ts',
    'payments/billing-job.service.ts',
    'payments/payment-mailer.service.ts',
    'push/push-delivery.service.ts',
    'seed/seed-passes.ts',
  ],
  'about the account, and so about all of its HOAs': [
    'auth/access-ended.ts',
    'auth/add-place.ts',
    'auth/audit.ts',
    'auth/caller.ts',
    'auth/invites.service.ts',
    'auth/join-request.ts',
    'auth/leaving.service.ts',
    'auth/places.service.ts',
    'site/site.service.ts',
  ],
};

/** The only routes that work from a page of another HOA than the one that is open (design Decision 3). */
const ABOUT_THE_ACCOUNT_ROUTES = [
  'InvitesController.acceptSignedIn',
  'JoinLinksController.askToJoin',
  'PasswordChangeController.change',
  'PlacesController.open',
  'SignInCodeController',
  'SignInController.me',
  'SignInController.signOut',
];

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

/** What keeps an account in several HOAs safe as the code grows (add-second-hoa). */
describe('one account in several HOAs', () => {
  it('has no file that finds a membership by its account, outside the list', () => {
    const found = sourceFiles(SOURCE)
      .filter((path) => /memberships\.accountId/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SOURCE, path).replaceAll('\\', '/'));

    expect(found.toSorted()).toEqual(Object.values(LOOKS_BY_ACCOUNT).flat().toSorted());
  });

  it('has no other route outside the check of the HOA that a page shows', () => {
    const reflector = new Reflector();
    const controllers = [
      AuthModule,
      AnnouncementsModule,
      FeaturesModule,
      GatePassModule,
      MapModule,
      PaymentsModule,
      PushModule,
      SiteModule,
    ].flatMap((module) => reflector.get<Type[] | undefined>('controllers', module) ?? []);

    const marked = controllers.flatMap((controller) => [
      ...(reflector.get(ABOUT_THE_ACCOUNT, controller) === undefined ? [] : [controller.name]),
      ...Object.entries(Object.getOwnPropertyDescriptors(controller.prototype)).flatMap(
        ([name, { value }]: [string, PropertyDescriptor]) =>
          name !== 'constructor' &&
          typeof value === 'function' &&
          Reflect.hasMetadata(ABOUT_THE_ACCOUNT, value)
            ? [`${controller.name}.${name}`]
            : [],
      ),
    ]);

    expect(marked.toSorted()).toEqual(ABOUT_THE_ACCOUNT_ROUTES);
  });
});
