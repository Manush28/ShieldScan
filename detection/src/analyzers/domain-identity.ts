import { parse } from "tldts";
import { normalizeHost } from "../core/hostname";
import type { DomainIdentity } from "../types/detection.types";

// Use the bundled suffix list offline. Include private suffixes so different
// tenants of a listed hosting platform retain separate domain identities.
// This describes a naming boundary, not registration, ownership or safety.
export function analyzeDomainIdentity(input: unknown): DomainIdentity | null {
  const hostname = normalizeHost(input);
  if (hostname === null) return null;
  const info = parse(hostname, {
    allowPrivateDomains: true,
    extractHostname: false,
  });
  // Avoid guessing a suffix for local names, IPs and unlisted namespaces.
  const known = !info.isIp && (info.isIcann || info.isPrivate);
  const registrableDomain = known ? info.domain : null;
  return {
    hostname,
    registrableDomain,
    publicSuffix: known ? info.publicSuffix : null,
    subdomain: registrableDomain ? info.subdomain || null : null,
  };
}

// Compare against one reviewed local registrable domain. Never take a
// reference from a page. Null means the comparison could not be performed.
export function matchesReferenceDomain(
  input: unknown,
  reference: string,
): boolean | null {
  const actual = analyzeDomainIdentity(input)?.registrableDomain;
  if (!actual) return null;
  const expected = analyzeDomainIdentity(reference);
  if (!expected || expected.hostname !== expected.registrableDomain) return null;
  return actual === expected.registrableDomain;
}
