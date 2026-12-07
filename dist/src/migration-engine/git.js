"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateRepositoryUrl = validateRepositoryUrl;
exports.validateReplacement = validateReplacement;
exports.validateDateConfiguration = validateDateConfiguration;
exports.inspectRepository = inspectRepository;
exports.createWorkingClone = createWorkingClone;
exports.rewriteHistory = rewriteHistory;
exports.verifyRepository = verifyRepository;
exports.createBundle = createBundle;
exports.createZip = createZip;
exports.pushToDestination = pushToDestination;
const fs = __importStar(require("node:fs"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const process_1 = require("./process");
function validateRepositoryUrl(value) {
    const trimmed = value.trim();
    if (!trimmed)
        return "Repository URL is required.";
    if (/^git@[^:\s]+:[^\s]+$/u.test(trimmed))
        return undefined;
    try {
        const url = new URL(trimmed);
        if (!["https:", "http:"].includes(url.protocol))
            return "Only HTTPS or SSH GitHub URLs are supported.";
        if (url.hostname.toLowerCase() !== "github.com") {
            return "Only github.com repositories are supported.";
        }
        return undefined;
    }
    catch {
        return "Enter a valid GitHub HTTPS URL or git@host:user/repository.git SSH URL.";
    }
}
function validateReplacement(value) {
    if (!value.replacementName.trim())
        return "Replacement name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.replacementEmail.trim())) {
        return "Replacement email must be a valid email address.";
    }
    if (!value.applyToAuthor && !value.applyToCommiter) {
        return "Each mapping must apply to authors, committers, or both.";
    }
    return undefined;
}
function validateDateConfiguration(config) {
    if (config.mode === "preserve")
        return undefined;
    if (config.mode === "older-than" && !config.cutoffDate)
        return "A cutoff date is required.";
    if (!config.targetDate)
        return "A target date is required.";
    const target = new Date(config.targetDate);
    if (Number.isNaN(target.getTime()))
        return "The target date is invalid.";
    if (config.mode === "older-than" && Number.isNaN(new Date(config.cutoffDate).getTime())) {
        return "The cutoff date is invalid.";
    }
    if (!config.author && !config.committer)
        return "Select author, committer, or both date fields.";
    return undefined;
}
async function directorySize(directory) {
    let size = 0;
    const entries = await fs.promises.readdir(directory, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
        if (entry.name === ".git")
            continue;
        const full = path.join(directory, entry.name);
        if (entry.isDirectory())
            size += await directorySize(full);
        else if (entry.isFile())
            size += (await fs.promises.stat(full)).size;
    }
    return size;
}
async function inspectRepository(repositoryPath) {
    const absolute = path.resolve(repositoryPath);
    const isGit = await (0, process_1.runProcess)("git", ["-C", absolute, "rev-parse", "--git-dir"]);
    if (isGit.exitCode !== 0)
        throw new Error("The selected path is not a readable Git repository.");
    const [branchesResult, tagsResult, remotesResult, logResult, lfsResult, submoduleResult, sizeResult] = await Promise.all([
        (0, process_1.runProcess)("git", ["-C", absolute, "branch", "--format=%(refname:short)"]),
        (0, process_1.runProcess)("git", ["-C", absolute, "tag", "--list"]),
        (0, process_1.runProcess)("git", ["-C", absolute, "remote", "-v"]),
        (0, process_1.runProcess)("git", [
            "-C", absolute, "log", "--all", "--format=%an%x1f%ae%x1f%cn%x1f%ce",
        ]),
        (0, process_1.runProcess)("git", ["-C", absolute, "grep", "-I", "-l", "filter=lfs", "--", "."]),
        (0, process_1.runProcess)("git", ["-C", absolute, "config", "--file", ".gitmodules", "--get-regexp", "submodule"]),
        directorySize(absolute),
    ]);
    const branches = branchesResult.stdout.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
    const tags = tagsResult.stdout.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
    const remotes = [];
    for (const line of remotesResult.stdout.split(/\r?\n/).filter(Boolean)) {
        const match = line.match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)$/);
        if (match) {
            const url = match[2].replace(/\/\/([^/@]+)@/u, "//REDACTED@");
            if (!remotes.some((remote) => remote.name === match[1] && remote.url === url)) {
                remotes.push({ name: match[1], url });
            }
        }
    }
    const authorMap = new Map();
    const committerMap = new Map();
    const lines = logResult.stdout.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
        const [authorName = "", authorEmail = "", committerName = "", committerEmail = ""] = line.split("\x1f");
        const authorKey = `${authorName}\0${authorEmail}`;
        const committerKey = `${committerName}\0${committerEmail}`;
        const author = authorMap.get(authorKey) ?? {
            name: authorName, email: authorEmail, commitCount: 0, authorCount: 0, committerCount: 0,
        };
        author.commitCount++;
        author.authorCount++;
        authorMap.set(authorKey, author);
        const committer = committerMap.get(committerKey) ?? {
            name: committerName, email: committerEmail, commitCount: 0, authorCount: 0, committerCount: 0,
        };
        committer.commitCount++;
        committer.committerCount++;
        committerMap.set(committerKey, committer);
    }
    const authorIdentities = [...authorMap.values()];
    const committerIdentities = [...committerMap.values()];
    const allKeys = new Map();
    for (const identity of [...authorIdentities, ...committerIdentities]) {
        const key = `${identity.name}\0${identity.email}`;
        const existing = allKeys.get(key) ?? { ...identity, commitCount: 0, authorCount: 0, committerCount: 0 };
        existing.commitCount += identity.commitCount;
        existing.authorCount += identity.authorCount;
        existing.committerCount += identity.committerCount;
        allKeys.set(key, existing);
    }
    const signed = await (0, process_1.runProcess)("git", [
        "-C", absolute, "log", "--all", "--format=%G?", "--use-mailmap",
    ]);
    const signedCommits = signed.stdout.split(/\r?\n/).filter((value) => value && value !== "N").length;
    const gitmodules = await fs.promises.readFile(path.join(absolute, ".gitmodules"), "utf8").catch(() => "");
    const hasSubmodules = submoduleResult.exitCode === 0 && Boolean(submoduleResult.stdout.trim()) ||
        gitmodules.includes("[submodule");
    const hasLfs = lfsResult.exitCode === 0 && Boolean(lfsResult.stdout.trim()) ||
        await fs.promises.readFile(path.join(absolute, ".lfsconfig"), "utf8").then(() => true).catch(() => false);
    const count = await (0, process_1.runProcess)("git", ["-C", absolute, "rev-list", "--all", "--count"]);
    const warnings = [];
    if (signedCommits)
        warnings.push(`${signedCommits} signed commit(s) detected; signatures will become invalid.`);
    if (hasLfs)
        warnings.push("Git LFS objects or configuration detected; export/push requires LFS support.");
    if (hasSubmodules)
        warnings.push("Submodules detected; submodule pointers are preserved, but their repositories are not rewritten.");
    return {
        path: absolute,
        name: path.basename(absolute).replace(/\.git$/u, ""),
        branches,
        tags,
        remotes,
        identities: [...allKeys.values()],
        authorIdentities,
        committerIdentities,
        totalCommits: Number.parseInt(count.stdout.trim(), 10) || 0,
        hasLfs,
        hasSubmodules,
        signedCommits,
        repositorySizeBytes: sizeResult,
        warnings,
    };
}
async function createWorkingClone(source) {
    const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), "git-history-rewriter-"));
    const destination = path.join(workspace, "rewrite");
    if (source.kind === "local") {
        const result = await (0, process_1.runProcess)("git", ["clone", "--no-local", "--", source.path, destination], {
            timeoutMs: 30 * 60 * 1000,
        });
        if (result.exitCode !== 0)
            throw new Error(result.stderr || "Local clone failed.");
    }
    else {
        const error = validateRepositoryUrl(source.url);
        if (error)
            throw new Error(error);
        const result = await (0, process_1.runProcess)("git", ["clone", "--", source.url, destination], {
            timeoutMs: 30 * 60 * 1000,
        });
        if (result.exitCode !== 0)
            throw new Error(result.stderr || "Remote clone failed.");
    }
    return destination;
}
function pythonBytes(value) {
    return JSON.stringify(Buffer.from(value).toString("latin1"));
}
async function rewriteHistory(repositoryPath, mappings, dates) {
    const before = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "rev-list", "--all", "--count"]);
    const identityLines = [];
    for (const mapping of mappings) {
        const key = `${mapping.existingName}\0${mapping.existingEmail}`;
        void key;
    }
    const mappingCode = mappings.map((mapping) => {
        const oldName = Buffer.from(mapping.existingName).toString("latin1");
        const oldEmail = Buffer.from(mapping.existingEmail).toString("latin1");
        const newName = Buffer.from(mapping.replacementName).toString("latin1");
        const newEmail = Buffer.from(mapping.replacementEmail).toString("latin1");
        return `    (b${JSON.stringify(oldName)}, b${JSON.stringify(oldEmail)}): (b${JSON.stringify(newName)}, b${JSON.stringify(newEmail)}, ${mapping.applyToAuthor ? "True" : "False"}, ${mapping.applyToCommiter ? "True" : "False"})`;
    });
    const targetDate = dates.targetDate ? new Date(dates.targetDate) : undefined;
    const cutoffDate = dates.cutoffDate ? new Date(dates.cutoffDate) : undefined;
    const targetEpoch = targetDate ? Math.floor(targetDate.getTime() / 1000) : 0;
    const cutoffEpoch = cutoffDate ? Math.floor(cutoffDate.getTime() / 1000) : 0;
    const callback = [
        "mapping = {",
        ...mappingCode.map((line, index) => `${line}${index === mappingCode.length - 1 ? "" : ","}`),
        "}",
        "for key, replacement in mapping.items():",
        "    old_name, old_email = key",
        "    new_name, new_email, author_enabled, committer_enabled = replacement",
        "    if author_enabled and commit.author_name == old_name and commit.author_email == old_email:",
        "        commit.author_name, commit.author_email = new_name, new_email",
        "    if committer_enabled and commit.committer_name == old_name and commit.committer_email == old_email:",
        "        commit.committer_name, commit.committer_email = new_name, new_email",
    ];
    if (dates.mode !== "preserve") {
        callback.push(`target_epoch = ${targetEpoch}`, `cutoff_epoch = ${cutoffEpoch}`, "def should_rewrite(value):", "    return True");
        if (dates.mode === "older-than") {
            callback.push("def author_timestamp():", "    return int(commit.author_date.split(b' ', 1)[0])", "def committer_timestamp():", "    return int(commit.committer_date.split(b' ', 1)[0])", "if not author_timestamp() < cutoff_epoch:", "    pass");
            callback.push(`if ${dates.author ? "True" : "False"} and author_timestamp() < cutoff_epoch:`, "    commit.author_date = str(target_epoch).encode() + b' +0000'", `if ${dates.committer ? "True" : "False"} and committer_timestamp() < cutoff_epoch:`, "    commit.committer_date = str(target_epoch).encode() + b' +0000'");
        }
        else {
            callback.push(`${dates.author ? "commit.author_date = str(target_epoch).encode() + b' +0000'" : "pass"}`, `${dates.committer ? "commit.committer_date = str(target_epoch).encode() + b' +0000'" : "pass"}`);
        }
    }
    const result = await (0, process_1.runProcess)("git", [
        "-C", repositoryPath, "filter-repo", "--force", "--commit-callback", callback.join("\n"),
    ], { timeoutMs: 30 * 60 * 1000 });
    if (result.exitCode !== 0) {
        throw new Error(result.stderr || result.stdout || "git-filter-repo failed.");
    }
    const after = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "rev-list", "--all", "--count"]);
    void identityLines;
    void pythonBytes;
    return Number.parseInt(after.stdout.trim(), 10) || Number.parseInt(before.stdout.trim(), 10) || 0;
}
async function verifyRepository(repositoryPath) {
    const fsck = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "fsck", "--full", "--strict"], {
        timeoutMs: 10 * 60 * 1000,
    });
    const refs = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "show-ref"]);
    const errors = [];
    if (fsck.exitCode !== 0)
        errors.push(fsck.stderr || fsck.stdout || "git fsck failed.");
    if (refs.exitCode !== 0 && !refs.stdout.trim())
        errors.push("No valid refs remain in the rewritten repository.");
    return { fsckPassed: fsck.exitCode === 0, errors };
}
async function createBundle(repositoryPath, outputPath) {
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
    const result = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "bundle", "create", outputPath, "--all"], {
        timeoutMs: 30 * 60 * 1000,
    });
    if (result.exitCode !== 0)
        throw new Error(result.stderr || "Bundle creation failed.");
    const verify = await (0, process_1.runProcess)("git", ["bundle", "verify", outputPath]);
    if (verify.exitCode !== 0)
        throw new Error("Generated Git bundle failed verification.");
}
async function createZip(repositoryPath, outputPath) {
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
    const { ZipArchive } = await import("archiver");
    await new Promise((resolve, reject) => {
        const output = fs.createWriteStream(outputPath);
        const archive = new ZipArchive({ zlib: { level: 9 } });
        output.on("close", resolve);
        output.on("error", reject);
        archive.on("warning", (error) => {
            if (error.code === "ENOENT")
                return;
            reject(error);
        });
        archive.on("error", reject);
        archive.pipe(output);
        archive.glob("**/*", { cwd: repositoryPath, dot: true, ignore: [".git", ".git/**"] });
        void archive.finalize();
    });
}
async function pushToDestination(repositoryPath, destinationUrl, force) {
    const error = validateRepositoryUrl(destinationUrl);
    if (error)
        throw new Error(error);
    const lsRemote = await (0, process_1.runProcess)("git", ["ls-remote", destinationUrl], { timeoutMs: 60_000 });
    if (lsRemote.exitCode !== 0)
        throw new Error("Destination is not accessible. Verify authentication and repository ownership.");
    if (lsRemote.stdout.trim()) {
        throw new Error("Destination repository is not empty. Never overwrite an existing destination by default.");
    }
    const args = ["-C", repositoryPath, "push"];
    if (force)
        args.push("--force");
    args.push(destinationUrl, "--mirror");
    const push = await (0, process_1.runProcess)("git", args, { timeoutMs: 30 * 60 * 1000 });
    if (push.exitCode !== 0)
        throw new Error(push.stderr || "Push failed.");
}
