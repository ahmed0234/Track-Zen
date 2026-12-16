"use client";

import { useId, useMemo, useState } from "react";

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { hostnameMatchesDomain } from "@/lib/domain";

// Where a link will be placed, and the UTM tags that make its visits
// recognizable. The values match what lib/analytics/attribution.ts reads:
// utm_source names the platform, utm_medium the channel.
type Preset = {
  label: string;
  group: string;
  source: string;
  medium: string;
  campaign: string;
  // Why tagging matters on this platform.
  note: string;
};

const NO_REFERRER =
  "Its app opens links without saying where visitors came from, so untagged visits look like direct traffic.";

const PRESETS = {
  instagram_bio: {
    label: "Instagram bio",
    group: "Social media",
    source: "instagram",
    medium: "social",
    campaign: "bio",
    note: `Put this link in your Instagram bio. ${NO_REFERRER}`,
  },
  instagram_post: {
    label: "Instagram story or post",
    group: "Social media",
    source: "instagram",
    medium: "social",
    campaign: "story",
    note: `For link stickers in stories and links in posts. ${NO_REFERRER}`,
  },
  facebook: {
    label: "Facebook page or post",
    group: "Social media",
    source: "facebook",
    medium: "social",
    campaign: "page",
    note: "Facebook often hides the referrer in its app. A tagged link is always counted as Facebook.",
  },
  x: {
    label: "X (Twitter) profile or post",
    group: "Social media",
    source: "x",
    medium: "social",
    campaign: "profile",
    note: "Visits from X usually arrive through t.co and are detected; tagging also names the campaign.",
  },
  linkedin: {
    label: "LinkedIn profile or post",
    group: "Social media",
    source: "linkedin",
    medium: "social",
    campaign: "profile",
    note: `LinkedIn's mobile app often hides the referrer. ${NO_REFERRER}`,
  },
  tiktok: {
    label: "TikTok bio",
    group: "Social media",
    source: "tiktok",
    medium: "social",
    campaign: "bio",
    note: `Put this link in your TikTok bio. ${NO_REFERRER}`,
  },
  youtube: {
    label: "YouTube description",
    group: "Social media",
    source: "youtube",
    medium: "social",
    campaign: "video",
    note: "For video descriptions, channel links and pinned comments.",
  },
  google_business: {
    label: "Google Business Profile",
    group: "Business listings",
    source: "google_business_profile",
    medium: "local",
    campaign: "listing",
    note: "Use this as the website link on your Business Profile. Without it, Google reports those visits as ordinary Google searches.",
  },
  yelp: {
    label: "Yelp",
    group: "Business listings",
    source: "yelp",
    medium: "local",
    campaign: "listing",
    note: "Use this as the website link on your Yelp page. Yelp's app often hides the referrer.",
  },
  email: {
    label: "Email newsletter",
    group: "Other",
    source: "newsletter",
    medium: "email",
    campaign: "newsletter",
    note: "Email apps never say a visit came from an email: tag every link you send.",
  },
  custom: {
    label: "Other (custom)",
    group: "Other",
    source: "",
    medium: "",
    campaign: "",
    note: "Name the source (the platform or site) and medium (social, email, local, cpc…).",
  },
} satisfies Record<string, Preset>;

type PresetKey = keyof typeof PRESETS;

const groups = [...new Set(Object.values(PRESETS).map((preset) => preset.group))];

// Ad platforms add their own click IDs or take URL parameter templates.
const AD_TEMPLATES = [
  {
    title: "Google Ads",
    text: "Keep auto-tagging on (the default). The gclid it adds is detected as Google Ads, so no tags are needed.",
  },
  {
    title: "Microsoft Ads",
    text: "Keep auto-tagging on. The msclkid it adds is detected as Microsoft Ads.",
  },
  {
    title: "Meta Ads (Facebook and Instagram)",
    text: "In Ads Manager, add these URL parameters to each ad. {{site_source_name}} tells Facebook and Instagram apart.",
    template:
      "utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}",
  },
  {
    title: "TikTok Ads",
    text: "Add these URL parameters to your ads. The ttclid TikTok adds is detected too.",
    template: "utm_source=tiktok&utm_medium=paid_social&utm_campaign=__CAMPAIGN_NAME__",
  },
  {
    title: "LinkedIn Ads",
    text: "Add these URL parameters to your ads, with your campaign's name.",
    template: "utm_source=linkedin&utm_medium=paid_social&utm_campaign=your-campaign",
  },
];

// Lowercase, hyphens for spaces: tags stay consistent in reports.
const tag = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 100);

