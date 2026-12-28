import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';
import { Public } from '../auth/access.js';
import { type VisitorLinkInput, visitorLinkSchema } from '../map/map-input.js';
import { VisitorPassesService, type VisitorPassView } from './visitor-passes.service.js';

/**
 * For visitors, who have a link and no account. A POST although it only reads:
 * the token goes in the body, because addresses end up in logs (SEC-7).
 */
@Public()
@Controller('visitor-pass')
export class VisitorPassesController {
  constructor(private readonly visitorPasses: VisitorPassesService) {}

  @Post()
  @HttpCode(200)
  open(
    @Body({ schema: visitorLinkSchema }) { token }: VisitorLinkInput,
    @Ip() address: string,
  ): Promise<VisitorPassView> {
    return this.visitorPasses.open(token, address);
  }
}
