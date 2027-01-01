ALTER TABLE "invites" DROP CONSTRAINT "invites_role_valid";--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "product_owner_until" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "invites_one_open_per_email_of_product_owners" ON "invites" USING btree ("email") WHERE "invites"."accepted_at" IS NULL AND "invites"."role" = 'product_owner';--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_role_valid" CHECK (("invites"."hoa_id" IS NOT NULL AND "invites"."estate_id" IS NULL AND "invites"."role" IN ('hoa_admin', 'security'))
        OR ("invites"."hoa_id" IS NULL AND "invites"."estate_id" IS NOT NULL AND "invites"."role" IN ('estate_admin', 'security'))
        OR ("invites"."hoa_id" IS NULL AND "invites"."estate_id" IS NULL AND "invites"."role" = 'product_owner'));--> statement-breakpoint
-- The history of Product Owners starts with those who are one already.
SELECT set_config('app.all_hoas', 'on', true);--> statement-breakpoint
INSERT INTO "audit_entries" ("action", "target_type", "target_id", "created_at")
SELECT 'first_product_owner_added', 'account', "id", "created_at" FROM "accounts" WHERE "is_product_owner";--> statement-breakpoint
SELECT set_config('app.all_hoas', '', true);
