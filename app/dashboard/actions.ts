"use server";

import { and, count, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { sites, workspaceBilling, workspaces } from "@/db/schema";
import { workspaceTrackingTags } from "@/lib/billing/sync";
import { cacheTags } from "@/lib/cache-tags";
import { isUuid } from "@/lib/dal/sites";
import { can, getActiveWorkspace, type ActiveWorkspace } from "@/lib/dal/workspaces";
import { getDb } from "@/lib/db";
import { normalizeDomain } from "@/lib/domain";
import { effectivePlanId, PLANS, websiteLimit, type PlanId } from "@/lib/plans";
import { generateTrackingId } from "@/lib/tracking-id";

// Site mutations. Each action authenticates itself (Server Actions are public
// HTTP endpoints), resolves the active workspace from the session, checks the
// `sites:manage` permission (owners and admins), and scopes every write to
// the workspace's sites with `workspace_id = …` in the same statement.
// Adding a website also checks the workspace plan's limit (lib/plans.ts).

const NOT_ALLOWED = "Only the workspace's owner and admins can change websites.";

// The active workspace, if the signed-in user may manage its websites.
async function siteManager(): Promise<ActiveWorkspace | null> {
  const workspace = await getActiveWorkspace();
  return can(workspace, "sites:manage") ? workspace : null;
}

export type SiteFormValues = { name: string; domain: string };

export type SiteFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  errors?: Partial<Record<keyof SiteFormValues, string>>;
  values: SiteFormValues;
  // The plan's website limit was reached: the form links to the plans.
  upgrade?: boolean;
};

function readSiteForm(formData: FormData) {
  const values = {
    name: String(formData.get("name") ?? "").trim(),
    domain: String(formData.get("domain") ?? "").trim(),
  };
  const errors: SiteFormState["errors"] = {};
  if (!values.name) errors.name = "Enter a name for this website.";
  else if (values.name.length > 100) errors.name = "Use 100 characters or fewer.";

  const domain = normalizeDomain(values.domain);
  if (!values.domain) errors.domain = "Enter your website's domain.";
  else if (!domain) errors.domain = "Enter a valid domain, like example.com.";

  return { values, domain, errors };
}

const invalid = (
  values: SiteFormValues,
  errors: SiteFormState["errors"],
  message?: string,
): SiteFormState => ({ status: "error", values, errors, message });

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

// The constraint a unique violation hit, if the error is one. Drizzle wraps
// the driver's error in `cause`.
function violatedConstraint(error: unknown): string | undefined {
  const pgError = (error as { cause?: unknown }).cause ?? error;
  const { code, constraint } = pgError as { code?: string; constraint?: string };
  return code === "23505" ? constraint : undefined;
}

const DUPLICATE_DOMAIN = "This workspace already has this website.";

export async function createSite(
  _previous: SiteFormState,
  formData: FormData,
): Promise<SiteFormState> {
  const workspace = await siteManager();
  const { values, domain, errors } = readSiteForm(formData);
  if (!workspace) return invalid(values, {}, NOT_ALLOWED);
  if (!domain || Object.keys(errors).length > 0) return invalid(values, errors);

  const timezoneInput = String(formData.get("timezone") ?? "");
  const timezone = isValidTimezone(timezoneInput) ? timezoneInput : "UTC";

  let siteId: string | undefined;
  // A tracking ID collision is astronomically unlikely, but retry if it happens.
  for (let attempt = 0; attempt < 3 && !siteId; attempt++) {
    try {
      const result = await insertWithinPlan(workspace, {
        workspaceId: workspace.id,
        createdBy: workspace.userId,
        name: values.name,
        domain,
        timezone,
        trackingId: generateTrackingId(),
      });
      if ("limit" in result) {
        return { ...invalid(values, {}, planLimitMessage(workspace, result)), upgrade: true };
      }
      siteId = result.siteId;
    } catch (error) {
      const constraint = violatedConstraint(error);
      if (constraint === "sites_workspace_domain_key") {
        return invalid(values, { domain: DUPLICATE_DOMAIN });
      }
      if (constraint !== "sites_tracking_id_key") {
        console.error("createSite failed", error);
        return invalid(values, {}, "Couldn't add the website. Please try again.");
      }
    }
  }
  if (!siteId) {
    return invalid(values, {}, "Couldn't add the website. Please try again.");
  }

  updateTag(cacheTags.workspaceSites(workspace.id));
  redirect(`/dashboard/${siteId}`);
}

type PlanLimit = { limit: number; plan: PlanId };

