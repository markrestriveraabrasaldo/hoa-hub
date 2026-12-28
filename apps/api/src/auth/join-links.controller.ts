import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { Public } from './access.js';
import { lotSearchSchema, type Page } from './auth-input.js';
import { JoinLinksService } from './join-links.service.js';
import type { LotSearch, LotView } from './lots.service.js';

const joinCodeSchema = z.strictObject({ joinCode: z.string().max(100) });
type JoinCodeParam = z.infer<typeof joinCodeSchema>;

/** For residents who have the link and no account yet, so both routes are public. */
@Public()
@Controller('join/:joinCode')
export class JoinLinksController {
  constructor(private readonly joinLinks: JoinLinksService) {}

  @Get()
  open(
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
  ): Promise<{ hoaName: string; hasLots: boolean }> {
    return this.joinLinks.open(joinCode);
  }

  @Get('lots')
  searchLots(
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
    @Query({ schema: lotSearchSchema }) query: LotSearch,
  ): Promise<Page<LotView>> {
    return this.joinLinks.searchLots(joinCode, query);
  }
}
