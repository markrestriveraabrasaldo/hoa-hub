import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  searchSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import {
  type BalanceSearch,
  BillsService,
  type LotBills,
  type LotMoneyView,
  type LotTotals,
  OWES,
  type OwnBills,
} from './bills.service.js';

const balancesSchema = searchSchema.extend({ owes: z.enum(OWES).optional() });

/** Bills and balances. Guards have no route here (design Decision 11). */
@Needs('dues')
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
    @Query({ schema: balancesSchema }) query: BalanceSearch,
  ): Promise<Page<LotMoneyView>> {
    return this.bills.balances(caller, query);
  }

  @Allow('hoa_admin')
  @Get('lot-balances/totals')
  totals(@CurrentCaller() caller: Caller): Promise<LotTotals> {
    return this.bills.totals(caller);
  }
}
