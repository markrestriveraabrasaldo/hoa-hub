import type { ServerResponse } from 'node:http';
import { Body, Controller, Get, HttpCode, Ip, Param, Post, Query, Res } from '@nestjs/common';
import { z } from 'zod';
import { AboutTheAccount, Allow, CurrentCaller, Public } from './access.js';
import {
  emailSchema,
  type HomeInput,
  homeSchema,
  searchSchema,
  nameSchema,
  newPasswordSchema,
  type Page,
} from './auth-input.js';
import type { Caller } from './caller.js';
import { type JoinPage, JoinLinksService } from './join-links.service.js';
import type { LotSearch, LotView } from './lots.service.js';
import { MemberSignUpService } from './member-sign-up.service.js';

const joinCodeSchema = z.strictObject({ joinCode: z.string().max(100) });
type JoinCodeParam = z.infer<typeof joinCodeSchema>;

/**
 * Not strict, unlike most bodies (API-5): the membership spec says extra
 * fields, such as a role, are ignored at sign-up and not refused. They are
 * dropped before the service sees them. `homeSchema` is the same.
 */
const signUpSchema = homeSchema.extend({
  name: nameSchema('Enter your full name.'),
  email: emailSchema,
  password: newPasswordSchema,
});
type SignUpInput = z.infer<typeof signUpSchema>;

const requestSchema = z.strictObject({
  lotId: homeSchema.shape.lotId,
  residency: homeSchema.shape.residency,
});
type RequestInput = z.infer<typeof requestSchema>;

/** For residents who have the link. Most have no account yet, so every route here but one is public. */
@Public()
@Controller('join/:joinCode')
export class JoinLinksController {
  constructor(
    private readonly joinLinks: JoinLinksService,
    private readonly signUps: MemberSignUpService,
  ) {}

  @Get()
  open(@Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam): Promise<JoinPage> {
    return this.joinLinks.open(joinCode);
  }

  @Get('lots')
  searchLots(
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
    @Query({ schema: searchSchema }) query: LotSearch,
  ): Promise<Page<LotView>> {
    return this.joinLinks.searchLots(joinCode, query);
  }

  /** The answer is the same for an email that already has an account (SEC-8). */
  @Post('sign-up')
  @HttpCode(204)
  async signUp(
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
    @Body({ schema: signUpSchema }) body: SignUpInput,
    @Ip() address: string,
  ): Promise<void> {
    await this.signUps.withPassword(joinCode, body, address);
  }

  /**
   * For someone who has an account and is signed in. The link names the HOA,
   * and not the one that is open (add-second-hoa, Decision 7).
   */
  @Allow('signed_in')
  @AboutTheAccount()
  @Post('request')
  @HttpCode(204)
  async askToJoin(
    @CurrentCaller() caller: Caller,
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
    @Body({ schema: requestSchema }) body: RequestInput,
    @Ip() address: string,
  ): Promise<void> {
    await this.signUps.another(caller, { ...body, joinCode }, address);
  }

  /** Gives the address of Google's page. The request to join is made when Google sends them back. */
  @Post('google')
  @HttpCode(200)
  async startGoogle(
    @Param({ schema: joinCodeSchema }) { joinCode }: JoinCodeParam,
    @Body({ schema: homeSchema }) body: HomeInput,
    @Ip() address: string,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<{ url: string }> {
    const { url, cookies } = await this.signUps.startGoogle(joinCode, body, address);
    response.setHeader('Set-Cookie', cookies);
    return { url };
  }
}

/** For the admins who hand the link out. */
@Allow('hoa_admin')
@Controller('join-link')
export class OwnJoinLinkController {
  constructor(private readonly joinLinks: JoinLinksService) {}

  @Get()
  async current(@CurrentCaller() caller: Caller): Promise<{ joinLink: string }> {
    return { joinLink: await this.joinLinks.current(caller) };
  }

  @Post('replace')
  @HttpCode(200)
  async replace(@CurrentCaller() caller: Caller): Promise<{ joinLink: string }> {
    return { joinLink: await this.joinLinks.replace(caller) };
  }
}
