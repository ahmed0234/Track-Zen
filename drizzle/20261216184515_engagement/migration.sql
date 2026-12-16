ALTER TYPE "event_type" ADD VALUE 'engagement';--> statement-breakpoint
DROP INDEX "events_site_conversion_time_idx";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "page_key" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "engaged_ms" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "scroll_depth" smallint;--> statement-breakpoint
CREATE INDEX "events_site_action_time_idx" ON "events" ("site_id","occurred_at") WHERE "type" in ('cta_click', 'form_submit');--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_scroll_depth_milestone" CHECK ("scroll_depth" is null or "scroll_depth" in (0, 25, 50, 75, 100));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_engaged_ms_range" CHECK ("engaged_ms" is null or "engaged_ms" between 0 and 3600000);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_page_key_length" CHECK ("page_key" is null or char_length("page_key") between 8 and 32);