import { Controller, Get, Param } from '@nestjs/common';
import { Allow, CurrentCaller } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type PlaceParam, placeParamSchema } from './map-input.js';
import { PublishedMapService, type PublishedMapView } from './published-map.service.js';

/**
 * The published map of one HOA, for its members, guards and admins. Open to
 * everyone who is signed in, so that the service gives anyone else the same
 * "not found" as for an HOA that does not exist (API-9).
 */
@Allow('signed_in')
@Controller('hoas/:id/map')
export class PublishedMapController {
  constructor(private readonly published: PublishedMapService) {}

  @Get()
  view(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PublishedMapView> {
    return this.published.view(caller, id);
  }

  @Get('places/:key/photo')
  linkToPhoto(
    @CurrentCaller() caller: Caller,
    @Param({ schema: placeParamSchema }) { id, key }: PlaceParam,
  ): Promise<{ url: string }> {
    return this.published.linkToPhoto(caller, id, key);
  }
}
