-- The app owns its tables, and an owner skips row security unless it is forced.
ALTER TABLE "invites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Sorts names the way a person lists them: Lot 2 before Lot 14.
CREATE COLLATION "natural_order" (provider = icu, locale = 'und-u-kn-true');
