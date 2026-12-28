CREATE TABLE "pass_settings" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pass_settings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"needs_approval" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pass_settings_hoa_id_unique" UNIQUE("hoa_id"),
	CONSTRAINT "pass_settings_needs_approval_valid" CHECK ("pass_settings"."needs_approval" <@ ARRAY['guest', 'delivery', 'service'])
);
--> statement-breakpoint
ALTER TABLE "pass_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "reviewed_by_account_id" bigint;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "pass_settings" ADD CONSTRAINT "pass_settings_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_reviewed_by_account_id_accounts_id_fk" FOREIGN KEY ("reviewed_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "passes_reviewed_by_account_id_index" ON "passes" USING btree ("reviewed_by_account_id");--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_rejection_reason_valid" CHECK (("passes"."status" = 'rejected') = ("passes"."rejection_reason" IS NOT NULL) AND char_length("passes"."rejection_reason") BETWEEN 1 AND 500);--> statement-breakpoint
CREATE POLICY "pass_settings_hoa_scope" ON "pass_settings" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "pass_settings"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "pass_settings"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "pass_settings" FORCE ROW LEVEL SECURITY;