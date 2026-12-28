import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';
import { Public } from '../auth/access.js';
import { type VisitorLinkInput, visitorLinkSchema } from './map-input.js';
import type { VisitorMap } from './published-map.service.js';
import { VisitorMapService } from './visitor-map.service.js';

/**
 * For visitors, who have a link and no account. A POST although it only reads:
 * the token goes in the body, because addresses end up in logs (SEC-7).
 */
@Public()
@Controller('visitor-map')
export class VisitorMapController {
  constructor(private readonly visitorMap: VisitorMapService) {}

  @Post()
  @HttpCode(200)
  open(
    @Body({ schema: visitorLinkSchema }) { token }: VisitorLinkInput,
    @Ip() address: string,
  ): Promise<{ map: VisitorMap | null }> {
    return this.visitorMap.open(token, address);
  }
}
