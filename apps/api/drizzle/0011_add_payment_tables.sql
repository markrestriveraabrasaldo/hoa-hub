CREATE TABLE "allocations" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "allocations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"payment_id" bigint NOT NULL,
	"charge_id" bigint NOT NULL,
	"amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocations_amount_valid" CHECK ("allocations"."amount" BETWEEN 1 AND 1000000000)
);
--> statement-breakpoint
ALTER TABLE "allocations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "charges" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "charges_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"month" date,
	"description" text,
	"amount" bigint NOT NULL,
	"due_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "charges_lot_id_month_unique" UNIQUE("lot_id","month"),
	CONSTRAINT "charges_id_hoa_id_unique" UNIQUE("id","hoa_id"),
	CONSTRAINT "charges_kind_valid" CHECK ("charges"."kind" IN ('monthly_dues', 'one_off')),
	CONSTRAINT "charges_month_only_for_dues" CHECK (("charges"."kind" = 'monthly_dues') = ("charges"."month" IS NOT NULL)),
	CONSTRAINT "charges_description_only_for_one_off" CHECK (("charges"."kind" = 'one_off') = ("charges"."description" IS NOT NULL)),
	CONSTRAINT "charges_month_first_of_month" CHECK (EXTRACT(DAY FROM "charges"."month") = 1),
	CONSTRAINT "charges_description_length" CHECK (char_length("charges"."description") BETWEEN 1 AND 200),
	CONSTRAINT "charges_amount_valid" CHECK ("charges"."amount" BETWEEN 1 AND 1000000000)
);
--> statement-breakpoint
ALTER TABLE "charges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "dues_settings" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "dues_settings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"monthly_amount" bigint,
	"currency" text DEFAULT 'PHP' NOT NULL,
	"time_zone" text DEFAULT 'Asia/Manila' NOT NULL,
	"due_day" integer DEFAULT 15 NOT NULL,
	"partial_payments_allowed" boolean DEFAULT true NOT NULL,
	"payment_details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dues_settings_hoa_id_unique" UNIQUE("hoa_id"),
	CONSTRAINT "dues_settings_monthly_amount_valid" CHECK ("dues_settings"."monthly_amount" BETWEEN 1 AND 1000000000),
	CONSTRAINT "dues_settings_currency_valid" CHECK ("dues_settings"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "dues_settings_due_day_valid" CHECK ("dues_settings"."due_day" BETWEEN 1 AND 28),
	CONSTRAINT "dues_settings_payment_details_length" CHECK (char_length("dues_settings"."payment_details") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "dues_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lot_dues_overrides" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "lot_dues_overrides_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"monthly_amount" bigint NOT NULL,
	"starts_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lot_dues_overrides_lot_id_starts_on_unique" UNIQUE("lot_id","starts_on"),
	CONSTRAINT "lot_dues_overrides_monthly_amount_valid" CHECK ("lot_dues_overrides"."monthly_amount" BETWEEN 1 AND 1000000000),
	CONSTRAINT "lot_dues_overrides_starts_on_first_of_month" CHECK (EXTRACT(DAY FROM "lot_dues_overrides"."starts_on") = 1)
);
--> statement-breakpoint
ALTER TABLE "lot_dues_overrides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"submitted_by_account_id" bigint NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"amount_claimed" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"method" text NOT NULL,
	"reference_number" text,
	"reference_key" text GENERATED ALWAYS AS (upper(regexp_replace("payments"."reference_number", '[\s-]', '', 'g'))) STORED,
	"extra_money" text DEFAULT 'credit' NOT NULL,
	"submission_key" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"amount_received" bigint,
	"reviewed_by_account_id" bigint,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"note" text,
	"replaces_payment_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_id_hoa_id_unique" UNIQUE("id","hoa_id"),
	CONSTRAINT "payments_replaces_payment_id_unique" UNIQUE("replaces_payment_id"),
	CONSTRAINT "payments_hoa_id_submission_key_unique" UNIQUE("hoa_id","submission_key"),
	CONSTRAINT "payments_status_valid" CHECK ("payments"."status" IN ('pending', 'approved', 'rejected', 'cancelled')),
	CONSTRAINT "payments_method_valid" CHECK ("payments"."method" IN ('gcash', 'bank_transfer', 'cash', 'other')),
	CONSTRAINT "payments_extra_money_valid" CHECK ("payments"."extra_money" IN ('credit', 'refund')),
	CONSTRAINT "payments_amount_claimed_valid" CHECK ("payments"."amount_claimed" BETWEEN 1 AND 1000000000),
	CONSTRAINT "payments_amount_received_valid" CHECK ("payments"."amount_received" BETWEEN 1 AND 1000000000),
	CONSTRAINT "payments_reference_number_length" CHECK (char_length("payments"."reference_number") <= 100 AND "payments"."reference_key" <> ''),
	CONSTRAINT "payments_rejection_reason_length" CHECK (char_length("payments"."rejection_reason") BETWEEN 1 AND 500),
	CONSTRAINT "payments_note_length" CHECK (char_length("payments"."note") BETWEEN 1 AND 500),
	CONSTRAINT "payments_approved_is_complete" CHECK (("payments"."status" = 'approved') = ("payments"."amount_received" IS NOT NULL) AND ("payments"."status" <> 'approved' OR "payments"."reference_number" IS NOT NULL)),
	CONSTRAINT "payments_rejected_has_reason" CHECK (("payments"."status" = 'rejected') = ("payments"."rejection_reason" IS NOT NULL)),
	CONSTRAINT "payments_reviewed_has_reviewer" CHECK (("payments"."status" IN ('approved', 'rejected')) = ("payments"."reviewed_by_account_id" IS NOT NULL) AND ("payments"."reviewed_by_account_id" IS NULL) = ("payments"."reviewed_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "refunds_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"amount" bigint NOT NULL,
	"method" text NOT NULL,
	"reference_number" text NOT NULL,
	"recorded_by_account_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_id_hoa_id_unique" UNIQUE("id","hoa_id"),
	CONSTRAINT "refunds_amount_valid" CHECK ("refunds"."amount" BETWEEN 1 AND 1000000000),
	CONSTRAINT "refunds_method_valid" CHECK ("refunds"."method" IN ('gcash', 'bank_transfer', 'cash', 'other')),
	CONSTRAINT "refunds_reference_number_length" CHECK (char_length("refunds"."reference_number") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reversals" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reversals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"payment_id" bigint,
	"refund_id" bigint,
	"reason" text NOT NULL,
	"reversed_by_account_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reversals_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "reversals_refund_id_unique" UNIQUE("refund_id"),
	CONSTRAINT "reversals_one_target" CHECK (num_nonnulls("reversals"."payment_id", "reversals"."refund_id") = 1),
	CONSTRAINT "reversals_reason_length" CHECK (char_length("reversals"."reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
ALTER TABLE "reversals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_payment_in_same_hoa" FOREIGN KEY ("payment_id","hoa_id") REFERENCES "public"."payments"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_charge_in_same_hoa" FOREIGN KEY ("charge_id","hoa_id") REFERENCES "public"."charges"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dues_settings" ADD CONSTRAINT "dues_settings_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_dues_overrides" ADD CONSTRAINT "lot_dues_overrides_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_dues_overrides" ADD CONSTRAINT "lot_dues_overrides_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_submitted_by_account_id_accounts_id_fk" FOREIGN KEY ("submitted_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reviewed_by_account_id_accounts_id_fk" FOREIGN KEY ("reviewed_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_replaces_payment_in_same_hoa" FOREIGN KEY ("replaces_payment_id","hoa_id") REFERENCES "public"."payments"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_recorded_by_account_id_accounts_id_fk" FOREIGN KEY ("recorded_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_reversed_by_account_id_accounts_id_fk" FOREIGN KEY ("reversed_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_payment_in_same_hoa" FOREIGN KEY ("payment_id","hoa_id") REFERENCES "public"."payments"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_refund_in_same_hoa" FOREIGN KEY ("refund_id","hoa_id") REFERENCES "public"."refunds"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allocations_hoa_id_payment_id_index" ON "allocations" USING btree ("hoa_id","payment_id");--> statement-breakpoint
CREATE INDEX "allocations_hoa_id_charge_id_index" ON "allocations" USING btree ("hoa_id","charge_id");--> statement-breakpoint
CREATE INDEX "charges_hoa_id_lot_id_due_on_index" ON "charges" USING btree ("hoa_id","lot_id","due_on");--> statement-breakpoint
CREATE INDEX "lot_dues_overrides_hoa_id_lot_id_index" ON "lot_dues_overrides" USING btree ("hoa_id","lot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_hoa_id_reference_key_unique" ON "payments" USING btree ("hoa_id","reference_key") WHERE "payments"."status" IN ('pending', 'approved') AND "payments"."reference_key" <> 'CASH' AND "payments"."replaces_payment_id" IS NULL;--> statement-breakpoint
CREATE INDEX "payments_hoa_id_status_created_at_index" ON "payments" USING btree ("hoa_id","status","created_at");--> statement-breakpoint
CREATE INDEX "payments_hoa_id_lot_id_index" ON "payments" USING btree ("hoa_id","lot_id");--> statement-breakpoint
CREATE INDEX "payments_submitted_by_account_id_index" ON "payments" USING btree ("submitted_by_account_id");--> statement-breakpoint
CREATE INDEX "payments_reviewed_by_account_id_index" ON "payments" USING btree ("reviewed_by_account_id");--> statement-breakpoint
CREATE INDEX "refunds_hoa_id_lot_id_index" ON "refunds" USING btree ("hoa_id","lot_id");--> statement-breakpoint
CREATE INDEX "refunds_recorded_by_account_id_index" ON "refunds" USING btree ("recorded_by_account_id");--> statement-breakpoint
CREATE INDEX "reversals_hoa_id_index" ON "reversals" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "reversals_reversed_by_account_id_index" ON "reversals" USING btree ("reversed_by_account_id");--> statement-breakpoint
CREATE POLICY "allocations_hoa_scope" ON "allocations" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "allocations"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "allocations"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "charges_hoa_scope" ON "charges" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "charges"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "charges"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "dues_settings_hoa_scope" ON "dues_settings" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "dues_settings"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "dues_settings"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "lot_dues_overrides_hoa_scope" ON "lot_dues_overrides" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "lot_dues_overrides"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "lot_dues_overrides"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "payments_hoa_scope" ON "payments" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "payments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "payments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "refunds_hoa_scope" ON "refunds" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "refunds"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "refunds"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "reversals_hoa_scope" ON "reversals" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "reversals"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "reversals"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
-- Written by hand: the policies above must also apply to the owner of the tables,
-- which is who the app connects as.
ALTER TABLE "dues_settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lot_dues_overrides" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "charges" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "allocations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "refunds" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reversals" FORCE ROW LEVEL SECURITY;
