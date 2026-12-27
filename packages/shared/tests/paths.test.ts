import { afterEach, describe, expect, test, vi } from "vitest";

async function load(base: string) {
  vi.resetModules();
  vi.stubEnv("BASE_URL", base);
  return import("../src/paths");
}

afterEach(() => vi.unstubAllEnvs());

describe("paths", () => {
  test("adds and removes the folder of a site", async () => {
    const { withBase, withoutBase } = await load("/_pips");

    expect(withBase("/api/world")).toBe("/_pips/api/world");
    expect(withoutBase("/_pips/blog")).toBe("/blog");
    expect(withoutBase("/_pips/")).toBe("/");
    expect(withoutBase("/_pips")).toBe("/");
    expect(withoutBase("/blog")).toBe("/blog");
  });

  test("changes nothing at the root", async () => {
    const { withBase, withoutBase } = await load("/");

    expect(withBase("/api/world")).toBe("/api/world");
    expect(withoutBase("/blog")).toBe("/blog");
    expect(withoutBase("/")).toBe("/");
  });
});
