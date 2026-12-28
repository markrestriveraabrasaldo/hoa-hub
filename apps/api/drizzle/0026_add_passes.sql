CREATE TABLE "passes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "passes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"created_by_account_id" bigint NOT NULL,
	"visitor_name" text NOT NULL,
	"type" text NOT NULL,
	"note" text,
	"people" integer NOT NULL,
	"plate_number" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"multi_day" boolean NOT NULL,
	"status" text NOT NULL,
	"code_seed" text NOT NULL,
	"link_token_hash" text NOT NULL,
	"backup_code_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passes_link_token_hash_unique" UNIQUE("link_token_hash"),
	CONSTRAINT "passes_backup_code_hash_unique" UNIQUE("backup_code_hash"),
	CONSTRAINT "passes_visitor_name_length" CHECK (char_length("passes"."visitor_name") BETWEEN 1 AND 100),
	CONSTRAINT "passes_note_length" CHECK (char_length("passes"."note") BETWEEN 1 AND 200),
	CONSTRAINT "passes_plate_number_valid" CHECK ("passes"."plate_number" ~ '^[A-Z0-9]{1,10}$'),
	CONSTRAINT "passes_people_valid" CHECK ("passes"."people" BETWEEN 1 AND 20),
	CONSTRAINT "passes_type_valid" CHECK ("passes"."type" IN ('guest', 'delivery', 'service', 'construction')),
	CONSTRAINT "passes_status_valid" CHECK ("passes"."status" IN ('waiting_approval', 'active', 'rejected', 'not_approved', 'cancelled', 'ended')),
	CONSTRAINT "passes_times_valid" CHECK ("passes"."ends_at" > "passes"."starts_at" AND "passes"."ends_at" <= "passes"."starts_at" + CASE WHEN "passes"."multi_day" THEN interval '168 hours' ELSE interval '24 hours' END)
);
--> statement-breakpoint
ALTER TABLE "passes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_lot_id_hoa_id_fk" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "passes_hoa_id_lot_id_ends_at_index" ON "passes" USING btree ("hoa_id","lot_id","ends_at");--> statement-breakpoint
CREATE INDEX "passes_lot_id_index" ON "passes" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX "passes_created_by_account_id_index" ON "passes" USING btree ("created_by_account_id");--> statement-breakpoint
CREATE POLICY "passes_hoa_scope" ON "passes" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "passes"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "passes"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "passes" FORCE ROW LEVEL SECURITY;