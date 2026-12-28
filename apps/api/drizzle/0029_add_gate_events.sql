CREATE TABLE "gate_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "gate_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"visit_id" bigint NOT NULL,
	"gate_id" bigint NOT NULL,
	"gate_name" text NOT NULL,
	"guard_account_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_events_kind_valid" CHECK ("gate_events"."kind" IN ('check_in', 'check_out')),
	CONSTRAINT "gate_events_gate_name_length" CHECK (char_length("gate_events"."gate_name") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "gate_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_gate_id_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_guard_account_id_accounts_id_fk" FOREIGN KEY ("guard_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gate_events_one_check_in" ON "gate_events" USING btree ("visit_id","gate_id") WHERE "gate_events"."kind" = 'check_in';--> statement-breakpoint
CREATE INDEX "gate_events_visit_id_index" ON "gate_events" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "gate_events_hoa_id_index" ON "gate_events" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "gate_events_gate_id_index" ON "gate_events" USING btree ("gate_id");--> statement-breakpoint
CREATE INDEX "gate_events_guard_account_id_index" ON "gate_events" USING btree ("guard_account_id");--> statement-breakpoint
CREATE POLICY "gate_events_hoa_scope" ON "gate_events" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gate_events"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gate_events"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "gate_events" FORCE ROW LEVEL SECURITY;
