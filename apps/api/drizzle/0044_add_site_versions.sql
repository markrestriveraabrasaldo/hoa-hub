CREATE TABLE "site_versions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "site_versions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"content" jsonb NOT NULL,
	"account_id" bigint NOT NULL,
	"published_at" timestamp with time zone,
	"policy_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_versions_live_has_policy_date" CHECK (("site_versions"."published_at" IS NULL) = ("site_versions"."policy_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "site_versions" ADD CONSTRAINT "site_versions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "site_versions_one_draft" ON "site_versions" USING btree ((true)) WHERE "site_versions"."published_at" IS NULL;--> statement-breakpoint
CREATE INDEX "site_versions_published_at_index" ON "site_versions" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "site_versions_account_id_index" ON "site_versions" USING btree ("account_id");