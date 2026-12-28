-- A moved payment may repeat the reference number of the payment it replaces.
-- That is safe only once the other payment is reversed, so the database asks
-- for the reversal first (add-manual-payment, design Decision 8).
CREATE FUNCTION "refuse_replacing_live_payment"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "reversals" WHERE "reversals"."payment_id" = NEW."replaces_payment_id"
  ) THEN
    RAISE EXCEPTION 'A payment can only replace one that is reversed.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_replaces_reversed_payment';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "payments_replace_reversed_only"
BEFORE INSERT OR UPDATE OF "replaces_payment_id" ON "payments"
FOR EACH ROW WHEN (NEW."replaces_payment_id" IS NOT NULL)
EXECUTE FUNCTION "refuse_replacing_live_payment"();
