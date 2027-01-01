import { Controller, Get, Param } from '@nestjs/common';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type DuesView, DuesViewService, type LotPanel } from './dues-view.service.js';
import { type LotOfHoaParam, lotOfHoaParamSchema } from './map-input.js';

/** Dues on the map. Members and guards have no route here (design Decision 7). */
@Allow('hoa_admin')
@Needs('map', 'dues')
@Controller('hoas/:id/map/dues')
export class DuesViewController {
  constructor(private readonly dues: DuesViewService) {}

  @Get()
  view(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<DuesView> {
    return this.dues.view(caller, id);
  }

  @Get('lots/:lotId')
  lot(
    @CurrentCaller() caller: Caller,
    @Param({ schema: lotOfHoaParamSchema }) { id, lotId }: LotOfHoaParam,
  ): Promise<LotPanel> {
    return this.dues.lot(caller, id, lotId);
  }
}
