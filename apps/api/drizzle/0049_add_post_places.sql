CREATE TABLE "announcement_places" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "announcement_places_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"announcement_id" bigint NOT NULL,
	"area_id" bigint,
	"block" text,
	CONSTRAINT "announcement_places_once" UNIQUE NULLS NOT DISTINCT("announcement_id","area_id","block"),
	CONSTRAINT "announcement_places_somewhere" CHECK ("announcement_places"."area_id" IS NOT NULL OR "announcement_places"."block" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "announcement_places" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_places" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcements" DROP CONSTRAINT "announcements_audience_valid";--> statement-breakpoint
DROP INDEX "lots_hoa_id_area_id_index";--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "guards_see" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "block" text GENERATED ALWAYS AS (upper(regexp_replace(substring("name" from '(?i)\m(?:block|blk)(?:[\s.#:-]*(?=[0-9])|[\s.#:-]+(?!lot\M))([0-9a-z]+)\M'), '^0+(?=[0-9])', ''))) STORED;--> statement-breakpoint
ALTER TABLE "announcement_places" ADD CONSTRAINT "announcement_places_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_places" ADD CONSTRAINT "announcement_places_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_places" ADD CONSTRAINT "announcement_places_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "announcement_places_hoa_id_index" ON "announcement_places" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "announcement_places_area_id_index" ON "announcement_places" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "lots_hoa_id_area_id_block_index" ON "lots" USING btree ("hoa_id","area_id","block");--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_guards_see_for_places" CHECK (NOT "announcements"."guards_see" OR "announcements"."audience" = 'places');--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_audience_valid" CHECK ("announcements"."audience" IN ('everyone', 'residents', 'places'));--> statement-breakpoint
CREATE POLICY "announcement_places_hoa_scope" ON "announcement_places" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "announcement_places"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "announcement_places"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);