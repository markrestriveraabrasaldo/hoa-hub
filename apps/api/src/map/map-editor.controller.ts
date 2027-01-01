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
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  type Page,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import type { LotView } from '../auth/lots.service.js';
import { type UploadedContent, uploadOf } from '../files/file-upload.js';
import { type EditingView, MapEditorService, type MapEditorView } from './map-editor.service.js';
import type { MapCheck } from './map-checks.js';
import {
  type BlockLotsInput,
  blockLotsSchema,
  type FileParam,
  fileParamSchema,
  type PublishInput,
  publishSchema,
  type RestoreInput,
  restoreSchema,
  type SaveInput,
  saveSchema,
  type VersionParam,
  versionParamSchema,
} from './map-input.js';
import { MapPicturesService, type StoredPicture } from './map-pictures.service.js';
import {
  MapVersionsService,
  type MapVersionView,
  type PublishResult,
} from './map-versions.service.js';

const MAX_PLAN_MEGABYTES = 20;
const MAX_PHOTO_MEGABYTES = 5;

/**
 * The map editor of one HOA. The address names the HOA because Product Owners
 * edit any of them. An HOA Admin reaches only their own: the service compares
 * it with the HOA of their session (API-9).
 */
@Allow('hoa_admin', 'product_owner')
@Needs('map')
@Controller('hoas/:id/map-editor')
export class MapEditorController {
  constructor(
    private readonly editor: MapEditorService,
    private readonly pictures: MapPicturesService,
    private readonly versions: MapVersionsService,
  ) {}

  // A POST, because opening the editor locks the draft for others.
  @Post()
  @HttpCode(200)
  open(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<MapEditorView> {
    return this.editor.open(caller, id);
  }

  @Put()
  keepEditing(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<EditingView> {
    return this.editor.keepEditing(caller, id);
  }

  @Delete()
  @HttpCode(204)
  async stopEditing(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    await this.editor.stopEditing(caller, id);
  }

  @Patch()
  save(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: saveSchema }) body: SaveInput,
  ): Promise<{ revision: string }> {
    return this.editor.save(caller, id, body);
  }

  /** The lots of a split block. Those that are not on the lot list yet are added to it. */
  @Post('lots')
  @HttpCode(200)
  lotsOfBlock(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: blockLotsSchema }) body: BlockLotsInput,
  ): Promise<LotView[]> {
    return this.editor.lotsOfBlock(caller, id, body);
  }

  @Get('problems')
  check(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<MapCheck> {
    return this.versions.check(caller, id);
  }

  @Post('publish')
  @HttpCode(200)
  publish(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: publishSchema }) body: PublishInput,
  ): Promise<PublishResult> {
    return this.versions.publish(caller, id, body);
  }

  @Get('versions')
  listVersions(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Query({ schema: pageSchema }) query: PageInput,
  ): Promise<Page<MapVersionView>> {
    return this.versions.list(caller, id, query);
  }

  @Post('versions/:number/restore')
  @HttpCode(200)
  restore(
    @CurrentCaller() caller: Caller,
    @Param({ schema: versionParamSchema }) { id, number }: VersionParam,
    @Body({ schema: restoreSchema }) { basedOn }: RestoreInput,
  ): Promise<{ published: number }> {
    return this.versions.restore(caller, id, { number, basedOn });
  }

  @Post('plans')
  @UseInterceptors(uploadOf('plan', MAX_PLAN_MEGABYTES))
  addPlan(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @UploadedFile() plan?: UploadedContent,
  ): Promise<StoredPicture> {
    return this.pictures.add(caller, id, 'plan', plan?.buffer);
  }

  @Post('photos')
  @UseInterceptors(uploadOf('photo', MAX_PHOTO_MEGABYTES))
  addPhoto(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @UploadedFile() photo?: UploadedContent,
  ): Promise<StoredPicture> {
    return this.pictures.add(caller, id, 'photo', photo?.buffer);
  }

  @Get('files/:key')
  linkTo(
    @CurrentCaller() caller: Caller,
    @Param({ schema: fileParamSchema }) { id, key }: FileParam,
  ): Promise<{ url: string }> {
    return this.pictures.linkTo(caller, id, key);
  }
}
