import { describe, expect, it } from "vitest";

describe("ShieldScan 2.0 - Development Environment", () => {
  it("should execute TypeScript successfully", () => {
    const version: string = "2.0";

    expect(version).toBe("2.0");
  });

  it("should support URL parsing", () => {
    const url = new URL("https://example.com/login");

    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("example.com");
  });

  it("should normalize hostname capitalization", () => {
    const url = new URL("https://EXAMPLE.COM/Login");

    expect(url.hostname).toBe("example.com");
    expect(url.pathname).toBe("/Login");
  });

  it("should exclude query parameters from hostname", () => {
    const url = new URL(
      "https://shop24.example/login?test=123"
    );

    expect(url.hostname).toBe("shop24.example");
    expect(url.hostname).not.toContain("test=123");
  });

  it("should reject an invalid URL", () => {
    expect(() => {
      new URL("invalid-url");
    }).toThrow();
  });
});