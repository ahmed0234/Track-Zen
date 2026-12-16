CREATE TYPE "conversion_kind" AS ENUM('call', 'booking', 'consultation', 'quote', 'hire', 'contact', 'callback', 'other');--> statement-breakpoint
CREATE TYPE "element_placement" AS ENUM('header', 'navigation', 'main', 'sidebar', 'footer', 'popup', 'floating');--> statement-breakpoint
ALTER TYPE "event_type" ADD VALUE 'cta_click';--> statement-breakpoint
ALTER TYPE "event_type" ADD VALUE 'form_submit';--> statement-breakpoint
ALTER TABLE "sites" RENAME COLUMN "tracking_enabled" TO "track_pageviews";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "conversion_kind" "conversion_kind";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_label" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_placement" "element_placement";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_section" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_target" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_selector" text;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "track_conversions" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "events_site_conversion_time_idx" ON "events" ("site_id","occurred_at") WHERE "type" <> 'pageview';