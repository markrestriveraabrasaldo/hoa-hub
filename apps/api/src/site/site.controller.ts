import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Public } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type SiteContent, siteContentSchema } from './site-content.js';
import { type LiveSite, type SiteDraft, SiteService, type SiteVersion } from './site.service.js';

const publishSchema = z.strictObject({ tellEveryone: z.boolean() });

/** The home page, the privacy policy and the terms (public-pages and app-and-pages specs). */
@Controller('site')
export class SiteController {
  constructor(private readonly site: SiteService) {}

  /** For everyone, signed in or not. It holds only what the owner made public. */
  @Public()
  @Get()
  async live(): Promise<{ site: LiveSite | null }> {
    return { site: await this.site.live() };
  }

  @Allow('product_owner')
  @Get('draft')
  draft(): Promise<SiteDraft> {
    return this.site.draft();
  }

  @Allow('product_owner')
  @Put('draft')
  @HttpCode(204)
  saveDraft(
    @CurrentCaller() caller: Caller,
    @Body({ schema: siteContentSchema }) content: SiteContent,
  ): Promise<void> {
    return this.site.saveDraft(caller, content);
  }

  @Allow('product_owner')
  @Delete('draft')
  @HttpCode(204)
  dropDraft(): Promise<void> {
    return this.site.dropDraft();
  }

  @Allow('product_owner')
  @Post('publish')
  @HttpCode(204)
  publish(
    @CurrentCaller() caller: Caller,
    @Body({ schema: publishSchema }) { tellEveryone }: { tellEveryone: boolean },
  ): Promise<void> {
    return this.site.publish(caller, tellEveryone);
  }

  @Allow('product_owner')
  @Get('versions')
  list(@Query({ schema: pageSchema }) page: PageInput): Promise<Page<SiteVersion>> {
    return this.site.list(page);
  }

  @Allow('product_owner')
  @Get('versions/:id')
  version(@Param({ schema: idParamSchema }) { id }: IdParam): Promise<LiveSite> {
    return this.site.version(id);
  }
}
