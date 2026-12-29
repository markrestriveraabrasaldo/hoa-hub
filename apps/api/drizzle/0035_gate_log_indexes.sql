DROP INDEX "gate_events_hoa_id_index";--> statement-breakpoint
DROP INDEX "gate_events_gate_id_index";--> statement-breakpoint
CREATE INDEX "gate_events_hoa_id_created_at_index" ON "gate_events" USING btree ("hoa_id","created_at");--> statement-breakpoint
CREATE INDEX "gate_events_gate_id_created_at_index" ON "gate_events" USING btree ("gate_id","created_at");