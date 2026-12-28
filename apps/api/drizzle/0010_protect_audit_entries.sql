-- The audit trail is append-only (add-auth, design Decision 10). The app has
-- no code that changes an entry. This makes the database refuse one as well.
CREATE FUNCTION "refuse_audit_entry_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit entries cannot be changed or deleted.';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "audit_entries_append_only"
BEFORE UPDATE OR DELETE ON "audit_entries"
FOR EACH ROW EXECUTE FUNCTION "refuse_audit_entry_change"();
