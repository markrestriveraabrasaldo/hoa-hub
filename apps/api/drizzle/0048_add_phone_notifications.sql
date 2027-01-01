CREATE TABLE "push_choices" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_choices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"membership_id" bigint NOT NULL,
	"group_off" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "push_choices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_devices" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_devices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"account_id" bigint NOT NULL,
	"address" text NOT NULL,
	"address_hash" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_sends" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_sends_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"notification_id" bigint NOT NULL,
	"device_id" bigint NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ending" text
);
--> statement-breakpoint
ALTER TABLE "push_sends" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Written by hand: the column first, then its default, so that what was saved before this migration is not sent to anyone.
ALTER TABLE "notifications" ADD COLUMN "push_after" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "push_after" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "push_choices" ADD CONSTRAINT "push_choices_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_choices" ADD CONSTRAINT "push_choices_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_sends" ADD CONSTRAINT "push_sends_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_sends" ADD CONSTRAINT "push_sends_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_sends" ADD CONSTRAINT "push_sends_device_id_push_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."push_devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_choices_hoa_id_once" ON "push_choices" USING btree ("hoa_id","membership_id","group_off");--> statement-breakpoint
CREATE UNIQUE INDEX "push_devices_address_hash_unique" ON "push_devices" USING btree ("address_hash");--> statement-breakpoint
CREATE INDEX "push_devices_account_id_index" ON "push_devices" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "push_sends_hoa_id_once" ON "push_sends" USING btree ("hoa_id","notification_id","device_id");--> statement-breakpoint
CREATE INDEX "push_sends_device_id_index" ON "push_sends" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "notifications_push_after_index" ON "notifications" USING btree ("push_after") WHERE "notifications"."push_after" IS NOT NULL;--> statement-breakpoint
CREATE POLICY "push_choices_hoa_scope" ON "push_choices" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "push_choices"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "push_choices"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "push_sends_hoa_scope" ON "push_sends" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "push_sends"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "push_sends"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
-- Written by hand: drizzle-kit does not generate FORCE (DB-7).
ALTER TABLE "push_choices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "push_sends" FORCE ROW LEVEL SECURITY;
