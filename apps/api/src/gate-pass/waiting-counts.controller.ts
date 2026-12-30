import { Controller, Get } from '@nestjs/common';
import { Allow, CurrentCaller } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { type WaitingCounts, WaitingCountsService } from './waiting-counts.service.js';

/** The numbers in the menu of an HOA Admin. */
@Allow('hoa_admin')
@Controller()
export class WaitingCountsController {
  constructor(private readonly counts: WaitingCountsService) {}

  @Get('waiting-counts')
  counted(@CurrentCaller() caller: Caller): Promise<WaitingCounts> {
    return this.counts.of(caller);
  }
}
