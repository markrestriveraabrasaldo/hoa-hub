import { AppError } from '../errors/app-errors.js';

/** The HOA's admins have not said where to pay yet. */
export class PaymentsNotSetUpError extends AppError {
  override readonly name = 'PaymentsNotSetUpError';
  readonly status = 409;
  readonly code = 'payments_not_set_up';

  constructor() {
    super('Your HOA hasn’t set up payments yet. Ask your HOA Admin.');
  }
}

/** The lot has as many payments waiting for review as it may have. */
export class TooManyWaitingError extends AppError {
  override readonly name = 'TooManyWaitingError';
  readonly status = 409;
  readonly code = 'too_many_waiting';

  constructor(limit: number) {
    super(
      `Your lot has ${String(limit)} payments waiting for review. Wait for your HOA Admin to check them first.`,
    );
  }
}

/** The payment was reviewed or cancelled, so a member cannot change it. */
export class PaymentNotWaitingError extends AppError {
  override readonly name = 'PaymentNotWaitingError';
  readonly status = 409;
  readonly code = 'payment_not_waiting';

  constructor() {
    super('This payment is no longer waiting for review, so it can’t be changed.');
  }
}

/** Someone else changed the payment after this person opened it (design Decision 5). */
export class PaymentChangedError extends AppError {
  override readonly name = 'PaymentChangedError';
  readonly status = 409;
  readonly code = 'payment_changed';

  constructor() {
    super('This payment was changed after you opened it. Open it again to see the latest.');
  }
}

/** The file storage is down, so the receipt, and with it the payment, is not saved. */
export class ReceiptNotSavedError extends AppError {
  override readonly name = 'ReceiptNotSavedError';
  readonly status = 503;
  readonly code = 'receipt_not_saved';

  constructor() {
    super('We couldn’t save your receipt, so nothing was sent. Please try again.');
  }
}

/** Another admin decided first, or the member took the payment back. */
export class AlreadyReviewedError extends AppError {
  override readonly name = 'AlreadyReviewedError';
  readonly status = 409;
  readonly code = 'already_reviewed';

  constructor() {
    super('This payment was already handled. Nothing was changed.');
  }
}

/** Only money that was approved can be reversed. */
export class PaymentNotApprovedError extends AppError {
  override readonly name = 'PaymentNotApprovedError';
  readonly status = 409;
  readonly code = 'payment_not_approved';

  constructor() {
    super('Only an approved payment can be reversed.');
  }
}

/** A payment or a refund is reversed once. */
export class AlreadyReversedError extends AppError {
  override readonly name = 'AlreadyReversedError';
  readonly status = 409;
  readonly code = 'already_reversed';

  constructor() {
    super('This was already reversed. Nothing was changed.');
  }
}

/** A payment can stand in for another one only when that one is reversed, and only once. */
export class CannotReplaceError extends AppError {
  override readonly name = 'CannotReplaceError';
  readonly status = 409;
  readonly code = 'cannot_replace';

  constructor() {
    super('Reverse the payment first. A reversed payment can be recorded again once.');
  }
}

/** There is no credit to ask back. */
export class NoCreditError extends AppError {
  override readonly name = 'NoCreditError';
  readonly status = 409;
  readonly code = 'no_credit';

  constructor() {
    super('Your lot has no credit to send back.');
  }
}
