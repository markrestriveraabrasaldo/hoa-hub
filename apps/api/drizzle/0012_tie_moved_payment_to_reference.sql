-- The unique key comes first: the reference to it needs it.
ALTER TABLE "payments" ADD CONSTRAINT "payments_id_reference_key_unique" UNIQUE("id","reference_key");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_replaces_payment_with_same_reference" FOREIGN KEY ("replaces_payment_id","reference_key") REFERENCES "public"."payments"("id","reference_key") ON DELETE no action ON UPDATE no action;
