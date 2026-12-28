CREATE TABLE "gate_coverages" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "gate_coverages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"gate_id" bigint NOT NULL,
	"area_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_coverages_gate_id_area_id_unique" UNIQUE("gate_id","area_id")
);
--> statement-breakpoint
ALTER TABLE "gate_coverages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gate_duties" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "gate_duties_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"session_id" bigint NOT NULL,
	"assignment_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_duties_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
ALTER TABLE "gate_duties" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gates" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "gates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gates_hoa_id_name_unique" UNIQUE("hoa_id","name"),
	CONSTRAINT "gates_name_length" CHECK (char_length("gates"."name") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "gates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "guard_assignments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "guard_assignments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"gate_id" bigint NOT NULL,
	"membership_id" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guard_assignments_gate_id_membership_id_unique" UNIQUE("gate_id","membership_id")
);
--> statement-breakpoint
ALTER TABLE "guard_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD CONSTRAINT "gate_coverages_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD CONSTRAINT "gate_coverages_gate_id_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_coverages" ADD CONSTRAINT "gate_coverages_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_duties" ADD CONSTRAINT "gate_duties_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_duties" ADD CONSTRAINT "gate_duties_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_duties" ADD CONSTRAINT "gate_duties_assignment_id_guard_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."guard_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gates" ADD CONSTRAINT "gates_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD CONSTRAINT "guard_assignments_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD CONSTRAINT "guard_assignments_gate_id_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guard_assignments" ADD CONSTRAINT "guard_assignments_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_coverages_hoa_id_index" ON "gate_coverages" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "gate_coverages_area_id_index" ON "gate_coverages" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "gate_duties_hoa_id_index" ON "gate_duties" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "gate_duties_assignment_id_index" ON "gate_duties" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "guard_assignments_hoa_id_index" ON "guard_assignments" USING btree ("hoa_id");--> statement-breakpoint
CREATE INDEX "guard_assignments_membership_id_index" ON "guard_assignments" USING btree ("membership_id");--> statement-breakpoint
CREATE POLICY "gate_coverages_hoa_scope" ON "gate_coverages" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gate_coverages"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gate_coverages"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "gate_duties_hoa_scope" ON "gate_duties" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gate_duties"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gate_duties"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "gates_hoa_scope" ON "gates" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "gates"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "gates"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
CREATE POLICY "guard_assignments_hoa_scope" ON "guard_assignments" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "guard_assignments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "guard_assignments"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "gates" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_coverages" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "guard_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_duties" FORCE ROW LEVEL SECURITY;