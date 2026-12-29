CREATE TABLE "notifications" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint,
	"estate_id" bigint,
	"account_id" bigint NOT NULL,
	"news" jsonb NOT NULL,
	"email_after" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_one_owner" CHECK (num_nonnulls("notifications"."hoa_id", "notifications"."estate_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wrong_scans" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "wrong_scans_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"account_id" bigint NOT NULL,
	"pauses" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wrong_scans" ADD CONSTRAINT "wrong_scans_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_hoa_id_index" ON "notifications" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "notifications_estate_id_index" ON "notifications" USING btree ("estate_id");--> statement-breakpoint
CREATE INDEX "notifications_account_id_created_at_index" ON "notifications" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_email_after_index" ON "notifications" USING btree ("email_after") WHERE "notifications"."email_after" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "wrong_scans_account_id_index" ON "wrong_scans" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "wrong_scans_created_at_index" ON "wrong_scans" USING btree ("created_at");--> statement-breakpoint
CREATE POLICY "notifications_hoa_scope" ON "notifications" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "notifications"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "notifications"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "notifications"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "notifications"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "notifications" FORCE ROW LEVEL SECURITY;
