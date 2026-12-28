import { Controller, Get, Query } from '@nestjs/common';
import { Allow, CurrentCaller } from './access.js';
import { type AuditEntryView, AuditTrailService } from './audit-trail.service.js';
import { type Page, type PageInput, pageSchema } from './auth-input.js';
import type { Caller } from './caller.js';

/** The audit trail of the caller's own HOA or estate. It can only be read: there is no route that changes an entry. */
@Allow('hoa_admin', 'estate_admin')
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
