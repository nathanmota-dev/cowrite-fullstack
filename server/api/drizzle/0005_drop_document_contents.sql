LOCK TABLE "document_contents" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "document_contents" AS legacy
		WHERE NOT EXISTS (
			SELECT 1 FROM "doc_updates" AS updates
			WHERE updates."document_id" = legacy."document_id"
		)
	) THEN
		RAISE EXCEPTION 'Cannot drop document_contents while legacy documents are missing doc_updates'
			USING HINT = 'Convert and verify the legacy content before retrying this migration.';
	END IF;
END;
$$;
--> statement-breakpoint
DROP TABLE "document_contents";