// Inserts the site if the workspace's plan has room for it. The workspace row
// is locked for the transaction, so two concurrent requests can't both take
// the last free slot.
async function insertWithinPlan(
  workspace: ActiveWorkspace,
  values: typeof sites.$inferInsert,
): Promise<{ siteId: string } | PlanLimit> {
  return getDb().transaction(async (tx) => {
    await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, workspace.id))
      .for("update");
    const [billing] = await tx
      .select({ plan: workspaceBilling.plan, status: workspaceBilling.status })
      .from(workspaceBilling)
      .where(eq(workspaceBilling.workspaceId, workspace.id));
    const plan = effectivePlanId(billing);
    const limit = websiteLimit(plan, workspace.kind);
    const [{ total }] = await tx
      .select({ total: count() })
      .from(sites)
      .where(eq(sites.workspaceId, workspace.id));
    if (total >= limit) return { limit, plan };

    const [site] = await tx.insert(sites).values(values).returning({ id: sites.id });
    return { siteId: site.id };
  });
}

function planLimitMessage(workspace: ActiveWorkspace, { limit, plan }: PlanLimit): string {
  if (limit === 0) return "Team workspaces need a paid plan to add websites. Choose a plan to continue.";
  const websites = limit === 1 ? "1 website" : `${limit} websites`;
  return plan === "business"
    ? `This workspace has reached the Business plan's ${websites}. Delete a website to add another.`
    : `The ${PLANS[plan].name} plan includes ${websites}${workspace.kind === "personal" && plan === "free" ? " in your personal workspace" : ""}. Upgrade to add more.`;
}

export async function updateSite(
  siteId: string,
  _previous: SiteFormState,
  formData: FormData,
): Promise<SiteFormState> {
  const workspace = await siteManager();
  const { values, domain, errors } = readSiteForm(formData);
  if (!workspace) return invalid(values, {}, NOT_ALLOWED);
  if (!domain || Object.keys(errors).length > 0) return invalid(values, errors);
  if (!isUuid(siteId)) return invalid(values, {}, "Website not found.");

  let updated: { trackingId: string } | undefined;
  try {
    [updated] = await getDb()
      .update(sites)
      .set({ name: values.name, domain })
      .where(and(eq(sites.id, siteId), eq(sites.workspaceId, workspace.id)))
      .returning({ trackingId: sites.trackingId });
  } catch (error) {
    if (violatedConstraint(error) === "sites_workspace_domain_key") {
      return invalid(values, { domain: DUPLICATE_DOMAIN });
    }
    console.error("updateSite failed", error);
    return invalid(values, {}, "Couldn't save your changes. Please try again.");
  }
  if (!updated) return invalid(values, {}, "Website not found.");

  updateTag(cacheTags.workspaceSites(workspace.id));
  updateTag(cacheTags.site(siteId));
  // The collect endpoint checks the domain, so refresh its copy too.
  updateTag(cacheTags.tracking(updated.trackingId));
  return { status: "success", message: "Changes saved.", values: { ...values, domain } };
}

// The kinds of data a site collects, each with its own switch.
export type TrackingOption = "pageviews" | "conversions";

const trackingColumns = {
  pageviews: "trackPageviews",
  conversions: "trackConversions",
} as const satisfies Record<TrackingOption, keyof typeof sites.$inferInsert>;

// Turns one kind of collection on or off. Only that switch changes, so page
// views and conversions stay independent.
export async function setTrackingOption(
  siteId: string,
  option: TrackingOption,
  enabled: boolean,
): Promise<{ ok: boolean }> {
  const workspace = await siteManager();
  if (
    !workspace ||
    !isUuid(siteId) ||
    typeof enabled !== "boolean" ||
    !Object.hasOwn(trackingColumns, option)
  ) {
    return { ok: false };
  }

  let updated: { trackingId: string } | undefined;
  try {
    [updated] = await getDb()
      .update(sites)
      .set({ [trackingColumns[option]]: enabled })
      .where(and(eq(sites.id, siteId), eq(sites.workspaceId, workspace.id)))
      .returning({ trackingId: sites.trackingId });
  } catch (error) {
    console.error("setTrackingOption failed", error);
    return { ok: false };
  }
  if (!updated) return { ok: false };

  updateTag(cacheTags.workspaceSites(workspace.id));
  updateTag(cacheTags.site(siteId));
  // The collect endpoint enforces the switches, so refresh its copy too.
  updateTag(cacheTags.tracking(updated.trackingId));
  return { ok: true };
}

export async function deleteSite(siteId: string): Promise<{ ok: false }> {
  const workspace = await siteManager();
  if (!workspace || !isUuid(siteId)) return { ok: false };

  // Its events are deleted with it (ON DELETE CASCADE).
  const [deleted] = await getDb()
    .delete(sites)
    .where(and(eq(sites.id, siteId), eq(sites.workspaceId, workspace.id)))
    .returning({ trackingId: sites.trackingId });
  if (!deleted) return { ok: false };

  updateTag(cacheTags.workspaceSites(workspace.id));
  updateTag(cacheTags.site(siteId));
  updateTag(cacheTags.tracking(deleted.trackingId));
  updateTag(cacheTags.stats(siteId));
  // A website that was over the plan's limit may be within it now.
  for (const tag of await workspaceTrackingTags(workspace.id)) updateTag(tag);
  redirect("/dashboard");
}
