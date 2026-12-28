import { Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, type Database } from '../database/database.js';
import { AUTH, createAuth } from './auth.js';
import { HoaScope } from './hoa-scope.js';

/** The add-auth module: accounts, sign-in, memberships and the audit trail. */
@Module({
  providers: [
    {
      provide: AUTH,
      inject: [DATABASE, AppConfig],
      useFactory: (db: Database, config: AppConfig) => createAuth(db, config),
    },
    HoaScope,
  ],
  exports: [AUTH, HoaScope],
})
export class AuthModule {}
