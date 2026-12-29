CREATE TABLE "logbook_entries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "logbook_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"lot_id" bigint NOT NULL,
	"gate_id" bigint NOT NULL,
	"gate_name" text NOT NULL,
	"visitor_name" text NOT NULL,
	"came_in_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone,
	"entered_by_account_id" bigint NOT NULL,
	"request_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logbook_entries_request_key_unique" UNIQUE("entered_by_account_id","request_key"),
	CONSTRAINT "logbook_entries_visitor_name_length" CHECK (char_length("logbook_entries"."visitor_name") BETWEEN 1 AND 100),
	CONSTRAINT "logbook_entries_times_valid" CHECK ("logbook_entries"."left_at" > "logbook_entries"."came_in_at")
);
--> statement-breakpoint
ALTER TABLE "logbook_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_gate_id_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_entered_by_account_id_accounts_id_fk" FOREIGN KEY ("entered_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_lot_id_hoa_id_fk" FOREIGN KEY ("lot_id","hoa_id") REFERENCES "public"."lots"("id","hoa_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logbook_entries_hoa_id_came_in_at_index" ON "logbook_entries" USING btree ("hoa_id","came_in_at");--> statement-breakpoint
CREATE INDEX "logbook_entries_gate_id_came_in_at_index" ON "logbook_entries" USING btree ("gate_id","came_in_at");--> statement-breakpoint
CREATE INDEX "logbook_entries_lot_id_index" ON "logbook_entries" USING btree ("lot_id");--> statement-breakpoint
CREATE POLICY "logbook_entries_hoa_scope" ON "logbook_entries" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "logbook_entries"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "logbook_entries"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "logbook_entries" FORCE ROW LEVEL SECURITY;