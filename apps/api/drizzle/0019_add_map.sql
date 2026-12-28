CREATE TABLE "map_edit_locks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_edit_locks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"account_id" bigint NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_edit_locks_hoa_id_unique" UNIQUE("hoa_id")
);
--> statement-breakpoint
ALTER TABLE "map_edit_locks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_edit_locks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "map_lots" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_lots_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"version_id" bigint NOT NULL,
	"lot_id" bigint,
	"lot_name" text,
	"shape" geometry(Geometry, 4326) NOT NULL,
	"street" text,
	CONSTRAINT "map_lots_version_id_lot_id_unique" UNIQUE("version_id","lot_id"),
	CONSTRAINT "map_lots_shape_valid" CHECK (GeometryType("map_lots"."shape") IN ('POINT', 'POLYGON') AND NOT ST_IsEmpty("map_lots"."shape")),
	CONSTRAINT "map_lots_linked_has_name" CHECK ("map_lots"."lot_id" IS NULL OR "map_lots"."lot_name" IS NOT NULL),
	CONSTRAINT "map_lots_street_length" CHECK (char_length("map_lots"."street") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "map_lots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_lots" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "map_places" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_places_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"version_id" bigint NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"shape" geometry(Geometry, 4326) NOT NULL,
	"photo_key" uuid,
	"opening_hours" text,
	"note" text,
	"is_main_gate" boolean DEFAULT false NOT NULL,
	CONSTRAINT "map_places_type_valid" CHECK ("map_places"."type" IN ('gate', 'guardhouse', 'clubhouse', 'pool', 'park', 'court', 'chapel', 'playground', 'parking', 'other')),
	CONSTRAINT "map_places_shape_valid" CHECK (GeometryType("map_places"."shape") IN ('POINT') AND NOT ST_IsEmpty("map_places"."shape")),
	CONSTRAINT "map_places_main_gate_is_gate" CHECK (NOT "map_places"."is_main_gate" OR "map_places"."type" = 'gate')
);
--> statement-breakpoint
ALTER TABLE "map_places" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_places" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "map_roads" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_roads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"version_id" bigint NOT NULL,
	"shape" geometry(Geometry, 4326) NOT NULL,
	CONSTRAINT "map_roads_shape_valid" CHECK (GeometryType("map_roads"."shape") IN ('LINESTRING') AND NOT ST_IsEmpty("map_roads"."shape"))
);
--> statement-breakpoint
ALTER TABLE "map_roads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_roads" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "map_versions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_versions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"status" text NOT NULL,
	"number" integer,
	"published_by_account_id" bigint,
	"published_at" timestamp with time zone,
	"edited_by_support" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_versions_hoa_id_number_unique" UNIQUE("hoa_id","number"),
	CONSTRAINT "map_versions_id_hoa_id_unique" UNIQUE("id","hoa_id"),
	CONSTRAINT "map_versions_status_valid" CHECK ("map_versions"."status" IN ('draft', 'published', 'superseded')),
	CONSTRAINT "map_versions_number_positive" CHECK ("map_versions"."number" > 0),
	CONSTRAINT "map_versions_published_is_complete" CHECK (num_nonnulls("map_versions"."number", "map_versions"."published_by_account_id", "map_versions"."published_at") = CASE WHEN "map_versions"."status" = 'draft' THEN 0 ELSE 3 END)
);
--> statement-breakpoint
ALTER TABLE "map_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_images" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "plan_images_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"version_id" bigint NOT NULL,
	"file_key" uuid NOT NULL,
	"corners" geometry(Geometry, 4326) NOT NULL,
	"opacity_percent" integer NOT NULL,
	CONSTRAINT "plan_images_version_id_unique" UNIQUE("version_id"),
	CONSTRAINT "plan_images_corners_valid" CHECK (GeometryType("plan_images"."corners") IN ('MULTIPOINT') AND NOT ST_IsEmpty("plan_images"."corners") AND ST_NumGeometries("plan_images"."corners") = 4),
	CONSTRAINT "plan_images_opacity_percent_valid" CHECK ("plan_images"."opacity_percent" BETWEEN 0 AND 100)
);
--> statement-breakpoint
ALTER TABLE "plan_images" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "plan_images" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "map_edit_locks" ADD CONSTRAINT "map_edit_locks_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_edit_locks" ADD CONSTRAINT "map_edit_locks_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_lots" ADD CONSTRAINT "map_lots_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_lots" ADD CONSTRAINT "map_lots_version_in_same_hoa" FOREIGN KEY ("version_id","hoa_id") REFERENCES "public"."map_versions"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_lots" ADD CONSTRAINT "map_lots_lot_in_same_hoa" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE set null ("lot_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_places" ADD CONSTRAINT "map_places_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_places" ADD CONSTRAINT "map_places_version_in_same_hoa" FOREIGN KEY ("version_id","hoa_id") REFERENCES "public"."map_versions"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_roads" ADD CONSTRAINT "map_roads_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_roads" ADD CONSTRAINT "map_roads_version_in_same_hoa" FOREIGN KEY ("version_id","hoa_id") REFERENCES "public"."map_versions"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_versions" ADD CONSTRAINT "map_versions_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_versions" ADD CONSTRAINT "map_versions_published_by_account_id_accounts_id_fk" FOREIGN KEY ("published_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_images" ADD CONSTRAINT "plan_images_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_images" ADD CONSTRAINT "plan_images_version_in_same_hoa" FOREIGN KEY ("version_id","hoa_id") REFERENCES "public"."map_versions"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_edit_locks_account_id_index" ON "map_edit_locks" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "map_lots_hoa_id_version_id_index" ON "map_lots" USING btree ("hoa_id","version_id");--> statement-breakpoint
CREATE INDEX "map_lots_lot_id_index" ON "map_lots" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "map_lots_shape_index" ON "map_lots" USING gist ("shape");--> statement-breakpoint
CREATE UNIQUE INDEX "map_places_one_main_gate" ON "map_places" USING btree ("version_id") WHERE "map_places"."is_main_gate";--> statement-breakpoint
CREATE INDEX "map_places_hoa_id_version_id_index" ON "map_places" USING btree ("hoa_id","version_id");--> statement-breakpoint
CREATE INDEX "map_places_version_id_index" ON "map_places" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "map_places_shape_index" ON "map_places" USING gist ("shape");--> statement-breakpoint
CREATE INDEX "map_roads_hoa_id_version_id_index" ON "map_roads" USING btree ("hoa_id","version_id");--> statement-breakpoint
CREATE INDEX "map_roads_version_id_index" ON "map_roads" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "map_roads_shape_index" ON "map_roads" USING gist ("shape");--> statement-breakpoint
CREATE UNIQUE INDEX "map_versions_one_draft" ON "map_versions" USING btree ("hoa_id") WHERE "map_versions"."status" = 'draft';--> statement-breakpoint
CREATE UNIQUE INDEX "map_versions_one_published" ON "map_versions" USING btree ("hoa_id") WHERE "map_versions"."status" = 'published';--> statement-breakpoint
CREATE INDEX "map_versions_published_by_account_id_index" ON "map_versions" USING btree ("published_by_account_id");--> statement-breakpoint
CREATE INDEX "plan_images_hoa_id_index" ON "plan_images" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "plan_images_corners_index" ON "plan_images" USING gist ("corners");--> statement-breakpoint
CREATE POLICY "map_edit_locks_hoa_scope" ON "map_edit_locks" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_edit_locks"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_edit_locks"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "map_lots_hoa_scope" ON "map_lots" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_lots"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_lots"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "map_places_hoa_scope" ON "map_places" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_places"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_places"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "map_roads_hoa_scope" ON "map_roads" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_roads"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_roads"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "map_versions_hoa_scope" ON "map_versions" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "map_versions"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "map_versions"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "plan_images_hoa_scope" ON "plan_images" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "plan_images"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "plan_images"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);