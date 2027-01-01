import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import {
  type IdParam,
  idParamSchema,
  nameSchema,
  type PageInput,
  pageSchema,
} from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { clockTime } from './clock-time.js';
import { MAX_PEOPLE, PASS_TYPES } from './gate-pass.schema.js';
import { type PassChange, PassChangesService } from './pass-changes.service.js';
import {
  type PassDetails,
  type PassForm,
  type PassGroup,
  type PassInput,
  type PassList,
  PassesService,
  STAFF_MONTHS,
  type StaffPassInput,
} from './passes.service.js';

const PEOPLE_MESSAGE = `The number of people must be 1 to ${String(MAX_PEOPLE)}.`;

const people = z
  .number(PEOPLE_MESSAGE)
  .int(PEOPLE_MESSAGE)
  .min(1, PEOPLE_MESSAGE)
  .max(MAX_PEOPLE, PEOPLE_MESSAGE);

/** May be left empty. */
const note = z
  .string()
  .trim()
  .max(200, 'Use at most 200 characters.')
  .transform((typed) => (typed === '' ? null : typed));

const startsAt = clockTime('Pick when the visit starts.');
const endsAt = clockTime('Pick when the visit ends.');

const plateNumber = z
  .string()
  .max(50, 'Use at most 10 letters and numbers.')
  .default('')
  // `abc 1234` and `ABC-1234` are one car.
  .transform((typed) => typed.replaceAll(/[\s-]/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{0,10}$/, 'Use at most 10 letters and numbers.'))
  .transform((plate) => (plate === '' ? null : plate));

const visitorName = nameSchema('Enter the name of your visitor.');

const passSchema = z.strictObject({
  visitorName,
  // Household staff have a pass of their own kind.
  type: z.enum(PASS_TYPES, 'Pick what the visit is for.').exclude(['staff']),
  note: note.default(null),
  people,
  plateNumber,
  multiDay: z.boolean(),
  startsAt,
  endsAt,
});

const DAYS_MESSAGE = 'Pick the days they come.';
const workTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time.');

const staffPassSchema = z
  .strictObject({
    visitorName,
    workDays: z
      .array(z.number().int().min(0).max(6))
      .min(1, DAYS_MESSAGE)
      .max(7, DAYS_MESSAGE)
      .refine((days) => new Set(days).size === days.length, DAYS_MESSAGE)
      .transform((days) => days.toSorted((one, other) => one - other)),
    workFrom: workTime,
    workTo: workTime,
    months: z.union(
      STAFF_MONTHS.map((months) => z.literal(months)),
      'Pick how long they work for you.',
    ),
  })
  .refine(({ workFrom, workTo }) => workFrom < workTo, {
    path: ['workTo'],
    message: 'Pick a time after the start. A pass can’t go past midnight.',
  });

/** What is left out stays as it is. */
const changeSchema = z.strictObject({ startsAt, endsAt, people, note }).partial();

export const passListSchema = pageSchema.extend({
  group: z.enum(['active', 'history']).default('active'),
});

/** Members make passes for the visitors of their lot. Guards have no route here. */
@Allow('hoa_member')
@Needs('gate_passes')
@Controller()
export class PassesController {
  constructor(
    private readonly passes: PassesService,
    private readonly changes: PassChangesService,
  ) {}

  @Get('pass-form')
  form(@CurrentCaller() caller: Caller): Promise<PassForm> {
    return this.passes.form(caller);
  }

  @Get('passes')
  list(
    @CurrentCaller() caller: Caller,
    @Query({ schema: passListSchema }) { group, ...page }: PageInput & { group: PassGroup },
  ): Promise<PassList> {
    return this.passes.list(caller, group, page);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Get('passes/:id')
  one(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<PassDetails> {
    return this.passes.one(caller, id);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Post('lots/:id/passes')
  create(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: passSchema }) body: PassInput,
  ): Promise<{ readonly id: number }> {
    return this.passes.create(caller, id, body);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Post('lots/:id/staff-passes')
  createForStaff(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: staffPassSchema }) body: StaffPassInput,
  ): Promise<{ readonly id: number }> {
    return this.passes.createForStaff(caller, id, body);
  }

  /** For a day off or a vacation. Only the person who made it does this. */
  @Allow('hoa_admin', 'hoa_member')
  @Post('passes/:id/pause')
  @HttpCode(204)
  pause(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.changes.pause(caller, id, true);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Post('passes/:id/resume')
  @HttpCode(204)
  resume(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.changes.pause(caller, id, false);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Patch('passes/:id')
  @HttpCode(204)
  change(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: changeSchema }) body: PassChange,
  ): Promise<void> {
    return this.changes.change(caller, id, body);
  }

  @Allow('hoa_admin', 'hoa_member')
  @Post('passes/:id/cancel')
  @HttpCode(204)
  cancel(
    @CurrentCaller() caller: Caller,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ): Promise<void> {
    return this.changes.cancel(caller, id);
  }
}
