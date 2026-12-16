CREATE TYPE "workspace_kind" AS ENUM('personal', 'organization');--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"kind" "workspace_kind" NOT NULL,
	"clerk_id" text NOT NULL UNIQUE,
	"owner_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_clerk_id_kind" CHECK (("kind" = 'personal' and starts_with("clerk_id", 'user_') and "owner_user_id" = "clerk_id")
        or ("kind" = 'organization' and starts_with("clerk_id", 'org_')))
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
CREATE INDEX "workspaces_owner_idx" ON "workspaces" ("owner_user_id");--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_workspace_id_workspaces_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;