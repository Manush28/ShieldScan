import { expect, test } from "vitest";
import { analyzeDomainIdentity, matchesReferenceDomain } from "../../src/analyzers/domain-identity";
import { validateBrowserRequest } from "../../src/core/browser-request";

test("process a validated host without altering the observation", () => {
  const request = validateBrowserRequest({
    schema: "browser-v0", requestId: "test", host: "Login.Shop.Example.CO.UK.",
    scheme: "https", formVisible: true, passwordFieldPresent: true,
    actionRelation: "same-origin",
  });
  expect(analyzeDomainIdentity(request?.host)).toEqual({
    hostname: "login.shop.example.co.uk", registrableDomain: "example.co.uk",
    publicSuffix: "co.uk", subdomain: "login.shop",
  });
  expect(request?.host).toBe("Login.Shop.Example.CO.UK.");
});

test("a registrable root has no subdomain", () => {
  expect(analyzeDomainIdentity("example.org")).toEqual({
    hostname: "example.org", registrableDomain: "example.org",
    publicSuffix: "org", subdomain: null,
  });
});

test("keep tenants separate on listed shared hosting platforms", () => {
  expect(analyzeDomainIdentity("www.alpha.github.io")).toEqual({
    hostname: "www.alpha.github.io", registrableDomain: "alpha.github.io",
    publicSuffix: "github.io", subdomain: "www",
  });
  expect(matchesReferenceDomain("beta.github.io", "alpha.github.io")).toBe(false);
  expect(matchesReferenceDomain("alpha.github.io", "github.io")).toBeNull();
});

test.each(["co.uk", "github.io"])("suffix alone is not registrable: %s", host => {
  expect(analyzeDomainIdentity(host)).toEqual({
    hostname: host, registrableDomain: null, publicSuffix: host, subdomain: null,
  });
});

test.each(["192.0.2.1", "[2001:db8::1]", "localhost", "portal.example"])(
  "do not guess a domain for %s", host => {
    expect(analyzeDomainIdentity(host)).toEqual({
      hostname: host, registrableDomain: null, publicSuffix: null, subdomain: null,
    });
    expect(matchesReferenceDomain(host, "example.org")).toBeNull();
  },
);

test("reject invalid inputs before suffix analysis", () => {
  for (const input of [null, 7, {}, "", "a..org", "example.org/path", "user@example.org"])
    expect(analyzeDomainIdentity(input)).toBeNull();
});

test("match exact registrable domains only", () => {
  expect(matchesReferenceDomain("www.example.org", "example.org")).toBe(true);
  expect(matchesReferenceDomain("example.org.example.com", "example.org")).toBe(false);
  expect(matchesReferenceDomain("myexample.org", "example.org")).toBe(false);
  expect(matchesReferenceDomain("example.net", "example.org")).toBe(false);
});

test("normalize internationalized references", () => {
  expect(matchesReferenceDomain("shop.xn--bcher-kva.de", "BÜCHER.de")).toBe(true);
});

test("do not silently broaden a subdomain reference", () => {
  for (const reference of ["www.example.org", "org", "", "example.org/path"])
    expect(matchesReferenceDomain("example.org", reference)).toBeNull();
});
