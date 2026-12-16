DROP INDEX "sites_owner_domain_key";--> statement-breakpoint
ALTER TABLE "sites" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sites_workspace_domain_key" ON "sites" ("workspace_id","domain");