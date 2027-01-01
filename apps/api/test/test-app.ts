import { type INestApplication, Logger, type LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AUTH, type Auth } from '../src/auth/auth.js';
import { PAGE_HOA_HEADER } from '../src/auth/access.guard.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { ConfigModule } from '../src/config/config.module.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { EmailSender } from '../src/email/email-sender.js';
import { EmailModule } from '../src/email/email.module.js';
import { ErrorsModule } from '../src/errors/errors.module.js';
import { FileStorage } from '../src/files/file-storage.js';
import { FilesModule } from '../src/files/files.module.js';
import type { Job } from '../src/jobs/scheduled-jobs.js';
import { LoggingModule } from '../src/logging/logging.module.js';
import { MapPicturesService } from '../src/map/map-pictures.service.js';
import { MapVisitorAccess } from '../src/map/map-visitor-access.js';
import { GatePassModule } from '../src/gate-pass/gate-pass.module.js';
import { ForgottenCheckOutsService } from '../src/gate-pass/forgotten-check-outs.service.js';
import { LateApprovalsService } from '../src/gate-pass/late-approvals.service.js';
import { VisitorPrivacyService } from '../src/gate-pass/visitor-privacy.service.js';
import { NotificationsService } from '../src/gate-pass/notifications.service.js';
import { MapModule } from '../src/map/map.module.js';
import { BillingJobService } from '../src/payments/billing-job.service.js';
import { PaymentMailerService } from '../src/payments/payment-mailer.service.js';
import { PaymentsModule } from '../src/payments/payments.module.js';
import { PushDeliveryService } from '../src/push/push-delivery.service.js';
import { PushSender } from '../src/push/push-sender.js';
import { PushModule } from '../src/push/push.module.js';
import { SiteModule } from '../src/site/site.module.js';
import { ReceiptsService } from '../src/payments/receipts.service.js';
import { AnnouncementMailerService } from '../src/announcements/announcement-mailer.service.js';
import { AnnouncementsModule } from '../src/announcements/announcements.module.js';
import { AnnouncementsService } from '../src/announcements/announcements.service.js';
import { FeaturesModule } from '../src/features/features.module.js';
import { FakeFileStorage } from './fake-file-storage.js';
import { FakeEmailSender } from './fake-email-sender.js';
import { FakeJobsModule, FakeScheduledJobs } from './fake-jobs.module.js';
import { FakePushSender } from './fake-push-sender.js';

/** The PWA's address in tests, from `vitest.config.ts`. */
export const APP_ORIGIN = 'http://localhost:5173';

/** One answer from the backend, as a browser would get it. */
export interface Answer {
  readonly status: number;
  readonly body: unknown;
  /** The `Cookie` header a browser would send after this answer. */
  readonly cookie: string;
  readonly setCookie: readonly string[];
  /** Where a redirect points. The test client never follows one. */
  readonly location: string | null;
}

export interface SendOptions {
  /** Sent as JSON, or as a form when it is a `FormData` or a `URLSearchParams`. */
  readonly body?: unknown;
  readonly cookie?: string;
  /** Left out, the request comes from the PWA. `null` sends no `Origin` at all. */
  readonly origin?: string | null;
  /** The HOA that the page shows, as the app says it with every request. */
  readonly pageHoa?: number;
  /** `false` goes on while the app may still be sending to phones. */
  readonly untilPushed?: boolean;
}

/** Keeps every log line, to check what a request writes to the log. */
class RecordingLogger implements LoggerService {
  readonly lines: string[] = [];

  log(message: unknown): void {
    this.lines.push(String(message));
  }

  warn(message: unknown): void {
    this.lines.push(String(message));
  }

  error(message: unknown): void {
    this.lines.push(String(message));
  }
}

/** The backend, listening on a free port, with the fake email sender. */
export interface TestApp {
  readonly auth: Auth;
  /** What the app tried to email. Empty it in `beforeEach`. */
  readonly emails: FakeEmailSender;
  /** What the app tried to send to phones. Empty it in `beforeEach`. */
  readonly pushes: FakePushSender;
  /** The files the app keeps. Empty it in `beforeEach`. */
  readonly files: FakeFileStorage;
  /** The jobs that would run every hour, by name. */
  readonly hourlyJobs: ReadonlyMap<string, Job>;
  /** Runs the billing job as if it were this moment. */
  runBilling(now: Date): Promise<void>;
  /** Sends the payment emails that failed before as if it were this moment. */
  retryPaymentEmails(now: Date): Promise<void>;
  /** Sends the emails about gates that failed before as if it were this moment. */
  retryGateEmails(now: Date): Promise<void>;
  /** Closes the visits whose pass ended as if it were this moment. */
  closeVisits(now: Date): Promise<void>;
  /** Tells who made a pass that nobody approved in time, as if it were this moment. */
  closeLateApprovals(now: Date): Promise<void>;
  /** Erases and deletes what is old about visitors, as if it were this moment. */
  forgetVisitors(now: Date): Promise<void>;
  /** Deletes the receipts that are due as if it were this moment. */
  cleanUpReceipts(now: Date): Promise<void>;
  /** Deletes the map pictures that are due as if it were this moment. */
  cleanUpMapPictures(now: Date): Promise<void>;
  /** Sends the announcement emails that wait as if it were this moment. */
  retryAnnouncementEmails(now: Date): Promise<void>;
  /** Done when the emails of the posts so far have been tried. */
  announcementEmailsTried(): Promise<void>;
  /** Removes the photos of announcements that were left behind as if it were this moment. */
  cleanUpAnnouncementPhotos(now: Date): Promise<void>;
  /** Sends the notifications that wait for phones as if it were this moment. */
  sendWaitingPushes(now: Date): Promise<void>;
  /** Every log line written so far. Empty it in `beforeEach`. */
  readonly logged: string[];
  /** Sends a request to a path under `/api`, such as `auth/sign-in`. */
  send(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    path: string,
    options?: SendOptions,
  ): Promise<Answer>;
  /** Downloads a file, such as a report. */
  download(
    path: string,
    cookie: string,
  ): Promise<{ status: number; headers: Headers; text: string }>;
  close(): Promise<void>;
}

