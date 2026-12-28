CREATE TABLE "sign_up_attempts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sign_up_attempts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"network_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "memberships_one_per_account";--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "reminded_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "sign_up_attempts_network_hash_index" ON "sign_up_attempts" USING btree ("network_hash");--> statement-breakpoint
CREATE INDEX "sign_up_attempts_created_at_index" ON "sign_up_attempts" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_one_per_account" ON "memberships" USING btree ("account_id") WHERE "memberships"."status" NOT IN ('removed', 'expired');