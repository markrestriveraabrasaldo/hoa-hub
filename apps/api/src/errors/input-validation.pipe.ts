import { Injectable, StandardSchemaValidationPipe } from '@nestjs/common';
import { type FieldProblem, InvalidInputError } from './app-errors.js';

/**
 * Checks every body, query and path value against the schema its route
 * declares, before the controller runs (API-5):
 *
 *     @Body({ schema: signInSchema }) body: SignInInput
 *
 * Write body schemas with `z.strictObject`, so a field the server did not
 * expect is rejected and not quietly dropped (SEC-3).
 */
@Injectable()
export class InputValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({
      exceptionFactory: (issues) =>
        new InvalidInputError(
          issues.map((issue): FieldProblem => ({
            field: (issue.path ?? [])
              .map((part) => String(typeof part === 'object' ? part.key : part))
              .join('.'),
            message: issue.message,
          })),
        ),
    });
  }
}
