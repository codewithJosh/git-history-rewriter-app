import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let outputDirectory = args.find((item) => item.startsWith("--directory="))?.slice("--directory=".length) ?? "release";
const outputName = args.find((item) => item.startsWith("--output="))?.slice("--output=".length) ?? "SHA256SUMS.txt";
outputDirectory = path.resolve(outputDirectory);
const names = fs.readdirSync(outputDirectory)
  .filter((name) => /\.(exe)$/iu.test(name))
  .filter((name) => /-(Setup|Portable)-/u.test(name) || /Setup/u.test(name) || /Portable/u.test(name))
  .sort((a, b) => a.localeCompare(b));

if (names.length !== 2) throw new Error(`Expected exactly 2 public executable assets, found ${names.length}: ${names.join(", ")}`);

const lines = names.map((name) => {
  const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(outputDirectory, name))).digest("hex");
  return `${hash}  ${name}`;
});
fs.writeFileSync(path.join(outputDirectory, outputName), `${lines.join("\n")}\n`);
