CREATE TYPE "device_type" AS ENUM('desktop', 'mobile', 'tablet');--> statement-breakpoint
CREATE TYPE "event_type" AS ENUM('pageview');--> statement-breakpoint
CREATE TABLE "events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"site_id" uuid NOT NULL,
	"type" "event_type" DEFAULT 'pageview'::"event_type" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"visitor_id" text NOT NULL,
	"hostname" text NOT NULL,
	"pathname" text NOT NULL,
	"referrer_host" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"country" text,
	"region" text,
	"city" text,
	"device" "device_type",
	"browser" text,
	"os" text
);
--> statement-breakpoint
CREATE TABLE "visitor_salts" (
	"day" date PRIMARY KEY,
	"salt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sites" DROP CONSTRAINT "sites_domain_key";--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "owner_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "tracking_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "timezone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "tracking_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_tracking_id_key" UNIQUE("tracking_id");--> statement-breakpoint
CREATE INDEX "events_site_time_idx" ON "events" ("site_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sites_owner_domain_key" ON "sites" ("owner_id","domain");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_site_id_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_name_length" CHECK (char_length("name") between 1 and 100);--> statement-breakpoint
ALTER TABLE "sites" ADD CONSTRAINT "sites_domain_length" CHECK (char_length("domain") between 1 and 253);