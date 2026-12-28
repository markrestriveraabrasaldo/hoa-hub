import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from './access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import {
  MemberRequestsService,
  type OwnRequest,
  type WaitingRequest,
} from './member-requests.service.js';

@Controller('member-requests')
export class MemberRequestsController {
  constructor(private readonly requests: MemberRequestsService) {}

  @Allow('hoa_admin')
  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<WaitingRequest>> {
    return this.requests.list(caller, page);
  }

  /** For someone still waiting, or turned down: only what they typed themselves, and the answer. */
  @Allow('signed_in')
  @Get('own')
  async own(@CurrentCaller() caller: Caller): Promise<{ request: OwnRequest | null }> {
    return { request: await this.requests.own(caller) };
  }

  @Allow('hoa_admin')
  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ emailSent: boolean }> {
    return this.requests.approve(caller, id);
  }

  @Allow('hoa_admin')
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ emailSent: boolean }> {
    return this.requests.reject(caller, id);
  }
}
