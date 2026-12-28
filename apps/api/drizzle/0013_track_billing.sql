ALTER TABLE "charges" ADD COLUMN "reminders_sent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "last_reminded_on" date;--> statement-breakpoint
ALTER TABLE "dues_settings" ADD COLUMN "billed_through" date;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_reminders_sent_valid" CHECK ("charges"."reminders_sent" BETWEEN 0 AND 3);--> statement-breakpoint
ALTER TABLE "dues_settings" ADD CONSTRAINT "dues_settings_billed_through_first_of_month" CHECK (EXTRACT(DAY FROM "dues_settings"."billed_through") = 1);