import { Body, Controller, HttpCode, Ip, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { FromAnySite, Public } from '../auth/access.js';
import { linkTokenSchema } from '../auth/auth-input.js';
import { EmailChoiceService, type LinkView } from './email-choice.service.js';

const tokenSchema = z.strictObject({ token: linkTokenSchema });
type TokenInput = z.infer<typeof tokenSchema>;

/**
 * What the link in an Important email can do, without signing in: stop these
 * emails for the person it was sent to, and nothing else (design Decision
 * 13). The page sends the token in the body, because addresses end up in logs
 * (SEC-7). Wrong tokens are counted for each network address.
 */
@Public()
@Controller('announcement-emails')
export class AnnouncementEmailsController {
  constructor(private readonly emailChoice: EmailChoiceService) {}

  /** What the page shows first. A POST, so the token is not in the address, but it changes nothing. */
  @Post('look')
  @HttpCode(200)
  look(
    @Body({ schema: tokenSchema }) { token }: TokenInput,
    @Ip() address: string,
  ): Promise<LinkView> {
    return this.emailChoice.look(token, address);
  }

  /** The button on the page. */
  @Post('stop')
  @HttpCode(200)
  stop(
    @Body({ schema: tokenSchema }) { token }: TokenInput,
    @Ip() address: string,
  ): Promise<LinkView> {
    return this.emailChoice.stop(token, address);
  }

  /**
   * The one-click request of an email program, from the `List-Unsubscribe`
   * header. Such a program can only send to an address, so here the token is
   * in the path. It comes from the program's own servers, not from our pages.
   */
  @FromAnySite()
  @Post('stop/:token')
  @HttpCode(204)
  async stopWithOneClick(
    @Param({ schema: tokenSchema }) { token }: TokenInput,
    @Ip() address: string,
  ): Promise<void> {
    await this.emailChoice.stop(token, address);
  }
}
