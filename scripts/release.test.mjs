import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options });
}

test("checksum script hashes exactly the two public executable formats", (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghr-checksum-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "Git History Rewriter-Setup-0.2.0.exe"), "installer");
  fs.writeFileSync(path.join(root, "Git History Rewriter-Portable-0.2.0.exe"), "portable");

  run(process.execPath, ["scripts/generate-checksums.mjs", `--directory=${root}`], { cwd: process.cwd() });
  const sums = fs.readFileSync(path.join(root, "SHA256SUMS.txt"), "utf8");
  assert.match(sums, /Git History Rewriter-Setup-0\.2\.0\.exe/u);
  assert.match(sums, /Git History Rewriter-Portable-0\.2\.0\.exe/u);
  assert.equal(sums.trim().split("\n").length, 2);
});

test("release notes categorize conventional commits without inventing ambiguous changes", (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghr-notes-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const script = path.join(process.cwd(), "scripts/generate-release-notes.mjs");

  run("git", ["init", "-b", "main"], { cwd: root });
  run("git", ["config", "user.name", "Release Test"], { cwd: root });
  run("git", ["config", "user.email", "release@example.com"], { cwd: root });
  fs.writeFileSync(path.join(root, "README.md"), "initial");
  run("git", ["add", "README.md"], { cwd: root });
  run("git", ["commit", "-m", "feat: add portable mode"], { cwd: root });
  run("git", ["tag", "v0.2.0"], { cwd: root });

  run(process.execPath, [script, "--tag=v0.2.0"], {
    cwd: root,
    env: { ...process.env, GITHUB_REPOSITORY: "devDacs/git-history-rewriter-app" },
  });
  const notes = fs.readFileSync(path.join(root, "release-notes.md"), "utf8");
  assert.match(notes, /Initial release/u);
  assert.match(notes, /full changelog/iu);
});

test("SemVer validation selects stable and prerelease comparison tags", (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghr-version-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const script = path.join(process.cwd(), "scripts/validate-version.mjs");

  run("git", ["init", "-b", "main"], { cwd: root });
  run("git", ["config", "user.name", "Release Test"], { cwd: root });
  run("git", ["config", "user.email", "release@example.com"], { cwd: root });
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
    name: "fixture",
    version: "0.1.0",
  }));
  fs.writeFileSync(path.join(root, "README.md"), "initial");
  run("git", ["add", "."], { cwd: root });
  run("git", ["commit", "-m", "initial"], { cwd: root });
  run("git", ["tag", "v0.1.0"], { cwd: root });
  run("git", ["tag", "v0.2.0-alpha.1"], { cwd: root });

  const beta = JSON.parse(JSON.stringify({}));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
    name: "fixture",
    version: "0.2.0-beta.1",
  }));
  run("git", ["add", "package.json"], { cwd: root });
  run("git", ["commit", "-m", "prepare beta"], { cwd: root });
  run("git", ["tag", "v0.2.0-beta.1"], { cwd: root });

  const output = run(process.execPath, [script, "--tag=v0.2.0-beta.1"], {
    cwd: root,
    env: { ...process.env, GITHUB_OUTPUT: path.join(root, "github-output.txt") },
  });
  assert.match(output, /previous_tag=v0\.2\.0-alpha\.1/u);
  assert.match(output, /is_prerelease=true/u);
});

test("SemVer validation rejects package/tag mismatches", (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghr-mismatch-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const script = path.join(process.cwd(), "scripts/validate-version.mjs");
  run("git", ["init", "-b", "main"], { cwd: root });
  run("git", ["config", "user.name", "Release Test"], { cwd: root });
  run("git", ["config", "user.email", "release@example.com"], { cwd: root });
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "fixture", version: "1.0.0" }));
  fs.writeFileSync(path.join(root, "README.md"), "initial");
  run("git", ["add", "."], { cwd: root });
  run("git", ["commit", "-m", "initial"], { cwd: root });
  run("git", ["tag", "v1.0.1"], { cwd: root });

  try {
    run(process.execPath, [script, "--tag=v1.0.1"], { cwd: root });
    assert.fail("Mismatch unexpectedly passed");
  } catch (error) {
    assert.match(String(error.stderr || error.message), /Tag\/package version mismatch/u);
  }
});
