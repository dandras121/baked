-- The card video left the system (Bohoka 2026-12-10, "képek lesznek"). Its files kept in the database store go
-- with it; files in a Blob store are not reachable from SQL (previews only, nothing live yet).
DELETE FROM "stored_files" WHERE "key" IN (
	SELECT substr(p, 8) FROM "cake_card_videos",
		unnest(array["path_1080", "path_1440", "still_path"]) AS p
	WHERE p LIKE '/media/%'
);--> statement-breakpoint
DROP TABLE "cake_card_videos" CASCADE;
