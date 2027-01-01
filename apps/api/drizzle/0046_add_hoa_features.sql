CREATE TABLE "hoa_features" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hoa_features_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"feature" text NOT NULL,
	"is_on" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hoa_features_hoa_id_feature_unique" UNIQUE("hoa_id","feature"),
	CONSTRAINT "hoa_features_feature_length" CHECK (char_length("hoa_features"."feature") BETWEEN 1 AND 50)
);
--> statement-breakpoint
ALTER TABLE "hoa_features" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "hoa_features" ADD CONSTRAINT "hoa_features_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "hoa_features_hoa_scope" ON "hoa_features" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "hoa_features"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "hoa_features"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
-- Drizzle cannot write this. Without it the owner of the table would skip the policy.
ALTER TABLE "hoa_features" FORCE ROW LEVEL SECURITY;
