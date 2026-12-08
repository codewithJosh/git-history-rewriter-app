import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options });
}

function createMetadataFixture(context, {
  packageDependencies = { electron: "^39.2.3", "electron-builder": "^26.0.12" },
  lockDependencies = packageDependencies,
  resolvedVersions = { electron: "39.8.10", "electron-builder": "26.18.0" },
} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghr-metadata-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const release = path.join(root, "release");
  fs.mkdirSync(release);
  fs.writeFileSync(path.join(release, "App-Setup.exe"), "installer");
  fs.writeFileSync(path.join(release, "App-Portable.exe"), "portable");

  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
    name: "fixture",
    version: "0.2.0",
    build: { productName: "Fixture App" },
    devDependencies: packageDependencies,
  }));
  const packages = {};
  for (const [name, version] of Object.entries(resolvedVersions)) {
    packages[`node_modules/${name}`] = { version };
  }
  fs.writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({
    name: "fixture",
    lockfileVersion: 3,
    packages: {
      "": { name: "fixture", version: "0.2.0", devDependencies: lockDependencies },
      ...packages,
    },
  }));
  return { root, release };
}

function runMetadata(root, release, {
  npmVersion = "11.6.2",
  includeNpmVersion = true,
  pathValue = process.env.PATH,
} = {}) {
  const script = path.join(process.cwd(), "scripts/generate-metadata.mjs");
  const args = [
    script,
    `--directory=${release}`,
    "--tag=v0.2.0",
    "--commit=abc123",
    "--run-id=123",
    "--run-attempt=1",
    "--timestamp=2026-01-02T03:04:05.000Z",
  ];
  if (includeNpmVersion) args.push(`--npm-version=${npmVersion}`);
  return spawnSync(process.execPath, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, PATH: pathValue },
  });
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

test("metadata works without npm in PATH and preserves exact dependency versions and schema", (context) => {
  const { root, release } = createMetadataFixture(context);
  const emptyPath = path.join(root, "empty-path");
  fs.mkdirSync(emptyPath);
  const result = runMetadata(root, release, { pathValue: emptyPath });
  assert.equal(result.status, 0, result.stderr);
  const metadata = JSON.parse(fs.readFileSync(path.join(release, "build-metadata.json"), "utf8"));
  assert.equal(metadata.electronBuilderVersion, "26.18.0");
  assert.equal(metadata.electronVersion, "39.8.10");
  assert.equal(metadata.npmVersion, "11.6.2");
  const lock = fs.readFileSync(path.join(root, "package-lock.json"));
  assert.equal(metadata.lockfile.sha256, crypto.createHash("sha256").update(lock).digest("hex"));
  for (const artifact of ["App-Setup.exe", "App-Portable.exe"]) {
    const bytes = fs.readFileSync(path.join(release, artifact));
    assert.equal(metadata.sha256[artifact], crypto.createHash("sha256").update(bytes).digest("hex"));
  }
  for (const field of [
    "applicationName", "applicationVersion", "gitTag", "commitSha", "branch",
    "platform", "architecture", "nodeVersion", "npmVersion", "packageManager",
    "lockfile", "electronBuilderVersion", "electronVersion", "githubWorkflowRunId",
    "githubWorkflowRunAttempt", "buildTimestampUtc", "artifacts", "sha256",
  ]) {
    assert.ok(Object.hasOwn(metadata, field), `Expected metadata field '${field}'.`);
  }
});

test("metadata fails clearly when npm version metadata is missing", (context) => {
  const { root, release } = createMetadataFixture(context);
  const result = runMetadata(root, release, { includeNpmVersion: false });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing required --npm-version metadata argument/u);
});

test("metadata rejects malformed npm version metadata", (context) => {
  const { root, release } = createMetadataFixture(context);
  const result = runMetadata(root, release, { npmVersion: "npm-eleven" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid npm version 'npm-eleven'/u);
});

test("metadata fails clearly when either dependency has no resolved lockfile version", (context) => {
  for (const packageName of ["electron", "electron-builder"]) {
    const resolvedVersions = { electron: "39.8.10", "electron-builder": "26.18.0" };
    delete resolvedVersions[packageName];
    const { root, release } = createMetadataFixture(context, { resolvedVersions });
    const result = runMetadata(root, release);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`${packageName} resolved version is missing from package-lock\\.json`, "u"));
  }
});

test("metadata fails clearly when a dependency is not declared in package.json", (context) => {
  const { root, release } = createMetadataFixture(context, {
    packageDependencies: { electron: "^39.2.3" },
  });
  const result = runMetadata(root, release);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /electron-builder is missing from package\.json dependencies and devDependencies/u);
});

test("metadata fails clearly when a lockfile version conflicts with the declared range", (context) => {
  const { root, release } = createMetadataFixture(context, {
    packageDependencies: { electron: "^40.0.0", "electron-builder": "^26.0.12" },
  });
  const result = runMetadata(root, release);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /electron lockfile version '39\.8\.10' does not satisfy package\.json declaration '\^40\.0\.0'/u);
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
