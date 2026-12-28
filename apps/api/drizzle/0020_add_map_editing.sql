DROP INDEX "map_places_version_id_index";--> statement-breakpoint
DROP INDEX "map_roads_version_id_index";--> statement-breakpoint
ALTER TABLE "map_edit_locks" ADD COLUMN "has_edits" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "map_lots" ADD COLUMN "key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "map_places" ADD COLUMN "key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "map_roads" ADD COLUMN "key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "map_versions" ADD COLUMN "revision" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "map_lots" ADD CONSTRAINT "map_lots_version_id_key_unique" UNIQUE("version_id","key");--> statement-breakpoint
ALTER TABLE "map_places" ADD CONSTRAINT "map_places_version_id_key_unique" UNIQUE("version_id","key");--> statement-breakpoint
ALTER TABLE "map_roads" ADD CONSTRAINT "map_roads_version_id_key_unique" UNIQUE("version_id","key");