import { execFileSync } from "node:child_process";
import fs from "node:fs";

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

const semver =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u;

function parseSemver(tag) {
  const match = semver.exec(tag);
  if (!match) return null;
  const [major, minor, patch] = tag.slice(1).split("-")[0].split("+")[0].split(".").map(Number);
  const prerelease = match[4]?.split(".") ?? [];
  return { tag, major, minor, patch, prerelease };
}

function compareIdentifiers(a, b) {
  const aNumeric = /^\d+$/u.test(a);
  const bNumeric = /^\d+$/u.test(b);
  if (aNumeric && bNumeric) return Number(a) - Number(b);
  if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
  return a.localeCompare(b);
}

function compareSemver(a, b) {
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] - b[key];
  }
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    if (a.prerelease[index] === undefined) return -1;
    if (b.prerelease[index] === undefined) return 1;
    const compared = compareIdentifiers(a.prerelease[index], b.prerelease[index]);
    if (compared !== 0) return compared;
  }
  return 0;
}

const tagArg = process.argv.find((arg) => arg.startsWith("--tag="))?.slice("--tag=".length);
const tag = tagArg || process.env.RELEASE_TAG;
if (!tag) fail("A release tag is required.");

const current = parseSemver(tag);
if (!current) fail(`Invalid release tag '${tag}'. Expected vMAJOR.MINOR.PATCH with optional SemVer prerelease.`);

const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));
const packageTag = `v${packageJson.version}`;
if (tag.replace(/\+[0-9A-Za-z.-]+$/u, "") !== packageTag.replace(/\+[0-9A-Za-z.-]+$/u, "")) {
  fail(`Tag/package version mismatch: '${tag}' does not match package.json version '${packageJson.version}'.`);
}

let tagCommit;
try {
  tagCommit = git(["rev-parse", `${tag}^{commit}`]);
} catch {
  fail(`Tag '${tag}' does not exist in the checked-out repository.`);
}

let mainRef = "refs/remotes/origin/main";
try {
  git(["rev-parse", "--verify", mainRef]);
} catch {
  mainRef = "refs/heads/main";
  try {
    git(["rev-parse", "--verify", mainRef]);
  } catch {
    fail("The main branch could not be resolved.");
  }
}

try {
  execFileSync("git", ["merge-base", "--is-ancestor", tagCommit, mainRef], { stdio: "ignore" });
} catch {
  fail(`Tag '${tag}' points to commit ${tagCommit}, which is not reachable from main.`);
}

const tags = git(["tag", "--list"])
  .split(/\r?\n/u)
  .filter(Boolean)
  .map(parseSemver)
  .filter(Boolean);

let previous = null;
if (current.prerelease.length) {
  previous = tags
    .filter((candidate) => candidate.prerelease.length &&
      candidate.major === current.major &&
      candidate.minor === current.minor &&
      candidate.patch === current.patch &&
      compareSemver(candidate, current) < 0)
    .sort(compareSemver)
    .at(-1) ?? null;
} else {
  previous = tags
    .filter((candidate) => !candidate.prerelease.length && compareSemver(candidate, current) < 0)
    .sort(compareSemver)
    .at(-1) ?? null;
}

const prerelease = current.prerelease.length > 0;
const outputs = {
  tag,
  version: packageJson.version,
  commit: tagCommit,
  previous_tag: previous?.tag ?? "",
  is_prerelease: String(prerelease),
  is_initial: String(previous === null),
};

for (const [key, value] of Object.entries(outputs)) {
  console.log(`${key}=${value}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}
