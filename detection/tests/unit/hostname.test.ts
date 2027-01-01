import { expect, test } from "vitest";
import { normalizeHost, normalizeObservation } from "../../src/core/hostname";
import { validateBrowserRequest } from "../../src/core/browser-request";

const longest = ["a".repeat(63), "b".repeat(63), "c".repeat(63), "d".repeat(61)].join(".");
test.each([
  ["Portal.Example.", "portal.example"],
  ["BÜCHER.example", "xn--bcher-kva.example"],
  ["portal。example", "portal.example"],
  ["LOCALHOST", "localhost"],
  ["192.0.2.1", "192.0.2.1"],
  ["[2001:0DB8:0:0:0:0:0:1]", "[2001:db8::1]"],
  [longest, longest],
])("canonical host for %s is stable", (input, expected) => {
  const host = normalizeHost(input);
  expect(host).toBe(expected);
  expect(normalizeHost(host)).toBe(host);
});

test("reject malformed, ambiguous and out-of-scope input", () => {
  for (const input of [
    null, 1, {}, "", ".", "a..b", "a..", "a b", "-a.example", "x-.example",
    "a".repeat(64) + ".example", longest + "x", "example.org:443",
    "https://example.org", "user@example.org", "example.org/path",
    "example.org?query", "example.org#fragment", "a%2eb", "a\nb",
    "127.1", "0177.0.0.1", "0x7f000001", "256.1.1.1", "[:::]", "[::1]:80",
  ]) expect(normalizeHost(input)).toBeNull();
});

test("normalize only the host after Step 7, preserving the input and opaque ID", () => {
  const raw = {
    schema: "browser-v0", host: "Portal.Example.", scheme: "https",
    requestId: " demo ", formVisible: true, passwordFieldPresent: false,
    actionRelation: "absent",
  };
  const request = validateBrowserRequest(raw);
  if (!request) throw new Error("Expected a valid observation");
  Object.freeze(request);
  expect(normalizeObservation(request)).toEqual({ ...raw, host: "portal.example" });
  expect(request).toEqual(raw);
  expect(normalizeObservation({ ...request, host: "invalid/path" })).toBeNull();
});
