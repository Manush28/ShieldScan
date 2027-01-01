import { normalizeHost } from "../core/hostname";
import type { NormalizedWebsite } from "../types/detection.types";
import { ML_SCHEMA, type MLRequest } from "../types/ml.types";

// Use the complete browser hostname, including subdomains. Step 8 checks
// address syntax with the URL parser before we inspect the canonical form.
export function extractWebsiteFeatures(
  host: unknown,
  scheme: unknown,
): NormalizedWebsite | null {
  if (scheme !== "http" && scheme !== "https") return null;
  const hostname = normalizeHost(host);
  if (hostname === null) return null;
  return {
    hostname,
    scheme,
    isIpAddress: hostname.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(hostname),
    hostLength: hostname.length,
    digitCount: hostname.match(/[0-9]/g)?.length ?? 0,
    hyphenCount: hostname.match(/-/g)?.length ?? 0,
  };
}

// Only this projection crosses the local ML boundary. Keep v0 order fixed.
export function toMLRequest(site: NormalizedWebsite): MLRequest {
  return {
    schema: ML_SCHEMA,
    features: [
      site.hostLength,
      site.digitCount,
      site.hyphenCount,
      site.isIpAddress ? 1 : 0,
    ],
  };
}
