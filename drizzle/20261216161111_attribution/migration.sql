CREATE TYPE "traffic_channel" AS ENUM('direct', 'organic_search', 'paid_search', 'organic_social', 'paid_social', 'email', 'local', 'ai', 'referral', 'campaign');--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "channel" "traffic_channel";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "click_id" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "utm_content" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "utm_term" text;--> statement-breakpoint
CREATE INDEX "events_site_visitor_entry_idx" ON "events" ("site_id","visitor_id","occurred_at") WHERE "type" = 'pageview' and "channel" is not null;