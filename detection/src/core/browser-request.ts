import {
  BROWSER_SCHEMA,
  type BrowserObservation,
} from "../types/browser.types";
// Extract only own, enumerable data properties. Never invoke input accessors.
function fields(
  value: unknown,
  names: readonly string[],
): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return null;
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) return null;
  if (Reflect.ownKeys(value).length !== names.length) return null;
  const copy: Record<string, unknown> = Object.create(null);
  for (const name of names) {
    const descriptor = Object.getOwnPropertyDescriptor(value, name);
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value"))
      return null;
    copy[name] = descriptor.value;
  }
  return copy;
}

// Validate host syntax without changing the browser observation.
function validHost(raw: string): boolean {
  if (!raw || raw.length > 1024 || /[\s\x00-\x1f\x7f/@?#%\\]/u.test(raw))
    return false;
  if (raw.includes(":") && !/^\[[0-9a-f:.]+\]$/i.test(raw)) return false;
  try {
    const host = new URL("https://" + raw + "/").hostname.replace(/\.$/, "");
    if (host.startsWith("[")) return true; // URL verifies and canonicalizes IPv6.
    if (
      !host ||
      host.length > 253 ||
      host
        .split(".")
        .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return false;
    // Reject shortened, octal and hex IPv4 spellings at the browser boundary.
    if (/^[0-9.]+$/.test(host) && raw.replace(/\.$/, "") !== host) return false;
    return true;
  } catch {
    return false;
  }
}

export function validateBrowserRequest(input: unknown): BrowserObservation | null {
  try {
    const record = fields(input, [
      "schema",
      "requestId",
      "host",
      "scheme",
      "formVisible",
      "passwordFieldPresent",
      "actionRelation",
    ]);
    if (!record) return null;
    const {
      schema,
      requestId,
      host,
      scheme,
      formVisible,
      passwordFieldPresent,
      actionRelation,
    } = record;
    if (
      schema !== BROWSER_SCHEMA ||
      typeof requestId !== "string" ||
      !requestId.trim() ||
      typeof host !== "string" ||
      (scheme !== "https" && scheme !== "http") ||
      typeof formVisible !== "boolean" ||
      typeof passwordFieldPresent !== "boolean" ||
      (actionRelation !== "absent" &&
        actionRelation !== "unsupported" &&
        actionRelation !== "same-origin" &&
        actionRelation !== "cross-origin")
    )
      return null;
    if (!validHost(host)) return null;
    return {
      schema,
      requestId,
      host,
      scheme,
      formVisible,
      passwordFieldPresent,
      actionRelation,
    };
  } catch {
    // Reflection may fail for a revoked proxy. Do not log the message.
    return null;
  }
}
