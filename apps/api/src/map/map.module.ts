import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MapEditorController } from './map-editor.controller.js';
import { MapEditorService } from './map-editor.service.js';
import { MapPicturesService } from './map-pictures.service.js';
import { MapVersionsService } from './map-versions.service.js';

/** The add-map module: each HOA's map. */
@Module({
  imports: [AuthModule],
  controllers: [MapEditorController],
  providers: [MapEditorService, MapPicturesService, MapVersionsService],
})
export class MapModule {}
