import { Body, Controller, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { HOA_FEATURE_IDS } from '../auth/hoa-features.js';
import { type FeatureEvent, FeaturesService, type FeatureView } from './features.service.js';

const featureParamSchema = idParamSchema.extend({ feature: z.enum(HOA_FEATURE_IDS) });
type FeatureParam = z.infer<typeof featureParamSchema>;

const switchSchema = z.strictObject({ isOn: z.boolean() });
type SwitchInput = z.infer<typeof switchSchema>;

/** What an HOA can use. Its own people cannot ask: what is off is not mentioned to them. */
@Allow('product_owner')
@Controller('hoas/:id/features')
export class FeaturesController {
  constructor(private readonly features: FeaturesService) {}

  @Get()
  async list(
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ features: readonly FeatureView[] }> {
    return { features: await this.features.list(id) };
  }

  @Get('history')
  history(
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<FeatureEvent>> {
    return this.features.history(id, page);
  }

  @Put(':feature')
  @HttpCode(204)
  async change(
    @CurrentCaller() caller: Caller,
    @Param({ schema: featureParamSchema }) { id, feature }: FeatureParam,
    @Body({ schema: switchSchema }) { isOn }: SwitchInput,
  ): Promise<void> {
    await this.features.change(caller, { hoaId: id, feature, isOn });
  }
}
