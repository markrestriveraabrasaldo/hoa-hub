ALTER TABLE "gate_events" DROP CONSTRAINT "gate_events_kind_valid";--> statement-breakpoint
ALTER TABLE "gate_events" ALTER COLUMN "visit_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_events" ADD COLUMN "pass_id" bigint;--> statement-breakpoint
SELECT set_config('app.all_hoas', 'on', true);--> statement-breakpoint
UPDATE "gate_events" SET "pass_id" = "visits"."pass_id" FROM "visits" WHERE "visits"."id" = "gate_events"."visit_id";--> statement-breakpoint
SELECT set_config('app.all_hoas', '', true);--> statement-breakpoint
ALTER TABLE "gate_events" ALTER COLUMN "pass_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_events" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "gate_events" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_pass_id_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."passes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_events_pass_id_index" ON "gate_events" USING btree ("pass_id");--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_visit_valid" CHECK (("gate_events"."kind" = 'refused') = ("gate_events"."visit_id" IS NULL));--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_reason_valid" CHECK (("gate_events"."kind" = 'refused') = ("gate_events"."reason" IS NOT NULL) AND "gate_events"."reason" IN ('name_mismatch', 'no_id', 'too_many_people', 'refused_id_check', 'other'));--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_note_valid" CHECK (("gate_events"."reason" IS NOT DISTINCT FROM 'other') = ("gate_events"."note" IS NOT NULL) AND char_length("gate_events"."note") BETWEEN 1 AND 200);--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_kind_valid" CHECK ("gate_events"."kind" IN ('check_in', 'check_out', 'refused'));