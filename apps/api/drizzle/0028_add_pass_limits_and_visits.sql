CREATE TABLE "lot_pass_limits" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "lot_pass_limits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"active_passes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lot_pass_limits_lot_id_unique" UNIQUE("lot_id"),
	CONSTRAINT "lot_pass_limits_active_passes_valid" CHECK ("lot_pass_limits"."active_passes" BETWEEN 20 AND 500)
);
--> statement-breakpoint
ALTER TABLE "lot_pass_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "visits" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "visits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"pass_id" bigint NOT NULL,
	"day" date NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visits_pass_id_day_unique" UNIQUE("pass_id","day"),
	CONSTRAINT "visits_status_valid" CHECK ("visits"."status" IN ('in', 'out', 'closed_no_checkout'))
);
--> statement-breakpoint
ALTER TABLE "visits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lot_pass_limits" ADD CONSTRAINT "lot_pass_limits_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lot_pass_limits" ADD CONSTRAINT "lot_pass_limits_lot_id_hoa_id_fk" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_pass_id_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."passes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lot_pass_limits_hoa_id_index" ON "lot_pass_limits" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "visits_hoa_id_index" ON "visits" USING btree ("hoa_id");--> statement-breakpoint
CREATE POLICY "lot_pass_limits_hoa_scope" ON "lot_pass_limits" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "lot_pass_limits"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "lot_pass_limits"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "visits_hoa_scope" ON "visits" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "visits"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "visits"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "lot_pass_limits" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "visits" FORCE ROW LEVEL SECURITY;