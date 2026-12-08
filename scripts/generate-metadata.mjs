import { execFileSync } from "node:child_process";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const arg = (name) => process.argv.find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1);
const exec = (command, args) => execFileSync(command, args, { encoding: "utf8" }).trim();

const directory = path.resolve(arg("--directory") ?? "release");
const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));
const builderMatch = exec("npm", ["list", "electron-builder", "--depth=0", "--json"]);
const electronBuilder = JSON.parse(builderMatch).dependencies["electron-builder"].version;
const electronVersion = JSON.parse(exec("npm", ["list", "electron", "--depth=0", "--json"])).dependencies.electron.version;
const lock = fs.readFileSync("package-lock.json");

const artifacts = fs.readdirSync(directory)
  .filter((name) => /\.(exe|txt|json)$/iu.test(name))
  .filter((name) => !/latest|blockmap|nupkg|7z/iu.test(name))
  .sort((a, b) => a.localeCompare(b));
const checksums = Object.fromEntries(artifacts.map((name) => {
  if (!/\.(exe)$/iu.test(name)) return [name, crypto.createHash("sha256").update(fs.readFileSync(path.join(directory, name))).digest("hex")];
  return [name, crypto.createHash("sha256").update(fs.readFileSync(path.join(directory, name))).digest("hex")];
}));

const metadata = {
  applicationName: packageJson.build.productName,
  applicationVersion: packageJson.version,
  gitTag: arg("--tag") ?? "",
  commitSha: arg("--commit") ?? exec("git", ["rev-parse", "HEAD"]),
  branch: "main",
  platform: "win32",
  architecture: "x64",
  nodeVersion: process.version,
  npmVersion: exec("npm", ["--version"]),
  packageManager: "npm",
  lockfile: {
    name: "package-lock.json",
    sha256: crypto.createHash("sha256").update(lock).digest("hex"),
  },
  electronBuilderVersion,
  electronVersion,
  githubWorkflowRunId: arg("--run-id") ?? "",
  githubWorkflowRunAttempt: arg("--run-attempt") ?? "",
  buildTimestampUtc: arg("--timestamp") ?? new Date().toISOString(),
  artifacts,
  sha256: checksums,
};

fs.writeFileSync(path.join(directory, "build-metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);
