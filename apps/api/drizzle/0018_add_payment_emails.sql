CREATE TABLE "payment_emails" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payment_emails_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"account_id" bigint NOT NULL,
	"news" jsonb NOT NULL,
	"retry_after" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_emails" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_emails" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_emails" ADD CONSTRAINT "payment_emails_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_emails" ADD CONSTRAINT "payment_emails_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_emails" ADD CONSTRAINT "payment_emails_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_emails_retry_after_index" ON "payment_emails" USING btree ("retry_after");--> statement-breakpoint
CREATE INDEX "payment_emails_hoa_id_lot_id_index" ON "payment_emails" USING btree ("hoa_id","lot_id");--> statement-breakpoint
CREATE INDEX "payment_emails_account_id_index" ON "payment_emails" USING btree ("account_id");--> statement-breakpoint
CREATE POLICY "payment_emails_hoa_scope" ON "payment_emails" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "payment_emails"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "payment_emails"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);