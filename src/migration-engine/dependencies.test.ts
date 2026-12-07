import { describe, expect, it } from "vitest";
import { detectDependencies } from "./dependencies";

describe("dependency detection", () => {
  it("returns a structured status", async () => {
    const status = await detectDependencies();
    expect(status.git).toHaveProperty("available");
    expect(status.python).toHaveProperty("available");
    expect(status.filterRepo).toHaveProperty("available");
    expect(typeof status.ready).toBe("boolean");
  });
});
