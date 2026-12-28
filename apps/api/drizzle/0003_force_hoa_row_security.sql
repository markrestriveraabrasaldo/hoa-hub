-- Row security normally skips the role that owns a table, and the app connects
-- as that role. FORCE makes the policies from the previous migration apply to
-- it too. The table definitions cannot say this, so it is written by hand.
-- Every new table with an hoa_id column needs the same line in its own migration.
ALTER TABLE "hoas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lots" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_entries" FORCE ROW LEVEL SECURITY;
