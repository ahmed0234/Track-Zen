-- Every existing website moves into its owner's personal workspace (one per
-- Clerk user, the same ID as sites.owner_id). Idempotent.
INSERT INTO "workspaces" ("kind", "clerk_id", "owner_user_id")
SELECT DISTINCT 'personal'::"workspace_kind", "owner_id", "owner_id"
FROM "sites"
WHERE "workspace_id" IS NULL
ON CONFLICT ("clerk_id") DO NOTHING;--> statement-breakpoint
UPDATE "sites"
SET "workspace_id" = "workspaces"."id"
FROM "workspaces"
WHERE "sites"."workspace_id" IS NULL
  AND "workspaces"."clerk_id" = "sites"."owner_id";
