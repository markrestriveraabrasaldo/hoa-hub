import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  residencySchema,
  searchSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { LeavingService } from './leaving.service.js';
import {
  MEMBER_GROUPS,
  type MemberInList,
  MembersService,
  type NameAndLot,
} from './members.service.js';
import type { PersonView } from './people.js';

const listSchema = searchSchema
  .extend({ group: z.enum(MEMBER_GROUPS).default('residents') })
  // That list is short, and has no search (find-members, "Out of scope").
  .refine(({ group, search }) => group !== 'guards_and_admins' || search === '', {
    path: ['search'],
    message: 'The guards and admins have no search.',
  });
type ListInput = z.infer<typeof listSchema>;

const changeSchema = z.strictObject({ residency: residencySchema });
type ChangeInput = z.infer<typeof changeSchema>;

/** The people of the caller's own HOA or estate. A member can change nothing here, not even about themselves. */
@Controller('members')
export class MembersController {
  constructor(
    private readonly members: MembersService,
    private readonly leaving: LeavingService,
  ) {}

  @Allow('hoa_admin', 'estate_admin')
  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: listSchema }) { group, ...search }: ListInput,
  ): Promise<Page<MemberInList>> {
    return this.members.list(caller, group, search);
  }

  @Allow('hoa_admin', 'hoa_member', 'security', 'estate_security')
  @Get('own')
  own(@CurrentCaller() caller: Caller): Promise<PersonView> {
    return this.members.own(caller);
  }

  /** How much it answers depends on the caller's role. */
  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get(':id')
  find(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PersonView | NameAndLot> {
    return this.members.find(caller, id);
  }

  @Allow('hoa_admin')
  @Patch(':id')
  @HttpCode(204)
  async change(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: changeSchema }) body: ChangeInput,
  ): Promise<void> {
    await this.members.changeResidency(caller, id, body.residency);
  }

  @Allow('hoa_admin', 'estate_admin')
  @Post(':id/remove')
  @HttpCode(204)
  async remove(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.leaving.remove(caller, id);
  }

  @Allow('hoa_admin', 'estate_admin')
  @Post(':id/erase')
  @HttpCode(204)
  async erase(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.leaving.erase(caller, id);
  }
}
