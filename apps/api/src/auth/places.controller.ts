import { Body, Controller, HttpCode, Put } from '@nestjs/common';
import { z } from 'zod';
import { AboutTheAccount, Allow, CurrentCaller, CurrentSessionId } from './access.js';
import { idSchema } from './auth-input.js';
import type { Caller } from './caller.js';
import { PlacesService } from './places.service.js';

const openSchema = z.strictObject({ hoaId: idSchema('Choose one of your HOAs.') });
type OpenInput = z.infer<typeof openSchema>;

/** Changing between the HOAs of one account. The list of them is in `GET auth/me`. */
@Controller('auth/open-hoa')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  /**
   * The number is the caller's own choice and not proof of anything: the
   * service looks for an active place of theirs with it (API-9).
   */
  @Allow('signed_in')
  @AboutTheAccount()
  @Put()
  @HttpCode(204)
  async open(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: openSchema }) { hoaId }: OpenInput,
  ): Promise<void> {
    await this.places.open(caller, sessionId, hoaId);
  }
}
