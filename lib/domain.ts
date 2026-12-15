// Domain handling shared by the site forms (validation) and the collect
// endpoint (matching a page's hostname to its site).

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

// Turns user input such as "https://www.Example.com/path" into "example.com".
// Returns null when the input isn't a valid public hostname. "localhost" is
// accepted so a site can be tested on a development machine.
export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  let hostname: string;
  try {
    hostname = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`,
    ).hostname;
  } catch {
    return null;
  }

  hostname = stripWww(hostname.replace(/\.$/, ""));
  if (hostname === "localhost") return hostname;
  if (hostname.length > 253) return null;

  const labels = hostname.split(".");
  // Needs a dot and an alphabetic top-level domain (rules out bare IPs).
  if (labels.length < 2 || !/^[a-z]{2,63}$|^xn--[a-z0-9-]+$/.test(labels.at(-1)!)) {
    return null;
  }
  return labels.every((label) => LABEL.test(label)) ? hostname : null;
}

export function stripWww(hostname: string): string {
  return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
}

// True when a page's hostname belongs to a site's domain or a subdomain of it.
export function hostnameMatchesDomain(hostname: string, domain: string): boolean {
  const host = stripWww(hostname.toLowerCase());
  return host === domain || host.endsWith(`.${domain}`);
}
