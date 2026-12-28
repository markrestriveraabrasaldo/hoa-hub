CREATE TABLE "refund_requests" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "refund_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"requested_by_account_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "refund_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "refund_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "submission_key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_requested_by_account_id_accounts_id_fk" FOREIGN KEY ("requested_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "refund_requests_lot_id_open_unique" ON "refund_requests" USING btree ("lot_id") WHERE "refund_requests"."closed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "refund_requests_hoa_id_lot_id_index" ON "refund_requests" USING btree ("hoa_id","lot_id");--> statement-breakpoint
CREATE INDEX "refund_requests_requested_by_account_id_index" ON "refund_requests" USING btree ("requested_by_account_id");--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_hoa_id_submission_key_unique" UNIQUE("hoa_id","submission_key");--> statement-breakpoint
CREATE POLICY "refund_requests_hoa_scope" ON "refund_requests" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "refund_requests"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "refund_requests"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);