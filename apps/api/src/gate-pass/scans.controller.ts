import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, CurrentSessionId, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { ScansService, type ScanView } from './scans.service.js';

const scanSchema = z.strictObject({
  /**
   * The token in the QR code, or the backup code as it was typed. Empty (`null`) for a
   * QR code of something else, which counts as a wrong code without saying what it holds.
   */
  code: z.string().trim().min(1, 'Type the backup code.').max(200, 'Check the code.').nullable(),
});
type ScanInput = z.infer<typeof scanSchema>;

/** The code goes in the body, because addresses end up in logs (SEC-7). */
@Allow('security', 'estate_security')
@Needs('gate_passes')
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
