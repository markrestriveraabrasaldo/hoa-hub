CREATE TABLE "announcement_link_tries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcement_link_tries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"network_hash" text NOT NULL,
	"refused_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "announcement_photos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcement_photos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_photos_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "announcement_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "announcement_views" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcement_views_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"announcement_id" bigint NOT NULL,
	"account_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "announcement_views" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" text NOT NULL,
	"is_important" boolean NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"ends_on" date,
	"ended_at" timestamp with time zone,
	"photo_key" text,
	"author_account_id" bigint NOT NULL,
	"request_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	CONSTRAINT "announcements_title_length" CHECK (char_length("announcements"."title") BETWEEN 1 AND 100),
	CONSTRAINT "announcements_body_length" CHECK (char_length("announcements"."body") BETWEEN 1 AND 2000),
	CONSTRAINT "announcements_audience_valid" CHECK ("announcements"."audience" IN ('everyone', 'residents'))
);
--> statement-breakpoint
ALTER TABLE "announcements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "announcement_emails_off" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "announcement_photos" ADD CONSTRAINT "announcement_photos_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_views" ADD CONSTRAINT "announcement_views_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_views" ADD CONSTRAINT "announcement_views_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_views" ADD CONSTRAINT "announcement_views_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_account_id_accounts_id_fk" FOREIGN KEY ("author_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "announcement_link_tries_network_hash_index" ON "announcement_link_tries" USING btree ("network_hash");--> statement-breakpoint
CREATE INDEX "announcement_link_tries_created_at_index" ON "announcement_link_tries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "announcement_photos_hoa_id_index" ON "announcement_photos" USING btree ("hoa_id");--> statement-breakpoint
CREATE UNIQUE INDEX "announcement_views_once" ON "announcement_views" USING btree ("announcement_id","account_id");--> statement-breakpoint
CREATE INDEX "announcement_views_hoa_id_account_id_index" ON "announcement_views" USING btree ("hoa_id","account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "announcements_request_key" ON "announcements" USING btree ("hoa_id","author_account_id","request_key");--> statement-breakpoint
CREATE UNIQUE INDEX "announcements_one_pinned" ON "announcements" USING btree ("hoa_id") WHERE "announcements"."is_pinned";--> statement-breakpoint
CREATE INDEX "announcements_hoa_id_created_at_index" ON "announcements" USING btree ("hoa_id","created_at");--> statement-breakpoint
CREATE POLICY "announcement_photos_hoa_scope" ON "announcement_photos" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "announcement_photos"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "announcement_photos"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "announcement_views_hoa_scope" ON "announcement_views" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "announcement_views"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "announcement_views"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "announcements_hoa_scope" ON "announcements" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "announcements"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "announcements"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
-- Drizzle cannot write these. Without them the owner of the tables would skip the policies.
ALTER TABLE "announcements" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_views" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_photos" FORCE ROW LEVEL SECURITY;
