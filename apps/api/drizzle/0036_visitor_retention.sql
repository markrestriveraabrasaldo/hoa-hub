ALTER TABLE "gate_events" DROP CONSTRAINT "gate_events_note_valid";--> statement-breakpoint
CREATE INDEX "logbook_entries_came_in_at_index" ON "logbook_entries" USING btree ("came_in_at");--> statement-breakpoint
CREATE INDEX "passes_ends_at_index" ON "passes" USING btree ("ends_at");--> statement-breakpoint
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_note_valid" CHECK (("gate_events"."reason" IS NOT DISTINCT FROM 'other' OR "gate_events"."note" IS NULL) AND char_length("gate_events"."note") BETWEEN 1 AND 200);