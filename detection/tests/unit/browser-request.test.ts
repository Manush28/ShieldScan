import { expect, test } from "vitest";
import { validateBrowserRequest } from "../../src/core/browser-request";
const sample = {
  schema: "browser-v0",
  requestId: " demo ",
  host: "Example.COM.",
  scheme: "https",
  formVisible: false,
  passwordFieldPresent: false,
  actionRelation: "absent",
};
test("copy fields without changing host or opaque identifier", () => {
  const result = validateBrowserRequest(sample);
  expect(result).toEqual(sample);
  expect(result).not.toBe(sample);
  expect(sample.host).toBe("Example.COM.");
});
for (const key of Object.keys(sample))
  test("requires " + key, () => {
    expect(
      validateBrowserRequest(
        Object.fromEntries(Object.entries(sample).filter(([k]) => k !== key)),
      ),
    ).toBeNull();
  });
test("reject extra, inherited, accessor and malformed fields", () => {
  let read = false;
  const accessor = Object.defineProperty({ ...sample }, "host", {
    get() {
      read = true;
      return "a.example";
    },
  });
  for (const item of [
    accessor,
    null,
    [],
    false,
    Object.create(sample),
    { ...sample, url: "" },
    { ...sample, [Symbol()]: 0 },
    { ...sample, requestId: " " },
    { ...sample, schema: "v0" },
    { ...sample, actionRelation: "other" },
    { ...sample, scheme: "file" },
    { ...sample, formVisible: 1 },
    { ...sample, passwordFieldPresent: "false" },
    new Proxy(
      {},
      {
        ownKeys() {
          throw Error();
        },
      },
    ),
  ])
    expect(validateBrowserRequest(item)).toBeNull();
  expect(read).toBe(false);
});
test("host excludes components, ambiguous addresses and malformed names", () => {
  for (const host of [
    "",
    "a..b",
    "https://a",
    "a:80",
    "a#x",
    "a?x",
    "a/b",
    "a\\b",
    "a@b",
    "a%2eb",
    "a\nb",
    "a..",
    "a-",
    "-b",
    "[::1]:80",
    "127.1",
    "0x7f000001",
    "a".repeat(64) + ".com",
  ])
    expect(validateBrowserRequest({ ...sample, host }), host).toBeNull();
});
test("accept both schemes, all relations and independent boolean flags", () => {
  for (const scheme of ["http", "https"])
    for (const actionRelation of ["same-origin", "cross-origin", "unsupported", "absent"])
      for (const formVisible of [true, false])
        for (const passwordFieldPresent of [false, true]) {
          const request = { ...sample, scheme, actionRelation, formVisible, passwordFieldPresent };
          expect(validateBrowserRequest(request)).toEqual(request);
        }
});
test("accept browser hosts and leave normalization to the next stage", () => {
  for (const host of ["xn--bcher-kva.example", "[2001:db8::1]", "192.0.2.1", "localhost"]) {
    const request = { ...sample, host };
    expect(validateBrowserRequest(request)).toEqual(request);
  }
});
test("reject wrong types without coercion or hidden extra fields", () => {
  for (const input of [
    { ...sample, host: 7 },
    { ...sample, requestId: 12 },
    { ...sample, requestId: "" },
    { ...sample, scheme: "https:" },
    { ...sample, host: "portal.example:443" },
    Object.defineProperty({ ...sample }, "extra", { value: "private" }),
    Object.defineProperty({ ...sample }, "host", { enumerable: false }),
  ]) expect(validateBrowserRequest(input)).toBeNull();
});
