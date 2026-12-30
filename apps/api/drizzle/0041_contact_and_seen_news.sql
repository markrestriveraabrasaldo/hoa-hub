CREATE TABLE "hoa_contacts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hoa_contacts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hoa_id" bigint NOT NULL,
	"phone" text,
	"email" text,
	"place" text,
	"weekdays_open" text,
	"weekdays_close" text,
	"saturday_open" text,
	"saturday_close" text,
	"sunday_open" text,
	"sunday_close" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hoa_contacts_hoa_id_unique" UNIQUE("hoa_id"),
	CONSTRAINT "hoa_contacts_phone_length" CHECK (char_length("hoa_contacts"."phone") BETWEEN 1 AND 20),
	CONSTRAINT "hoa_contacts_email_length" CHECK (char_length("hoa_contacts"."email") BETWEEN 1 AND 254),
	CONSTRAINT "hoa_contacts_place_length" CHECK (char_length("hoa_contacts"."place") BETWEEN 1 AND 200),
	CONSTRAINT "hoa_contacts_weekdays_hours_valid" CHECK (num_nulls("hoa_contacts"."weekdays_open", "hoa_contacts"."weekdays_close") = 2 OR (num_nulls("hoa_contacts"."weekdays_open", "hoa_contacts"."weekdays_close") = 0 AND "hoa_contacts"."weekdays_open" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."weekdays_close" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."weekdays_open" < "hoa_contacts"."weekdays_close")),
	CONSTRAINT "hoa_contacts_saturday_hours_valid" CHECK (num_nulls("hoa_contacts"."saturday_open", "hoa_contacts"."saturday_close") = 2 OR (num_nulls("hoa_contacts"."saturday_open", "hoa_contacts"."saturday_close") = 0 AND "hoa_contacts"."saturday_open" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."saturday_close" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."saturday_open" < "hoa_contacts"."saturday_close")),
	CONSTRAINT "hoa_contacts_sunday_hours_valid" CHECK (num_nulls("hoa_contacts"."sunday_open", "hoa_contacts"."sunday_close") = 2 OR (num_nulls("hoa_contacts"."sunday_open", "hoa_contacts"."sunday_close") = 0 AND "hoa_contacts"."sunday_open" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."sunday_close" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "hoa_contacts"."sunday_open" < "hoa_contacts"."sunday_close"))
);
--> statement-breakpoint
ALTER TABLE "hoa_contacts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- What people were told before there was a number on the bell is not new. A default fills it in, because row security hides the rows from an UPDATE here.
ALTER TABLE "notifications" ADD COLUMN "seen_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "seen_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "hoa_contacts" ADD CONSTRAINT "hoa_contacts_hoa_id_hoas_id_fk" FOREIGN KEY ("hoa_id") REFERENCES "public"."hoas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_new_index" ON "notifications" USING btree ("account_id") WHERE "notifications"."seen_at" IS NULL;--> statement-breakpoint
CREATE POLICY "hoa_contacts_hoa_scope" ON "hoa_contacts" AS PERMISSIVE FOR ALL TO public USING (current_setting('app.all_hoas', true) = 'on' OR "hoa_contacts"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint) WITH CHECK (current_setting('app.all_hoas', true) = 'on' OR "hoa_contacts"."hoa_id" = NULLIF(current_setting('app.hoa_id', true), '')::bigint);--> statement-breakpoint
ALTER TABLE "hoa_contacts" FORCE ROW LEVEL SECURITY;
