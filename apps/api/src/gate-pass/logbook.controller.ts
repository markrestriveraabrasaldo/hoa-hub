import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { idSchema, nameSchema, type Page, searchSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { clockTime } from './clock-time.js';
import { type LogbookLot, LogbookService, type LogbookVisit } from './logbook.service.js';

const lotsSchema = searchSchema.extend({
  gateId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
type LotsQuery = z.infer<typeof lotsSchema>;

const visitSchema = z.strictObject({
  gateId: idSchema('Pick the gate.'),
  lotId: idSchema('Pick the lot from the list.'),
  visitorName: nameSchema('Enter the name of the visitor.'),
  cameInAt: clockTime('Enter when the visitor came in.'),
  /** Empty when the logbook does not say. */
  leftAt: clockTime('Enter when the visitor left.').nullable(),
  /** The same one for every try, so that it is saved once. */
  requestKey: z.uuid(),
});
type VisitBody = z.infer<typeof visitSchema>;

/** Visits that a guard wrote on paper, such as while the gate had no connection. Never for a guard or a member. */
@Allow('hoa_admin', 'estate_admin')
@Needs('gate_passes')
@Controller('logbook')
export class LogbookController {
  constructor(private readonly logbook: LogbookService) {}

  /** The lots that a visit at this gate can be for. */
  @Get('lots')
  lots(
    @CurrentCaller() caller: Caller,
    @Query({ schema: lotsSchema }) query: LotsQuery,
  ): Promise<Page<LogbookLot>> {
    return this.logbook.lots(caller, query);
  }

  @Post()
  add(
    @CurrentCaller() caller: Caller,
    @Body({ schema: visitSchema }) body: VisitBody,
  ): Promise<LogbookVisit> {
    return this.logbook.add(caller, body);
  }
}
