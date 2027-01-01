import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  emailSchema,
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
  typedCodeSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';
import {
  type ProductOwnerEvent,
  type ProductOwners,
  ProductOwnersService,
} from './product-owners.service.js';

const inviteSchema = z.strictObject({ email: emailSchema, code: typedCodeSchema });
type InviteInput = z.infer<typeof inviteSchema>;
const removeSchema = z.strictObject({ code: typedCodeSchema });
type RemoveInput = z.infer<typeof removeSchema>;

/** Only for Product Owners, about each other. */
@Controller('product-owners')
@Allow('product_owner')
export class ProductOwnersController {
  constructor(private readonly productOwners: ProductOwnersService) {}

  @Get()
  list(@CurrentCaller() caller: Caller): Promise<ProductOwners> {
    return this.productOwners.list(caller);
  }

  @Get('history')
  history(@Query({ schema: pageSchema }) page: PageInput): Promise<Page<ProductOwnerEvent>> {
    return this.productOwners.history(page);
  }

  /** Sending an invite again is the same call. */
  @Post('invites')
  @HttpCode(204)
  async invite(
    @CurrentCaller() caller: Caller,
    @Body({ schema: inviteSchema }) body: InviteInput,
  ): Promise<void> {
    await this.productOwners.invite(caller, body.email, body.code);
  }

  @Delete('invites/:id')
  @HttpCode(204)
  async cancelInvite(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.productOwners.cancelInvite(caller, id);
  }

  @Post(':id/remove')
  @HttpCode(204)
  async remove(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: removeSchema }) body: RemoveInput,
  ): Promise<void> {
    await this.productOwners.remove(caller, id, body.code);
  }
}
