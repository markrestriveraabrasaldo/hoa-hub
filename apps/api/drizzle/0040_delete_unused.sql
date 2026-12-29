ALTER TABLE "audit_entries" DROP CONSTRAINT "audit_entries_hoa_id_hoas_id_fk";
--> statement-breakpoint
ALTER TABLE "audit_entries" DROP CONSTRAINT "audit_entries_estate_id_estates_id_fk";
--> statement-breakpoint
ALTER TABLE "map_edit_locks" DROP CONSTRAINT "map_edit_locks_hoa_id_hoas_id_fk";
--> statement-breakpoint
ALTER TABLE "map_versions" DROP CONSTRAINT "map_versions_hoa_id_hoas_id_fk";
--> statement-breakpoint
ALTER TABLE "map_edit_locks" ADD CONSTRAINT "map_edit_locks_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_versions" ADD CONSTRAINT "map_versions_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE cascade ON UPDATE no action;