import { Injectable } from '@nestjs/common';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { InvalidInputError } from '../errors/app-errors.js';
import { PASS_AUDIT_ACTIONS, recordPassEvent } from './gate-pass-audit.js';
import { PASS_TYPES, passSettings, type PassType } from './gate-pass.schema.js';

export interface PassSettings {
  /** The types that wait for an admin. Construction and Household staff are always two of them. */
  readonly needsApproval: readonly PassType[];
}

/** Whether they are asked for or not. */
const ALWAYS: readonly PassType[] = ['construction', 'staff'];

/** An HOA's rules for gate passes (passes spec, "Approval settings"). */
@Injectable()
export class PassSettingsService {
  constructor(private readonly scope: HoaScope) {}

  get(caller: Caller): Promise<PassSettings> {
    return this.scope.runFor(caller, async (data) => ({
      needsApproval: await typesToApprove(data),
    }));
  }

  /** Counts for passes made from now on. A pass that waits already keeps waiting. */
  async change(caller: Caller, { needsApproval: wanted }: PassSettings): Promise<void> {
    if (!wanted.includes('construction')) {
      throw new InvalidInputError([
        { field: 'needsApproval', message: 'Construction passes always need approval.' },
      ]);
    }
    const needsApproval = [...new Set([...wanted, ...ALWAYS])];
    await this.scope.runFor(caller, async (data) => {
      await data.tx.insert(passSettings).values({ hoaId: data.hoaId }).onConflictDoNothing();
      // Locked, so that the audit trail has the right change when two admins save at once.
      await data.tx
        .select({ id: passSettings.id })
        .from(passSettings)
        .where(data.owns(passSettings))
        .for('update');
      const before = await typesToApprove(data);
      const added = PASS_TYPES.filter(
        (type) => needsApproval.includes(type) && !before.includes(type),
      );
      const removed = before.filter((type) => !needsApproval.includes(type));
      if (added.length === 0 && removed.length === 0) {
        return;
      }
      await data.tx
        .update(passSettings)
        .set({
          needsApproval: PASS_TYPES.filter(
            (type) => !ALWAYS.includes(type) && needsApproval.includes(type),
          ),
          updatedAt: new Date(),
        })
        .where(data.owns(passSettings));
      await recordPassEvent(data, caller, PASS_AUDIT_ACTIONS.approvalChanged, { added, removed });
    });
  }
}

/** The types of pass that wait for an admin in this HOA. */
export async function typesToApprove(data: HoaData): Promise<readonly PassType[]> {
  const [settings] = await data.tx
    .select({ needsApproval: passSettings.needsApproval })
    .from(passSettings)
    .where(data.owns(passSettings));
  const more = settings?.needsApproval ?? [];
  return PASS_TYPES.filter((type) => ALWAYS.includes(type) || more.includes(type));
}
