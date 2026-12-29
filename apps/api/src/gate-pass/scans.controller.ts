import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { ScansService, type ScanView } from './scans.service.js';

const scanSchema = z.strictObject({
  /** The token in the QR code, or the backup code as it was typed. */
  code: z.string().trim().min(1, 'Type the backup code.').max(200, 'Check the code.'),
});
type ScanInput = z.infer<typeof scanSchema>;

/** A POST although it changes nothing: the code goes in the body, because addresses end up in logs (SEC-7). */
@Allow('security', 'estate_security')
@Controller('scans')
export class ScansController {
  constructor(private readonly scans: ScansService) {}

  @Post()
  @HttpCode(200)
  scan(
    @CurrentCaller() caller: Caller,
    @CurrentSessionId() sessionId: number,
    @Body({ schema: scanSchema }) { code }: ScanInput,
  ): Promise<ScanView> {
    return this.scans.scan(caller, sessionId, code);
  }
}
