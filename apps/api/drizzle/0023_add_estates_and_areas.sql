CREATE TABLE "areas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "areas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"parent_id" bigint,
	"estate_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "areas_parent_id_name_unique" UNIQUE("parent_id","name"),
	CONSTRAINT "areas_estate_id_name_unique" UNIQUE("estate_id","name"),
	CONSTRAINT "areas_name_length" CHECK (char_length("areas"."name") BETWEEN 1 AND 100),
	CONSTRAINT "areas_kind_valid" CHECK (("areas"."kind" = 'village' AND "areas"."parent_id" IS NULL) OR ("areas"."kind" = 'phase' AND "areas"."parent_id" IS NOT NULL AND "areas"."estate_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "estates" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "estates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "estates_name_unique" UNIQUE("name"),
	CONSTRAINT "estates_name_length" CHECK (char_length("estates"."name") BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE TABLE "hoa_areas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hoa_areas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"area_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hoa_areas_area_id_unique" UNIQUE("area_id")
);
--> statement-breakpoint
ALTER TABLE "hoa_areas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lots" ADD COLUMN "area_id" bigint;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_parent_id_areas_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hoa_areas" ADD CONSTRAINT "hoa_areas_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hoa_areas" ADD CONSTRAINT "hoa_areas_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hoa_areas_hoa_id_index" ON "hoa_areas" USING btree ("hoa_id");--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lots_hoa_id_area_id_index" ON "lots" USING btree ("hoa_id","area_id");--> statement-breakpoint
CREATE INDEX "lots_area_id_index" ON "lots" USING btree ("area_id");--> statement-breakpoint
CREATE POLICY "hoa_areas_hoa_scope" ON "hoa_areas" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "hoa_areas"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "hoa_areas"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "hoa_areas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Every HOA so far is one village with no estate, and all its lots are in it (add-gate-pass, Migration Plan).
SELECT set_config('app.all_hoas', 'on', true);--> statement-breakpoint
WITH "numbered" AS (
	SELECT "id" AS "hoa_id", "name", nextval(pg_get_serial_sequence('areas', 'id')) AS "area_id" FROM "hoas"
), "villages" AS (
	INSERT INTO "areas" ("id", "kind", "name") OVERRIDING SYSTEM VALUE
	SELECT "area_id", 'village', "name" FROM "numbered"
), "placed" AS (
	UPDATE "lots" SET "area_id" = "numbered"."area_id" FROM "numbered" WHERE "lots"."hoa_id" = "numbered"."hoa_id"
)
INSERT INTO "hoa_areas" ("hoa_id", "area_id") SELECT "hoa_id", "area_id" FROM "numbered";--> statement-breakpoint
SELECT set_config('app.all_hoas', '', true);
