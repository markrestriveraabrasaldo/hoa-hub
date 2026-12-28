import { Controller, Get, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from './access.js';
import { type AuditEntryView, AuditTrailService } from './audit-trail.service.js';
import { type Page, type PageInput, pageSchema } from './auth-input.js';
import type { Caller } from './caller.js';

/** The caller's own HOA's audit trail. It can only be read: there is no route that changes an entry. */
@Allow('hoa_admin')
@Controller('audit-trail')
export class AuditTrailController {
  constructor(private readonly auditTrail: AuditTrailService) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: pageSchema }) page: PageInput,
  ): Promise<Page<AuditEntryView>> {
    return this.auditTrail.list(caller, page);
  }
}
