import { ClosingCta, LandingFooter } from "@/components/landing/closing";
import { ConversionsChapter } from "@/components/landing/conversions";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { MarketingChapter } from "@/components/landing/marketing";
import { PagesChapter } from "@/components/landing/pages";
import { SourcesChapter } from "@/components/landing/sources";
import { TeamsChapter } from "@/components/landing/teams";
import { TrafficChapter } from "@/components/landing/traffic";
import { VisitorsChapter } from "@/components/landing/visitors";
import { Why } from "@/components/landing/why";

// Prerendered at build time; only the signed-in state of the header and the
// main buttons streams in per request.
//
// The story: the hero shows the whole dashboard, then each chapter answers
// one question a website owner asks, ending with what to do about it.
export default function HomePage() {
  return (
    <>
      <Hero />
      <TrafficChapter />
      <SourcesChapter />
      <PagesChapter />
      <VisitorsChapter />
      <ConversionsChapter />
      <MarketingChapter />
      <HowItWorks />
      <Why />
      <TeamsChapter />
      <ClosingCta />
      <LandingFooter />
    </>
  );
}
