CREATE TABLE "invites" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "invites_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by_account_id" bigint NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"email_sent_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invites_role_valid" CHECK ("invites"."role" IN ('hoa_admin', 'security')),
	CONSTRAINT "invites_email_lower_case" CHECK ("invites"."email" = lower("invites"."email"))
);
--> statement-breakpoint
ALTER TABLE "invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "hoas" ADD COLUMN "join_code" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_invited_by_account_id_accounts_id_fk" FOREIGN KEY ("invited_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invites_one_open_per_email" ON "invites" USING btree ("hoa_id","email") WHERE "invites"."accepted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "invites_hoa_id_created_at_index" ON "invites" USING btree ("hoa_id","created_at");--> statement-breakpoint
CREATE INDEX "invites_invited_by_account_id_index" ON "invites" USING btree ("invited_by_account_id");--> statement-breakpoint
ALTER TABLE "hoas" ADD CONSTRAINT "hoas_join_code_unique" UNIQUE("join_code");--> statement-breakpoint
CREATE POLICY "invites_hoa_scope" ON "invites" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "invites"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "invites"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);