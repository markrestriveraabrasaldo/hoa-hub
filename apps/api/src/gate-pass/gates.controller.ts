import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import type { Named } from '../auth/areas.service.js';
import {
  type IdParam,
  idParamSchema,
  idSchema,
  nameSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { GATE_KINDS } from './gate-pass.schema.js';
import { type GateList, GatesService } from './gates.service.js';

const gateSchema = z.strictObject({
  kind: z.enum(GATE_KINDS, 'Pick what kind of gate this is.').optional(),
  name: nameSchema('Enter the name of the gate.'),
  areaIds: z
    .array(idSchema('Pick what the gate covers.'))
    .min(1, 'Pick what the gate covers.')
    .max(200),
  guardIds: z.array(idSchema('Pick guards from the list.')).max(200),
});
type GateBody = z.infer<typeof gateSchema>;

/** An HOA Admin manages the gates of their own HOA, and an Estate Admin those of their estate. */
@Allow('hoa_admin', 'estate_admin')
@Needs('gate_passes')
@Controller('gates')
export class GatesController {
  constructor(private readonly gates: GatesService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<GateList> {
    return this.gates.list(caller, page);
  }

  @Get('areas')
  areas(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<Named>> {
    return this.gates.areas(caller, page);
  }

  @Get('guards')
  guards(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<Named>> {
    return this.gates.guards(caller, page);
  }

  @Post()
  create(
    @CurrentCaller() caller: Caller,
    @Body({ schema: gateSchema }) body: GateBody,
  ): Promise<{ readonly id: number }> {
    return this.gates.create(caller, body);
  }

  @Put(':id')
  @HttpCode(204)
  async change(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: gateSchema }) body: GateBody,
  ): Promise<void> {
    await this.gates.change(caller, id, body);
  }
}
