// Cache tags, defined once so readers (`cacheTag`) and writers (`updateTag`,
// `revalidateTag`) can't drift apart. Tags hold IDs only, never personal data:
// Next.js stores them in plain text.
export const cacheTags = {
  // A workspace row, by its Clerk user or organization ID.
  workspace: (clerkId: string) => `workspace:${clerkId}`,
  // A workspace's list of sites, by workspace ID.
  workspaceSites: (workspaceId: string) => `workspace-sites:${workspaceId}`,
  // One site's settings, as the dashboard reads them.
  site: (siteId: string) => `site:${siteId}`,
  // A site as the collect endpoint reads it, by tracking ID.
  tracking: (trackingId: string) => `tracking:${trackingId}`,
  // A site's aggregated analytics.
  stats: (siteId: string) => `stats:${siteId}`,
};
