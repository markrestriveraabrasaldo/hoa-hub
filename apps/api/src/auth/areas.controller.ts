import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import {
  type AreaSearch,
  AreasService,
  type AreaView,
  type EstateView,
  type Named,
  type VillageView,
} from './areas.service.js';
import {
  emailSchema,
  type IdParam,
  idParamSchema,
  idSchema,
  searchSchema,
  nameSchema,
  type Page,
  type PageInput,
  pageSchema,
} from './auth-input.js';
import type { Caller } from './caller.js';

const estateSchema = z.strictObject({ name: nameSchema('Enter the name of the estate.') });
type EstateInput = z.infer<typeof estateSchema>;

const inviteAdminSchema = z.strictObject({ email: emailSchema });
type InviteAdminInput = z.infer<typeof inviteAdminSchema>;

const villageSchema = z.strictObject({
  name: nameSchema('Enter the name of the village.'),
  estateId: idSchema('Pick an estate.').nullable(),
});
type VillageInput = z.infer<typeof villageSchema>;

const phaseSchema = z.strictObject({ name: nameSchema('Enter the name of the phase.') });
type PhaseInput = z.infer<typeof phaseSchema>;

const linkSchema = z.strictObject({ hoaId: idSchema('Pick an HOA from the list.') });
type LinkInput = z.infer<typeof linkSchema>;

/** Only a Product Owner sets up areas and says which HOA owns them (estates spec). */
@Allow('product_owner')
@Controller()
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Post('estates')
  createEstate(
    @CurrentCaller() caller: Caller,
    @Body({ schema: estateSchema }) { name }: EstateInput,
  ): Promise<Named> {
    return this.areas.createEstate(caller, name);
  }

  @Get('estates')
  listEstates(@Query({ schema: pageSchema }) page: PageInput): Promise<Page<EstateView>> {
    return this.areas.listEstates(page);
  }

  @Delete('estates/:id')
  @HttpCode(204)
  async deleteEstate(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.areas.deleteEstate(caller, id);
  }

  @Post('estates/:id/admin-invites')
  @HttpCode(204)
  async inviteEstateAdmin(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: inviteAdminSchema }) { email }: InviteAdminInput,
  ): Promise<void> {
    await this.areas.inviteEstateAdmin(caller, id, email);
  }

  @Post('villages')
  createVillage(
    @CurrentCaller() caller: Caller,
    @Body({ schema: villageSchema }) body: VillageInput,
  ): Promise<Named> {
    return this.areas.createVillage(caller, body);
  }

  @Get('villages')
  listVillages(@Query({ schema: pageSchema }) page: PageInput): Promise<Page<VillageView>> {
    return this.areas.listVillages(page);
  }

  @Post('villages/:id/phases')
  createPhase(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: phaseSchema }) { name }: PhaseInput,
  ): Promise<Named> {
    return this.areas.createPhase(caller, id, name);
  }

  @Get('areas/free')
  searchFree(@Query({ schema: searchSchema }) query: AreaSearch): Promise<Page<AreaView>> {
    return this.areas.searchFree(query);
  }

  @Delete('areas/:id')
  @HttpCode(204)
  async deleteArea(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.areas.deleteArea(caller, id);
  }

  @Put('areas/:id/hoa')
  @HttpCode(204)
  async link(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: linkSchema }) { hoaId }: LinkInput,
  ): Promise<void> {
    await this.areas.link(caller, id, hoaId);
  }

  @Delete('areas/:id/hoa')
  @HttpCode(204)
  async unlink(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.areas.unlink(caller, id);
  }
}