/**
 * Starts the feature modules the way the real app runs it: over HTTP, behind the
 * guard, the input pipe and the error filter. Call `close` in `afterAll`.
 *
 * `visitorAccess` stands in for the passes that a visitor's link opens.
 */
export async function startTestApp({
  visitorAccess,
}: { readonly visitorAccess?: MapVisitorAccess } = {}): Promise<TestApp> {
  const emails = new FakeEmailSender();
  const files = new FakeFileStorage();
  const pushes = new FakePushSender();
  const logger = new RecordingLogger();
  const builder = Test.createTestingModule({
    imports: [
      ConfigModule,
      LoggingModule,
      DatabaseModule,
      EmailModule,
      FilesModule,
      FakeJobsModule,
      ErrorsModule,
      AuthModule,
      PaymentsModule,
      MapModule,
      GatePassModule,
      SiteModule,
      AnnouncementsModule,
      PushModule,
      FeaturesModule,
    ],
  })
    .overrideProvider(EmailSender)
    .useValue(emails)
    .overrideProvider(PushSender)
    .useValue(pushes)
    .overrideProvider(FileStorage)
    .useValue(files);
  if (visitorAccess !== undefined) {
    builder.overrideProvider(MapVisitorAccess).useValue(visitorAccess);
  }
  const moduleRef = await builder.compile();
  const app: INestApplication = moduleRef.createNestApplication();
  await app.listen(0);
  const baseUrl = await app.getUrl();
  const delivery = moduleRef.get(PushDeliveryService, { strict: false });
  Logger.overrideLogger(logger);

  return {
    auth: moduleRef.get<Auth>(AUTH),
    emails,
    pushes,
    files,
    hourlyJobs: moduleRef.get(FakeScheduledJobs).hourly,
    runBilling: (now) => moduleRef.get(BillingJobService, { strict: false }).run(now),
    retryPaymentEmails: (now) => moduleRef.get(PaymentMailerService, { strict: false }).retry(now),
    retryGateEmails: (now) => moduleRef.get(NotificationsService, { strict: false }).retry(now),
    closeVisits: (now) => moduleRef.get(ForgottenCheckOutsService, { strict: false }).close(now),
    closeLateApprovals: (now) => moduleRef.get(LateApprovalsService, { strict: false }).close(now),
    forgetVisitors: (now) => moduleRef.get(VisitorPrivacyService, { strict: false }).forget(now),
    cleanUpReceipts: (now) => moduleRef.get(ReceiptsService, { strict: false }).cleanUp(now),
    cleanUpMapPictures: (now) => moduleRef.get(MapPicturesService, { strict: false }).cleanUp(now),
    retryAnnouncementEmails: (now) =>
      moduleRef.get(AnnouncementMailerService, { strict: false }).retry(now),
    announcementEmailsTried: () =>
      moduleRef.get(AnnouncementMailerService, { strict: false }).whenSent(),
    cleanUpAnnouncementPhotos: (now) =>
      moduleRef.get(AnnouncementsService, { strict: false }).cleanUpPhotos(now),
    sendWaitingPushes: (now) => delivery.sendDue(now),
    logged: logger.lines,
    async send(method, path, options = {}) {
      const headers = new Headers();
      if (options.origin !== null) {
        headers.set('origin', options.origin ?? APP_ORIGIN);
      }
      if (options.cookie !== undefined) {
        headers.set('cookie', options.cookie);
      }
      if (options.pageHoa !== undefined) {
        headers.set(PAGE_HOA_HEADER, String(options.pageHoa));
      }
      const { body } = options;
      // `fetch` names the type of a form itself, also of the plain kind an email program sends.
      const isForm = body instanceof FormData || body instanceof URLSearchParams;
      if (body !== undefined && !isForm) {
        headers.set('content-type', 'application/json');
      }
      const response = await fetch(`${baseUrl}/${path}`, {
        method,
        headers,
        redirect: 'manual',
        ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
      });
      const text = await response.text();
      if (options.untilPushed !== false) {
        // The app answers first and looks for what to send to phones afterwards. A test does
        // not go on before that is done, or it would run into the next test.
        await delivery.whenSent();
      }
      const setCookie = response.headers.getSetCookie();
      return {
        status: response.status,
        body: text === '' ? undefined : (JSON.parse(text) as unknown),
        setCookie,
        location: response.headers.get('location'),
        cookie: setCookie.map((value) => value.split(';')[0]).join('; '),
      };
    },
    async download(path, cookie) {
      const response = await fetch(`${baseUrl}/${path}`, { headers: { cookie } });
      // `text()` would drop the mark at the start that a spreadsheet needs.
      const text = Buffer.from(await response.arrayBuffer()).toString('utf8');
      return { status: response.status, headers: response.headers, text };
    },
    async close() {
      Logger.overrideLogger(false);
      await app.close();
    },
  };
}
