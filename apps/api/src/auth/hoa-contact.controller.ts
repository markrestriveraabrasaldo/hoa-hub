import { Body, Controller, Get, HttpCode, Put } from '@nestjs/common';
import { z } from 'zod';
import { Allow, CurrentCaller } from './access.js';
import { emailSchema, phoneSchema } from './auth-input.js';
import type { Caller } from './caller.js';
import { type HoaContact, HoaContactService } from './hoa-contact.service.js';

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time.');
/** Empty on a day that the office is closed. */
const hoursSchema = z
  .strictObject({ open: timeSchema, close: timeSchema })
  .refine(({ open, close }) => open < close, 'The office has to close after it opens.')
  .nullable();
const contactSchema = z.strictObject({
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), emailSchema], 'Enter a valid email address.'))
    .transform((email) => (email === '' ? null : email)),
  place: z
    .string()
    .trim()
    .max(200, 'Use at most 200 characters.')
    .transform((place) => (place === '' ? null : place)),
  weekdays: hoursSchema,
  saturday: hoursSchema,
  sunday: hoursSchema,
});

/** How residents reach their HOA. Nobody can ask about another HOA: whose it is comes from the session. */
@Controller('hoa-contact')
export class HoaContactController {
  constructor(private readonly contacts: HoaContactService) {}

  /** Also for someone who asked to join, because they have nobody else to ask. */
  @Allow('signed_in')
  @Get()
  async get(@CurrentCaller() caller: Caller): Promise<{ contact: HoaContact | null }> {
    return { contact: await this.contacts.get(caller) };
  }

  @Allow('hoa_admin')
  @Put()
  @HttpCode(204)
  change(
    @CurrentCaller() caller: Caller,
    @Body({ schema: contactSchema }) body: HoaContact,
  ): Promise<void> {
    return this.contacts.change(caller, body);
  }
}
