CREATE TABLE "receipts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "receipts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"payment_id" bigint,
	"file_key" uuid,
	"file_type" text NOT NULL,
	"exact_fingerprint" text NOT NULL,
	"visual_fingerprint" text NOT NULL,
	"looks_like_receipt_id" bigint,
	"replaced_at" timestamp with time zone,
	"delete_after" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipts_id_hoa_id_unique" UNIQUE("id","hoa_id"),
	CONSTRAINT "receipts_file_key_unique" UNIQUE("file_key"),
	CONSTRAINT "receipts_unused_is_deleted" CHECK ("receipts"."payment_id" IS NOT NULL OR "receipts"."delete_after" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "receipts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_payment_in_same_hoa" FOREIGN KEY ("payment_id","hoa_id") REFERENCES "public"."payments"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_looks_like_receipt_in_same_hoa" FOREIGN KEY ("looks_like_receipt_id","hoa_id") REFERENCES "public"."receipts"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_payment_id_unique" ON "receipts" USING btree ("payment_id") WHERE "receipts"."replaced_at" IS NULL;--> statement-breakpoint
CREATE INDEX "receipts_hoa_id_exact_fingerprint_index" ON "receipts" USING btree ("hoa_id","exact_fingerprint");--> statement-breakpoint
CREATE INDEX "receipts_payment_id_index" ON "receipts" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "receipts_looks_like_receipt_id_index" ON "receipts" USING btree ("looks_like_receipt_id");--> statement-breakpoint
CREATE INDEX "receipts_delete_after_index" ON "receipts" USING btree ("delete_after") WHERE "receipts"."file_key" IS NOT NULL;--> statement-breakpoint
CREATE POLICY "receipts_hoa_scope" ON "receipts" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "receipts"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "receipts"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);