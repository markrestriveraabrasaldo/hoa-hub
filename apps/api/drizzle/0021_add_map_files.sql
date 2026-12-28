CREATE TABLE "map_files" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_files_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"key" uuid NOT NULL,
	"kind" text NOT NULL,
	"unused_since" timestamp with time zone DEFAULT now(),
	"is_going" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_files_key_hoa_id_unique" UNIQUE("key","hoa_id"),
	CONSTRAINT "map_files_kind_valid" CHECK ("map_files"."kind" IN ('plan', 'photo'))
);
--> statement-breakpoint
ALTER TABLE "map_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_files" ADD CONSTRAINT "map_files_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_files_hoa_id_index" ON "map_files" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "map_files_unused_since_index" ON "map_files" USING btree ("unused_since");--> statement-breakpoint
-- Write down the pictures that maps show already, before the links below ask for them.
SELECT set_config('app.all_hoas', 'on', true);--> statement-breakpoint
INSERT INTO "map_files" ("hoa_id", "key", "kind", "unused_since")
SELECT DISTINCT "hoa_id", "file_key", 'plan', NULL::timestamptz FROM "plan_images"
UNION ALL
SELECT DISTINCT "hoa_id", "photo_key", 'photo', NULL::timestamptz FROM "map_places" WHERE "photo_key" IS NOT NULL;--> statement-breakpoint
SELECT set_config('app.all_hoas', '', true);--> statement-breakpoint
ALTER TABLE "map_places" ADD CONSTRAINT "map_places_photo_in_same_hoa" FOREIGN KEY ("photo_key","hoa_id") REFERENCES "public"."map_files"("key","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_images" ADD CONSTRAINT "plan_images_file_in_same_hoa" FOREIGN KEY ("file_key","hoa_id") REFERENCES "public"."map_files"("key","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_places_photo_key_index" ON "map_places" USING btree ("photo_key");--> statement-breakpoint
CREATE INDEX "plan_images_file_key_index" ON "plan_images" USING btree ("file_key");--> statement-breakpoint
CREATE POLICY "map_files_hoa_scope" ON "map_files" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_files"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_files"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "map_files" FORCE ROW LEVEL SECURITY;
