import { Controller, Get, Param, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  searchSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import type { LotSearch } from '../auth/lots.service.js';
import { BillsService, type LotBills, type LotMoneyView, type OwnBills } from './bills.service.js';

/** Bills and balances. Guards have no route here (design Decision 11). */
@Controller()
export class BillsController {
  constructor(private readonly bills: BillsService) {}

  @Allow('hoa_member')
  @Get('bills/own')
  ofOwnLot(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<OwnBills> {
    return this.bills.ofOwnLot(caller, page);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Get('lots/:id/bills')
  ofLot(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<LotBills> {
    return this.bills.ofLot(caller, id, page);
  }

  @Allow('hoa_admin')
  @Get('lot-balances')
  balances(
    @CurrentCaller() caller: Caller,
    @Query({ schema: searchSchema }) query: LotSearch,
  ): Promise<Page<LotMoneyView>> {
    return this.bills.balances(caller, query);
  }
}
