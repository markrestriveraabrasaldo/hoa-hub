import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount, TEST_PASSWORD } from '../../test/accounts.js';
import { FakeJobsModule } from '../../test/fake-jobs.module.js';
import { FakeEmailSender } from '../../test/fake-email-sender.js';
import { openTestDatabase } from '../../test/test-database.js';
import { ConfigModule } from '../config/config.module.js';
import { EmailSender } from '../email/email-sender.js';
import { EmailModule } from '../email/email.module.js';
import { LoggingModule } from '../logging/logging.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AuthModule } from './auth.module.js';
import { accountCredentials, accounts, sessions } from './auth.schema.js';
import { AUTH, type Auth } from './auth.js';

const PASSWORD = 'made-up-test-password';

describe('the auth library on our tables', () => {
  const testDatabase = openTestDatabase();
  const { db } = testDatabase;
  let moduleRef: TestingModule;
  let auth: Auth;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule,
        LoggingModule,
        DatabaseModule,
        EmailModule,
        FakeJobsModule,
        AuthModule,
      ],
    })
      .overrideProvider(EmailSender)
      .useValue(new FakeEmailSender())
      .compile();
    auth = moduleRef.get<Auth>(AUTH);
  });

  beforeEach(async () => {
    await testDatabase.reset();
  });

  afterAll(async () => {
    await moduleRef.close();
    await testDatabase.close();
  });

  function signUp(password: string): Promise<unknown> {
    return auth.api.signUpEmail({
      body: { name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test', password },
    });
  }

  it('stores an account with an Argon2id hash and no readable password', async () => {
    await auth.api.signUpEmail({
      body: { name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test', password: PASSWORD },
    });

    const [account] = await db.select().from(accounts);
    const [credential] = await db
      .select()
      .from(accountCredentials)
      .where(eq(accountCredentials.ownerAccountId, account?.id ?? 0));
    expect(account).toMatchObject({
      name: 'Ana Reyes',
      email: 'ana.reyes@hoa-hub.test',
      emailVerified: false,
      isProductOwner: false,
    });
    expect(credential?.providerId).toBe('credential');
    expect(credential?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify([account, credential])).not.toContain(PASSWORD);
  });

  it('ignores a Product Owner flag sent with a sign-up', async () => {
    const body = { name: 'Ana Reyes', email: 'ana.reyes@hoa-hub.test', password: PASSWORD };

    await auth.api.signUpEmail({ body: { ...body, isProductOwner: true } as typeof body });

    const rows = await db.select().from(accounts);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.isProductOwner).toBe(false);
  });

  describe('password rules', () => {
    it('accepts a 12-character password that is not common', async () => {
      await signUp('tuba-lake-47');

      await expect(db.$count(accounts)).resolves.toBe(1);
    });

    it('rejects a 9-character password and says the minimum is 10', async () => {
      await expect(signUp('tuba-la47')).rejects.toMatchObject({
        body: { code: 'PASSWORD_TOO_SHORT', message: 'Use at least 10 characters.' },
      });
      await expect(db.$count(accounts)).resolves.toBe(0);
    });

    it('rejects "password123456" as too common', async () => {
      await expect(signUp('password123456')).rejects.toMatchObject({
        body: {
          code: 'PASSWORD_TOO_COMMON',
          message: 'That password is too common. Choose one that is harder to guess.',
        },
      });
      await expect(db.$count(accounts)).resolves.toBe(0);
    });
  });

  it('stores a session without a network address or a browser name', async () => {
    const { email } = await createAccount(auth, db, 'Ana Reyes');
    await auth.api.signInEmail({
      body: { email, password: TEST_PASSWORD },
      headers: new Headers({
        'user-agent': 'Made-up Browser 1.0',
        'x-forwarded-for': '203.0.113.9',
      }),
    });

    const [session] = await db.select().from(sessions);
    expect(session).toBeDefined();
    expect(session?.ipAddress).toBeNull();
    expect(session?.userAgent).toBeNull();
  });
});
