ALTER TABLE "map_roads" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "map_roads" ADD CONSTRAINT "map_roads_name_length" CHECK (char_length("map_roads"."name") BETWEEN 1 AND 100);