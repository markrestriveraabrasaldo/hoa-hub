-- The two new rules come first and the old one goes last, so there is no moment without a rule.
ALTER TABLE "memberships" ADD COLUMN "last_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "erased_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "open_membership_id" bigint;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_open_membership_id_memberships_id_fk" FOREIGN KEY ("open_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_one_per_account_and_hoa" ON "memberships" USING btree ("account_id","hoa_id") WHERE "memberships"."status" NOT IN ('removed', 'rejected', 'expired');--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_one_for_guards_and_estates" ON "memberships" USING btree ("account_id") WHERE ("memberships"."role" = 'security' OR "memberships"."estate_id" IS NOT NULL) AND "memberships"."status" NOT IN ('removed', 'rejected', 'expired');--> statement-breakpoint
CREATE INDEX "memberships_account_id_index" ON "memberships" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "sessions_open_membership_id_index" ON "sessions" USING btree ("open_membership_id");--> statement-breakpoint
DROP INDEX "memberships_one_per_account";
