import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { runProcess } from "./process";
import {
  createBundle,
  createZip,
  inspectRepository,
  rewriteHistory,
  validateDateConfiguration,
  validateRepositoryUrl,
  validateReplacement,
  verifyRepository,
} from "./git";

async function git(cwd: string, args: string[]) {
  const result = await runProcess("git", ["-C", cwd, ...args]);
  if (result.exitCode !== 0) throw new Error(result.stderr || `git ${args.join(" ")}`);
  return result;
}

describe("input validation", () => {
  it("accepts GitHub HTTPS and SSH URLs", () => {
    expect(validateRepositoryUrl("https://github.com/example/project.git")).toBeUndefined();
    expect(validateRepositoryUrl("git@github.com:example/project.git")).toBeUndefined();
  });

  it("rejects unsafe protocols and non-GitHub hosts", () => {
    expect(validateRepositoryUrl("file:///tmp/repo")).toBeDefined();
    expect(validateRepositoryUrl("https://example.com/repo.git")).toBeDefined();
  });

  it("validates replacement identities and dates", () => {
    expect(validateReplacement({
      existingName: "Old", existingEmail: "old@example.com",
      replacementName: "New", replacementEmail: "new@example.com",
      applyToAuthor: true, applyToCommiter: true,
    })).toBeUndefined();
    expect(validateReplacement({
      existingName: "Old", existingEmail: "old@example.com",
      replacementName: "", replacementEmail: "invalid",
      applyToAuthor: false, applyToCommiter: false,
    })).toBeDefined();
    expect(validateDateConfiguration({ mode: "preserve", author: true, committer: true })).toBeUndefined();
    expect(validateDateConfiguration({
      mode: "older-than", cutoffDate: "2020-01-01T00:00:00Z",
      targetDate: "2025-01-01T00:00:00Z", author: true, committer: true,
    })).toBeUndefined();
  });
});

describe("real Git integration", () => {
  it("preserves unselected identities and rewrites selected author/committer metadata", async () => {
    const filterRepo = await runProcess("git", ["filter-repo", "-h"], { timeoutMs: 10_000 });
    if (filterRepo.exitCode !== 0) {
      console.warn("Skipping Git rewrite integration because git-filter-repo is not installed.");
      return;
    }
    const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "git-rewriter-test-"));
    await git(root, ["init", "-b", "main"]);
    await git(root, ["config", "user.name", "Fallback"]);
    await git(root, ["config", "user.email", "fallback@example.com"]);

    await fs.promises.writeFile(path.join(root, "README.md"), "one\n");
    await git(root, ["add", "README.md"]);
    await runProcess("git", [
      "-C", root, "-c", "user.name=Selected", "-c", "user.email=selected@example.com",
      "commit", "-m", "selected commit", "--author=Selected <selected@example.com>",
    ]);
    await fs.promises.writeFile(path.join(root, "README.md"), "two\n");
    await git(root, ["add", "README.md"]);
    await runProcess("git", [
      "-C", root, "-c", "user.name=Keep", "-c", "user.email=keep@example.com",
      "commit", "-m", "keep commit", "--author=Keep <keep@example.com>",
    ]);
    await git(root, ["tag", "-a", "v1", "-m", "release"]);

    const before = await inspectRepository(root);
    expect(before.totalCommits).toBe(2);
    expect(before.tags).toContain("v1");

    await rewriteHistory(root, [{
      existingName: "Selected",
      existingEmail: "selected@example.com",
      replacementName: "Replaced",
      replacementEmail: "replaced@example.com",
      applyToAuthor: true,
      applyToCommiter: true,
    }], { mode: "preserve", author: true, committer: true });

    const after = await inspectRepository(root);
    expect(after.authorIdentities.some((identity) => identity.name === "Replaced")).toBe(true);
    expect(after.authorIdentities.some((identity) => identity.name === "Keep")).toBe(true);
    expect(after.tags).toContain("v1");
    const verification = await verifyRepository(root);
    expect(verification.fsckPassed).toBe(true);

    const bundlePath = path.join(root, "test.bundle");
    await createBundle(root, bundlePath);
    expect(await fs.promises.stat(bundlePath)).toBeDefined();
    const zipPath = path.join(root, "test.zip");
    await createZip(root, zipPath);
    expect(await fs.promises.stat(zipPath)).toBeDefined();

    await fs.promises.rm(root, { recursive: true, force: true });
  });
});
