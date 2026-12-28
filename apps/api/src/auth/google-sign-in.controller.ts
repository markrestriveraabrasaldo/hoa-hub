import type { ServerResponse } from 'node:http';
import { Controller, Get, Headers, HttpCode, Post, Query, Res } from '@nestjs/common';
import { z } from 'zod';
import { Public } from './access.js';
import { GoogleSignInService } from './google-sign-in.service.js';

/** Google decides which of these it sends. Only the ones the sign-in needs are kept. */
const callbackSchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(2048).optional(),
  error: z.string().max(200).optional(),
  iss: z.string().max(200).optional(),
});
type CallbackInput = z.infer<typeof callbackSchema>;

@Controller('auth')
export class GoogleSignInController {
  constructor(private readonly googleSignIn: GoogleSignInService) {}

  /** Gives the address of Google's page. The PWA then sends the browser there. */
  @Public()
  @Post('google')
  @HttpCode(200)
  async start(@Res({ passthrough: true }) response: ServerResponse): Promise<{ url: string }> {
    const { url, cookies } = await this.googleSignIn.start();
    response.setHeader('Set-Cookie', cookies);
    return { url };
  }

  /** Google sends the browser here. Always answers with a redirect into the app. */
  @Public()
  @Get('callback/google')
  @HttpCode(302)
  async finish(
    @Query({ schema: callbackSchema }) query: CallbackInput,
    @Headers('cookie') cookie: string | undefined,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<void> {
    const { location, cookies } = await this.googleSignIn.finish(query, cookie);
    response.setHeader('Set-Cookie', cookies);
    response.setHeader('Location', location);
  }
}
