import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MapEditorController } from './map-editor.controller.js';
import { MapEditorService } from './map-editor.service.js';

/** The add-map module: each HOA's map. */
@Module({
  imports: [AuthModule],
  controllers: [MapEditorController],
  providers: [MapEditorService],
})
export class MapModule {}
