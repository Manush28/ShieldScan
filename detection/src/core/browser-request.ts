import { normalizeHost } from "./hostname";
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
    if (normalizeHost(host) === null) return null;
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