function buildLink(
  page: string,
  domain: string,
  tags: Record<string, string>,
): { url: string | null; error: string | null } {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(page.trim()) ? page.trim() : `https://${page.trim()}`);
  } catch {
    return { url: null, error: "Enter a page address, such as https://" + domain + "/." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { url: null, error: "The address must start with https://." };
  }
  if (!hostnameMatchesDomain(url.hostname, domain)) {
    return { url: null, error: `Use a page on ${domain}: visits to other sites aren't tracked here.` };
  }
  for (const [name, value] of Object.entries(tags)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  return { url: url.toString(), error: null };
}

export function TrackingLinks({ domain }: { domain: string }) {
  const id = useId();
  const [preset, setPreset] = useState<PresetKey>("instagram_bio");
  const [page, setPage] = useState(`https://${domain}/`);
  const [source, setSource] = useState<string>(PRESETS.instagram_bio.source);
  const [medium, setMedium] = useState<string>(PRESETS.instagram_bio.medium);
  const [campaign, setCampaign] = useState<string>(PRESETS.instagram_bio.campaign);
  const [content, setContent] = useState("");

  const choose = (key: PresetKey) => {
    setPreset(key);
    setSource(PRESETS[key].source);
    setMedium(PRESETS[key].medium);
    setCampaign(PRESETS[key].campaign);
  };

  const { url, error } = useMemo(
    () =>
      buildLink(page, domain, {
        utm_source: tag(source),
        utm_medium: tag(medium),
        utm_campaign: tag(campaign),
        utm_content: tag(content),
      }),
    [page, domain, source, medium, campaign, content],
  );
  const missingSource = !tag(source);
  const custom = preset === "custom";

  return (
    <div className="flex flex-col gap-6">
      <FieldGroup className="grid gap-4 md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${id}-where`}>Where the link goes</FieldLabel>
          <NativeSelect
            id={`${id}-where`}
            className="w-full"
            value={preset}
            onChange={(event) => choose(event.target.value as PresetKey)}
          >
            {groups.map((group) => (
              <NativeSelectOptGroup key={group} label={group}>
                {(Object.keys(PRESETS) as PresetKey[])
                  .filter((key) => PRESETS[key].group === group)
                  .map((key) => (
                    <NativeSelectOption key={key} value={key}>
                      {PRESETS[key].label}
                    </NativeSelectOption>
                  ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
          <FieldDescription>{PRESETS[preset].note}</FieldDescription>
        </Field>
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor={`${id}-page`}>Page on your website</FieldLabel>
          <Input
            id={`${id}-page`}
            value={page}
            onChange={(event) => setPage(event.target.value)}
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!error || undefined}
          />
          {error ? (
            <FieldError>{error}</FieldError>
          ) : (
            <FieldDescription>Where visitors land. Any page on {domain}.</FieldDescription>
          )}
        </Field>
        {custom && (
          <>
            <Field data-invalid={missingSource || undefined}>
              <FieldLabel htmlFor={`${id}-source`}>Source (utm_source)</FieldLabel>
              <Input
                id={`${id}-source`}
                value={source}
                onChange={(event) => setSource(event.target.value)}
                placeholder="partner-blog"
                autoComplete="off"
                aria-invalid={missingSource || undefined}
              />
              <FieldDescription>The platform or site, e.g. pinterest, nextdoor, partner-blog.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-medium`}>Medium (utm_medium)</FieldLabel>
              <Input
                id={`${id}-medium`}
                value={medium}
                onChange={(event) => setMedium(event.target.value)}
                placeholder="social"
                autoComplete="off"
              />
              <FieldDescription>social, email, local, referral, or cpc for paid ads.</FieldDescription>
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor={`${id}-campaign`}>Campaign (utm_campaign)</FieldLabel>
          <Input
            id={`${id}-campaign`}
            value={campaign}
            onChange={(event) => setCampaign(event.target.value)}
            placeholder="spring-sale"
            autoComplete="off"
          />
          <FieldDescription>Optional. Groups visits and conversions in the Campaigns reports.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-content`}>Content (utm_content)</FieldLabel>
          <Input
            id={`${id}-content`}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="optional, e.g. reel-roof-repair"
            autoComplete="off"
          />
          <FieldDescription>Optional. Tells apart several links in one campaign.</FieldDescription>
        </Field>
      </FieldGroup>

      <CodeBlock className="bg-muted/40" aria-live="polite">
        <CodeBlockHeader>
          <CodeBlockTitle>Your tracking link</CodeBlockTitle>
          {url && !missingSource && (
            <CodeBlockActions>
              <CodeBlockCopyButton value={url} aria-label="Copy tracking link" />
            </CodeBlockActions>
          )}
        </CodeBlockHeader>
        <CodeBlockContent wrap>
          <CodeBlockLine>
            {url && !missingSource ? url : error ?? "Enter a source to build the link."}
          </CodeBlockLine>
        </CodeBlockContent>
      </CodeBlock>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">Paid ads</h3>
        <ul className="grid gap-3 lg:grid-cols-2">
          {AD_TEMPLATES.map((ad) => (
            <li key={ad.title} className="flex flex-col gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
              <span className="font-medium">{ad.title}</span>
              <span className="text-muted-foreground">{ad.text}</span>
              {ad.template && (
                <span className="flex items-start gap-2">
                  <code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1 font-mono text-xs">
                    {ad.template}
                  </code>
                  <CodeBlockCopyButton value={ad.template} aria-label={`Copy ${ad.title} URL parameters`} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
