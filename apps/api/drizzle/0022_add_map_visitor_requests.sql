CREATE TABLE "map_visitor_requests" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "map_visitor_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"token_hash" text NOT NULL,
	"network_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "map_visitor_requests_token_hash_index" ON "map_visitor_requests" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "map_visitor_requests_network_hash_index" ON "map_visitor_requests" USING btree ("network_hash");--> statement-breakpoint
CREATE INDEX "map_visitor_requests_created_at_index" ON "map_visitor_requests" USING btree ("created_at");