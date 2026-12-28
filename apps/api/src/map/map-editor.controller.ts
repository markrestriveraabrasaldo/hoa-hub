import { Body, Controller, Delete, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { Allow, CurrentCaller } from '../auth/access.js';
import { type IdParam, idParamSchema } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type EditingView, MapEditorService, type MapEditorView } from './map-editor.service.js';
import { type SaveInput, saveSchema } from './map-input.js';

/**
 * The map editor of one HOA. The address names the HOA because Product Owners
 * edit any of them. An HOA Admin reaches only their own: the service compares
 * it with the HOA of their session (API-9).
 */
@Allow('hoa_admin', 'product_owner')
@Controller('hoas/:id/map-editor')
export class MapEditorController {
  constructor(private readonly editor: MapEditorService) {}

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
}
