import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import compression from 'compression';
import { AuthModule } from '../auth/auth.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { DuesViewController } from './dues-view.controller.js';
import { DuesViewService } from './dues-view.service.js';
import { MapEditorController } from './map-editor.controller.js';
import { MapEditorService } from './map-editor.service.js';
import { MapPicturesService } from './map-pictures.service.js';
import { MapVersionsService } from './map-versions.service.js';
import { MapVisitorAccess, NoVisitorAccess } from './map-visitor-access.js';
import { PublishedMapController } from './published-map.controller.js';
import { PublishedMapService } from './published-map.service.js';
import { VisitorMapController } from './visitor-map.controller.js';
import { VisitorMapService } from './visitor-map.service.js';

/** The add-map module: each HOA's map. */
@Module({
  imports: [AuthModule, PaymentsModule],
  controllers: [
    DuesViewController,
    MapEditorController,
    PublishedMapController,
    VisitorMapController,
  ],
  providers: [
    DuesViewService,
    MapEditorService,
    MapPicturesService,
    MapVersionsService,
    PublishedMapService,
    VisitorMapService,
    // Gate Pass puts its own here, which switches the visitor view on.
    { provide: MapVisitorAccess, useClass: NoVisitorAccess },
  ],
})
export class MapModule implements NestModule {
  /** The map of 2,000 lots is half a megabyte of text, and a sixth of that when compressed (design Decision 13). */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(compression()).forRoutes(PublishedMapController, MapEditorController);
  }
}
