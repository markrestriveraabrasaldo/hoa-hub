import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Public } from './access.js';
import {
  emailSchema,
  linkTokenSchema,
  nameSchema,
  newPasswordSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import { INVITE_ROLES, type InviteRole } from './auth.schema.js';
import type { Caller } from './caller.js';
import { InvitesService, type OpenInvite } from './invites.service.js';

const inviteSchema = z.strictObject({
  email: emailSchema,
  role: z.enum(INVITE_ROLES, 'Choose Security or HOA Admin.'),
});
type InviteInput = z.infer<typeof inviteSchema>;

const lookUpSchema = z.strictObject({ token: linkTokenSchema });
type LookUpInput = z.infer<typeof lookUpSchema>;

/**
 * Not strict, unlike every other body (API-5): the membership spec says extra
 * fields, such as a role, are ignored here and not refused. They are dropped
 * before the service sees them.
 */
const acceptSchema = z.object({
  token: linkTokenSchema,
  name: nameSchema('Enter your full name.'),
  password: newPasswordSchema,
});
type AcceptInput = z.infer<typeof acceptSchema>;

export interface InviteDetailsResponse {
  readonly hoaName: string;
  readonly role: InviteRole;
  readonly email: string;
}

@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  /** The invite is always for the caller's own HOA. Sending it again is the same call. */
  @Allow('hoa_admin')
  @Post()
  @HttpCode(204)
  async invite(
    @CurrentCaller() caller: Caller,
    @Body({ schema: inviteSchema }) body: InviteInput,
  ): Promise<void> {
    await this.invites.invite(caller, body);
  }

  @Allow('hoa_admin')
  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<OpenInvite>> {
    return this.invites.list(caller, page);
  }

  /** A POST although it only reads, so the token stays out of the address (SEC-7). */
  @Public()
  @Post('look-up')
  @HttpCode(200)
  lookUp(@Body({ schema: lookUpSchema }) body: LookUpInput): Promise<InviteDetailsResponse> {
    return this.invites.lookUp(body.token);
  }

  @Public()
  @Post('accept')
  @HttpCode(204)
  async accept(@Body({ schema: acceptSchema }) body: AcceptInput): Promise<void> {
    await this.invites.accept(body.token, { name: body.name, password: body.password });
  }
}
