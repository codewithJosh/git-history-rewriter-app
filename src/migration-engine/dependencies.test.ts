import { describe, expect, it } from "vitest";
import { detectDependencies } from "./dependencies";

describe("dependency detection", () => {
  it("returns a structured status", async () => {
    const status = await detectDependencies();
    expect(status.git.available).toBe(true);
    expect(status.python.available).toBe(true);
    expect(status.filterRepo.available).toBe(true);
    expect(status.ready).toBe(true);
    expect(status.git.version).toMatch(/git version/u);
    expect(status.python.version).toMatch(/Python/u);
  });

  it("reports missing tools with actionable guidance rather than claiming readiness", async () => {
    const status = await detectDependencies({
      git: "ghr-missing-git-command",
      python: "ghr-missing-python-command",
      filterRepo: "ghr-missing-filter-repo-command",
    });
    expect(status.ready).toBe(false);
    expect(status.git.available).toBe(false);
    expect(status.python.available).toBe(false);
    expect(status.filterRepo.available).toBe(false);
    expect(status.git.guidance).toContain("Install");
    expect(status.filterRepo.guidance).toContain("git-filter-repo");
  });
});
