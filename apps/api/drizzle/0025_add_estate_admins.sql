ALTER TABLE "invites" DROP CONSTRAINT "invites_role_valid";--> statement-breakpoint
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_role_valid";--> statement-breakpoint
ALTER TABLE "invites" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_coverages" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_duties" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "gates" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "guard_assignments" ALTER COLUMN "hoa_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "gate_duties" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "gates" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "gates" ADD COLUMN "kind" text DEFAULT 'village' NOT NULL;--> statement-breakpoint
ALTER TABLE "gates" ALTER COLUMN "kind" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD COLUMN "estate_id" bigint;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD CONSTRAINT "gate_coverages_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_duties" ADD CONSTRAINT "gate_duties_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gates" ADD CONSTRAINT "gates_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD CONSTRAINT "guard_assignments_estate_id_estates_id_fk" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_entries_estate_id_created_at_index" ON "audit_entries" USING btree ("estate_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "invites_one_open_per_email_in_estate" ON "invites" USING btree ("estate_id","email") WHERE "invites"."accepted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "memberships_estate_id_status_index" ON "memberships" USING btree ("estate_id","status");--> statement-breakpoint
CREATE INDEX "gate_coverages_estate_id_index" ON "gate_coverages" USING btree ("estate_id");--> statement-breakpoint
CREATE INDEX "gate_duties_estate_id_index" ON "gate_duties" USING btree ("estate_id");--> statement-breakpoint
CREATE INDEX "guard_assignments_estate_id_index" ON "guard_assignments" USING btree ("estate_id");--> statement-breakpoint
ALTER TABLE "gates" ADD CONSTRAINT "gates_estate_id_name_unique" UNIQUE("estate_id","name");--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_one_owner" CHECK (num_nonnulls("audit_entries"."hoa_id", "audit_entries"."estate_id") <= 1);--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_role_valid" CHECK (("invites"."hoa_id" IS NOT NULL AND "invites"."estate_id" IS NULL AND "invites"."role" IN ('hoa_admin', 'security'))
        OR ("invites"."hoa_id" IS NULL AND "invites"."estate_id" IS NOT NULL AND "invites"."role" IN ('estate_admin', 'security')));--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_role_valid" CHECK (("memberships"."hoa_id" IS NOT NULL AND "memberships"."estate_id" IS NULL AND "memberships"."role" IN ('hoa_admin', 'hoa_member', 'security'))
        OR ("memberships"."hoa_id" IS NULL AND "memberships"."estate_id" IS NOT NULL AND "memberships"."role" IN ('estate_admin', 'security') AND "memberships"."lot_id" IS NULL));--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD CONSTRAINT "gate_coverages_one_owner" CHECK (num_nonnulls("gate_coverages"."hoa_id", "gate_coverages"."estate_id") = 1);--> statement-breakpoint
ALTER TABLE "gate_duties" ADD CONSTRAINT "gate_duties_one_owner" CHECK (num_nonnulls("gate_duties"."hoa_id", "gate_duties"."estate_id") = 1);--> statement-breakpoint
ALTER TABLE "gates" ADD CONSTRAINT "gates_one_owner" CHECK (num_nonnulls("gates"."hoa_id", "gates"."estate_id") = 1);--> statement-breakpoint
ALTER TABLE "gates" ADD CONSTRAINT "gates_kind_valid" CHECK ("gates"."kind" = 'village' OR ("gates"."kind" = 'outer' AND "gates"."estate_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD CONSTRAINT "guard_assignments_one_owner" CHECK (num_nonnulls("guard_assignments"."hoa_id", "guard_assignments"."estate_id") = 1);--> statement-breakpoint
ALTER POLICY "audit_entries_hoa_scope" ON "audit_entries" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "audit_entries"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "audit_entries"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "audit_entries"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "audit_entries"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "invites_hoa_scope" ON "invites" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "invites"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "invites"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "invites"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "invites"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "memberships_hoa_scope" ON "memberships" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "memberships"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "memberships"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "memberships"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "memberships"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "gate_coverages_hoa_scope" ON "gate_coverages" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gate_coverages"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gate_coverages"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gate_coverages"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gate_coverages"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "gate_duties_hoa_scope" ON "gate_duties" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gate_duties"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gate_duties"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gate_duties"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gate_duties"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "gates_hoa_scope" ON "gates" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gates"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gates"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gates"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "gates"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);--> statement-breakpoint
ALTER POLICY "guard_assignments_hoa_scope" ON "guard_assignments" TO public USING (current_setting('app.all_hoas', true) = 'on' OR "guard_assignments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "guard_assignments"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "guard_assignments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint OR "guard_assignments"."estate_id" = NULLIF(current_setting('app.estate_id', true), '')::bigint);