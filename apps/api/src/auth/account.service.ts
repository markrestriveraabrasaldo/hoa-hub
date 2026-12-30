import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.js';
import { NotFoundError } from '../errors/app-errors.js';
import { accountCredentials, accounts } from './auth.schema.js';
import { GOOGLE_CREDENTIAL, PASSWORD_CREDENTIAL } from './password-credential.js';

/** What someone sees about their own account. */
export interface OwnAccount {
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
  /** The ways of signing in that this account has used or set up. */
  readonly signsInWith: { readonly google: boolean; readonly password: boolean };
}

@Injectable()
export class AccountService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Which ways there are, and never the hash or Google's id for the person. */
  async own(accountId: number): Promise<OwnAccount> {
    const [[account], credentials] = await Promise.all([
      this.db
        .select({ name: accounts.name, email: accounts.email, phone: accounts.phone })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .limit(1),
      this.db
        .select({ provider: accountCredentials.providerId })
        .from(accountCredentials)
        .where(eq(accountCredentials.ownerAccountId, accountId)),
    ]);
    if (account === undefined) {
      throw new NotFoundError();
    }
    const has = (provider: string) => credentials.some((row) => row.provider === provider);
    return {
      ...account,
      signsInWith: { google: has(GOOGLE_CREDENTIAL), password: has(PASSWORD_CREDENTIAL) },
    };
  }
}
