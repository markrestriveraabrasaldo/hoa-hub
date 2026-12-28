import { Body, Controller, Get, HttpCode, Param, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
  residencySchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { MembersService, type MemberView } from './members.service.js';

const changeSchema = z.strictObject({ residency: residencySchema });
type ChangeInput = z.infer<typeof changeSchema>;

/** For HOA Admins only. A member can see and change nothing here, not even about themselves. */
@Allow('hoa_admin')
@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<MemberView>> {
    return this.members.list(caller, page);
  }

  @Patch(':id')
  @HttpCode(204)
  async change(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: changeSchema }) body: ChangeInput,
  ): Promise<void> {
    await this.members.changeResidency(caller, id, body.residency);
  }
}
