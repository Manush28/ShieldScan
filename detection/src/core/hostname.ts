import type { BrowserObservation } from "../types/browser.types";

// Parse a hostname only. The URL constructor performs no network requests.
export function normalizeHost(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (!raw || raw.length > 1024 || /[\s\x00-\x1f\x7f/@?#%\\]/u.test(raw))
    return null;
  if (raw.includes(":") && !/^\[[0-9a-f:.]+\]$/i.test(raw)) return null;
  try {
    const host = new URL("https://" + raw + "/").hostname.replace(/\.$/, "");
    if (host.startsWith("[")) return host; // URL verifies and canonicalizes IPv6.
    if (
      !host ||
      host.length > 253 ||
      host
        .split(".")
        .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return null;
    // Reject shortened, octal and hex IPv4 spellings at the browser boundary.
    if (/^[0-9.]+$/.test(host) && raw.replace(/\.$/, "") !== host) return null;
    return host;
  } catch {
    return null;
  }
}

// Keep the original observation intact for callers of the Step 7 validator.
export function normalizeObservation(
  request: BrowserObservation,
): BrowserObservation | null {
  const host = normalizeHost(request.host);
  return host === null ? null : { ...request, host };
}
