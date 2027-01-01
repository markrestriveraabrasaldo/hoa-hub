import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type UploadedContent, uploadOf } from '../files/file-upload.js';
import { MAX_PHOTO_MEGABYTES } from './announcement-photo.js';
import {
  AnnouncementsService,
  type EditInput,
  editSchema,
  type ListInput,
  listSchema,
  type NewPostFacts,
  type PostInput,
  type PostList,
  postSchema,
  type PostView,
} from './announcements.service.js';
import type { PlaceChoices } from './places.js';
import { EmailChoiceService } from './email-choice.service.js';

const PhotoUpload = uploadOf('photo', MAX_PHOTO_MEGABYTES);
const pinSchema = z.strictObject({ isPinned: z.boolean() });
const emailsSchema = z.strictObject({ isOn: z.boolean() });

/**
 * The announcements of the caller's own HOA. Members, guards and admins read,
 * each what they may see. Only HOA Admins write. Estate Admins, Product Owners
 * and visitors have no route here.
 */
@Needs('announcements')
@Controller('announcements')
export class AnnouncementsController {
  constructor(
    private readonly announcements: AnnouncementsService,
    private readonly emailChoice: EmailChoiceService,
  ) {}

  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: listSchema }) query: ListInput,
  ): Promise<PostList> {
    return this.announcements.list(caller, query);
  }

  /** The number on the tab. */
  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get('new-count')
  async countNew(@CurrentCaller() caller: Caller): Promise<{ count: number }> {
    return { count: await this.announcements.countNew(caller) };
  }

  /** Whether the caller gets the emails of Important posts. Only their own choice. */
  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get('emails')
  emails(@CurrentCaller() caller: Caller): Promise<{ isOn: boolean }> {
    return this.emailChoice.own(caller);
  }

  @Allow('hoa_admin', 'hoa_member', 'security')
  @Put('emails')
  @HttpCode(204)
  setEmails(
    @CurrentCaller() caller: Caller,
    @Body({ schema: emailsSchema }) { isOn }: { isOn: boolean },
  ): Promise<void> {
    return this.emailChoice.setOwn(caller, isOn);
  }

  /** For the form of a new post. Counts only. */
  @Allow('hoa_admin')
  @Get('about-new')
  aboutNew(@CurrentCaller() caller: Caller): Promise<NewPostFacts> {
    return this.announcements.aboutNew(caller);
  }

  /** The phases and blocks that a new post can go to. Counts only. */
  @Allow('hoa_admin')
  @Get('places')
  places(@CurrentCaller() caller: Caller): Promise<PlaceChoices> {
    return this.announcements.places(caller);
  }

  @Allow('hoa_admin')
  @Post()
  @UseInterceptors(PhotoUpload)
  post(
    @CurrentCaller() caller: Caller,
    @Body({ schema: postSchema }) body: PostInput,
    @UploadedFile() photo?: UploadedContent,
  ): Promise<{ id: number }> {
    return this.announcements.post(caller, body, photo?.buffer);
  }

  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get(':id')
  one(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PostView> {
    return this.announcements.one(caller, id);
  }

  @Allow('hoa_admin', 'hoa_member', 'security')
  @Get(':id/photo')
  photo(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<{ url: string }> {
    return this.announcements.photoLink(caller, id);
  }

  @Allow('hoa_admin')
  @Patch(':id')
  @HttpCode(204)
  @UseInterceptors(PhotoUpload)
  edit(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: editSchema }) body: EditInput,
    @UploadedFile() photo?: UploadedContent,
  ): Promise<void> {
    return this.announcements.edit(caller, id, body, photo?.buffer);
  }

  @Allow('hoa_admin')
  @Put(':id/pin')
  @HttpCode(204)
  pin(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: pinSchema }) { isPinned }: { isPinned: boolean },
  ): Promise<void> {
    return this.announcements.pin(caller, id, isPinned);
  }

  @Allow('hoa_admin')
  @Post(':id/end')
  @HttpCode(204)
  end(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.announcements.end(caller, id);
  }

  @Allow('hoa_admin')
  @Post(':id/show')
  @HttpCode(204)
  showAgain(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.announcements.showAgain(caller, id);
  }

  @Allow('hoa_admin')
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.announcements.remove(caller, id);
  }
}
