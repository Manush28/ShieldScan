import { expect, test } from "vitest";
import { extractWebsiteFeatures, toMLRequest } from "../../src/analyzers/feature-extraction";
import { validateBrowserRequest } from "../../src/core/browser-request";
import { ML_FEATURE_NAMES, type MLFeatureVector } from "../../src/types/ml.types";

const examples: Array<[string, MLFeatureVector]> = [
  ["example.com", [11, 0, 0, 0]],
  ["shop24.example", [14, 2, 0, 0]],
  ["shop7.example", [13, 1, 0, 0]],
  ["my-shop.example", [15, 0, 1, 0]],
  ["example123.com", [14, 3, 0, 0]],
  ["login.example.com", [17, 0, 0, 0]],
  ["192.0.2.1", [9, 6, 0, 1]],
  ["SHOP24.Example.", [14, 2, 0, 0]],
  ["BÜCHER.example", [21, 0, 3, 0]],
  ["[2001:0db8::1]", [13, 6, 0, 1]],
  ["192.0.2.1.example", [17, 6, 0, 0]],
];
test.each(examples)("v0 features for %s", (host, features) => {
  const site = extractWebsiteFeatures(host, "https");
  if (!site) throw new Error("Expected valid input");
  expect(toMLRequest(site)).toStrictEqual({ schema: "v0", features });
});

test("lock the four feature names in training order", () => {
  expect(ML_FEATURE_NAMES).toEqual(["host_length", "digit_count", "hyphen_count", "is_ip"]);
});

test("retain subdomains internally and exclude observation data from ML", () => {
  const input = validateBrowserRequest({
    schema: "browser-v0", requestId: "sample-1", host: "A-12.Example.com.",
    scheme: "http", formVisible: true, passwordFieldPresent: true, actionRelation: "absent",
  });
  if (!input) throw new Error("Expected valid observation");
  const site = extractWebsiteFeatures(input.host, input.scheme);
  if (!site) throw new Error("Expected website features");
  expect(site).toStrictEqual({
    hostname: "a-12.example.com", scheme: "http", isIpAddress: false,
    hostLength: 16, digitCount: 2, hyphenCount: 1,
  });
  expect(toMLRequest(site)).toStrictEqual({ schema: "v0", features: [16, 2, 1, 0] });
});

test("invalid hosts cannot become zero-filled vectors", () => {
  for (const host of [null, false, 0, {}, [], "", " ", "a..b", "a:80", "a/b", "a?x",
    "a#x", "a@b", "127.1", "256.1.1.1", "[:::]", "https://example.org"])
    expect(extractWebsiteFeatures(host, "http")).toBeNull();
});

test("reject unsupported schemes", () => {
  for (const scheme of ["file", "https:", null, 1])
    expect(extractWebsiteFeatures("example.org", scheme)).toBeNull();
});
