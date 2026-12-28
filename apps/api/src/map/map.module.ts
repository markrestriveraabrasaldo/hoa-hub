import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { DuesViewController } from './dues-view.controller.js';
import { DuesViewService } from './dues-view.service.js';
import { MapEditorController } from './map-editor.controller.js';
import { MapEditorService } from './map-editor.service.js';
import { MapPicturesService } from './map-pictures.service.js';
import { MapVersionsService } from './map-versions.service.js';
import { PublishedMapController } from './published-map.controller.js';
import { PublishedMapService } from './published-map.service.js';

/** The add-map module: each HOA's map. */
@Module({
  imports: [AuthModule, PaymentsModule],
  controllers: [DuesViewController, MapEditorController, PublishedMapController],
  providers: [
    DuesViewService,
    MapEditorService,
    MapPicturesService,
    MapVersionsService,
    PublishedMapService,
  ],
})
export class MapModule {}
