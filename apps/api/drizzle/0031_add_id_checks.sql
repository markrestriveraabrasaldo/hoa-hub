CREATE TABLE "id_checks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "id_checks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"gate_event_id" bigint NOT NULL,
	"id_type" text NOT NULL,
	CONSTRAINT "id_checks_id_type_valid" CHECK ("id_checks"."id_type" IN ('drivers_license', 'national_id', 'passport', 'company_id', 'other'))
);
--> statement-breakpoint
ALTER TABLE "id_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP INDEX "gate_events_guard_account_id_index";--> statement-breakpoint
ALTER TABLE "gate_events" ADD COLUMN "request_key" uuid;--> statement-breakpoint
ALTER TABLE "id_checks" ADD CONSTRAINT "id_checks_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "id_checks" ADD CONSTRAINT "id_checks_gate_event_id_gate_events_id_fk" FOREIGN KEY ("gate_event_id") REFERENCES "public"."gate_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "id_checks_hoa_id_index" ON "id_checks" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "id_checks_gate_event_id_index" ON "id_checks" USING btree ("gate_event_id");--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_request_key_unique" UNIQUE("guard_account_id","request_key");--> statement-breakpoint
CREATE POLICY "id_checks_hoa_scope" ON "id_checks" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "id_checks"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "id_checks"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "id_checks" FORCE ROW LEVEL SECURITY;
