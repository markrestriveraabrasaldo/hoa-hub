import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  emailSchema,
  type IdParam,
  idParamSchema,
  nameSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { type HoaDetails, HoasService, type HoaSummary } from './hoas.service.js';

const createSchema = z.strictObject({
  name: nameSchema('Enter the name of the HOA.'),
  adminEmail: emailSchema,
});
type CreateInput = z.infer<typeof createSchema>;

const inviteAdminSchema = z.strictObject({ email: emailSchema });
type InviteAdminInput = z.infer<typeof inviteAdminSchema>;

/** For Product Owners only. An HOA Admin reaches their own HOA through other routes. */
@Allow('product_owner')
@Controller('hoas')
export class HoasController {
  constructor(private readonly hoas: HoasService) {}

  @Post()
  create(
    @CurrentCaller() caller: Caller,
    @Body({ schema: createSchema }) body: CreateInput,
  ): Promise<{ id: number; emailSent: boolean }> {
    return this.hoas.create(caller, body);
  }

  @Get()
  list(@Query({ schema: pageSchema }) page: PageInput): Promise<Page<HoaSummary>> {
    return this.hoas.list(page);
  }

  @Get(':id')
  get(@Param({ schema: idParamSchema }) { id }: IdParam): Promise<HoaDetails> {
    return this.hoas.get(id);
  }

  @Post(':id/admin-invites')
  @HttpCode(204)
  async inviteAdmin(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: inviteAdminSchema }) body: InviteAdminInput,
  ): Promise<void> {
    await this.hoas.inviteAdmin(caller, id, body.email);
  }
}
