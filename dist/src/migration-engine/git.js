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
exports.validateIdentityMappings = validateIdentityMappings;
exports.validateDateConfiguration = validateDateConfiguration;
exports.inspectRepository = inspectRepository;
exports.createWorkingClone = createWorkingClone;
exports.rewriteHistory = rewriteHistory;
exports.verifyRepository = verifyRepository;
exports.verifyMigration = verifyMigration;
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
    if (/^git@github\.com:[^\s]+$/iu.test(trimmed))
        return undefined;
    if (/^git@/iu.test(trimmed))
        return "Only GitHub SSH URLs are supported.";
    try {
        const url = new URL(trimmed);
        if (url.protocol !== "https:")
            return "Only HTTPS or SSH GitHub URLs are supported.";
        if (url.hostname.toLowerCase() !== "github.com") {
            return "Only github.com repositories are supported.";
        }
        if (url.username || url.password)
            return "Credentials must not be embedded in repository URLs.";
        return undefined;
    }
    catch {
        return "Enter a valid GitHub HTTPS URL or git@host:user/repository.git SSH URL.";
    }
}
function validateReplacement(value) {
    if (!value.replacementName.trim())
        return "Replacement name is required.";
    if (/[\u0000-\u001f\u007f]/u.test(value.replacementName)) {
        return "Replacement name cannot contain control characters.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.replacementEmail.trim())) {
        return "Replacement email must be a valid email address.";
    }
    if (/[\u0000-\u001f\u007f]/u.test(value.replacementEmail)) {
        return "Replacement email cannot contain control characters.";
    }
    if (!value.applyToAuthor && !value.applyToCommitter) {
        return "Each mapping must apply to authors, committers, or both.";
    }
    return undefined;
}
function validateIdentityMappings(mappings) {
    const sources = new Set();
    const destinations = new Map();
    for (const mapping of mappings) {
        const invalid = validateReplacement(mapping);
        if (invalid)
            return invalid;
        const source = JSON.stringify([mapping.existingName, mapping.existingEmail]);
        if (sources.has(source))
            return "An existing identity can only have one mapping.";
        sources.add(source);
        const destination = JSON.stringify([mapping.replacementName, mapping.replacementEmail]);
        const otherSource = destinations.get(destination);
        if (otherSource && otherSource !== source) {
            return "Two different identities cannot map to the same replacement identity.";
        }
        destinations.set(destination, source);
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
async function createWorkingClone(source, signal) {
    const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), "git-history-rewriter-"));
    const destination = path.join(workspace, "rewrite");
    try {
        const sourcePath = source.kind === "local" ? source.path : source.url;
        if (source.kind === "github") {
            const error = validateRepositoryUrl(source.url);
            if (error)
                throw new Error(error);
        }
        const clone = await (0, process_1.runProcess)("git", [
            "clone", ...(source.kind === "local" ? ["--no-local"] : []),
            "--", sourcePath, destination,
        ], { timeoutMs: 30 * 60 * 1000, signal });
        if (clone.cancelled)
            throw new Error("Clone cancelled.");
        if (clone.exitCode !== 0)
            throw new Error(clone.stderr || "Repository clone failed.");
        const fetch = await (0, process_1.runProcess)("git", [
            "-C", destination, "fetch", "origin", "+refs/heads/*:refs/rewriter/heads/*", "--tags",
        ], { timeoutMs: 30 * 60 * 1000, signal });
        if (fetch.cancelled)
            throw new Error("Clone cancelled.");
        if (fetch.exitCode !== 0)
            throw new Error(fetch.stderr || "Fetching all branches failed.");
        const branchRefs = await (0, process_1.runProcess)("git", [
            "-C", destination, "for-each-ref", "--format=%(refname) %(objectname)", "refs/rewriter/heads",
        ]);
        if (branchRefs.exitCode !== 0)
            throw new Error(branchRefs.stderr || "Listing fetched branches failed.");
        for (const line of branchRefs.stdout.split(/\r?\n/u).filter(Boolean)) {
            const [sourceRef, objectId] = line.split(" ");
            const branchName = sourceRef.slice("refs/rewriter/heads/".length);
            const update = await (0, process_1.runProcess)("git", [
                "-C", destination, "update-ref", `refs/heads/${branchName}`, objectId,
            ]);
            if (update.exitCode !== 0)
                throw new Error(update.stderr || `Could not preserve branch ${branchName}.`);
        }
        const cleanupRefs = await (0, process_1.runProcess)("git", [
            "-C", destination, "for-each-ref", "--format=%(refname)", "refs/rewriter/heads",
        ]);
        for (const ref of cleanupRefs.stdout.split(/\r?\n/u).filter(Boolean)) {
            await (0, process_1.runProcess)("git", ["-C", destination, "update-ref", "-d", ref]);
        }
        await (0, process_1.runProcess)("git", ["-C", destination, "checkout", "--force"]);
        if (signal?.aborted)
            throw new Error("Clone cancelled.");
        return destination;
    }
    catch (error) {
        await fs.promises.rm(workspace, { recursive: true, force: true });
        throw error;
    }
}
function gitDate(value) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime()))
        throw new Error("A configured date is invalid.");
    const explicitOffset = value.match(/([+-])(\d{2}):?(\d{2})$/u);
    const minutes = explicitOffset
        ? (explicitOffset[1] === "+" ? 1 : -1) *
            (Number(explicitOffset[2]) * 60 + Number(explicitOffset[3]))
        : -parsed.getTimezoneOffset();
    const sign = minutes < 0 ? "-" : "+";
    const absolute = Math.abs(minutes);
    return {
        epoch: Math.floor(parsed.getTime() / 1000),
        offset: `${sign}${String(Math.floor(absolute / 60)).padStart(2, "0")}${String(absolute % 60).padStart(2, "0")}`,
    };
}
async function rewriteHistory(repositoryPath, mappings, dates, signal) {
    const mappingError = validateIdentityMappings(mappings);
    if (mappingError)
        throw new Error(mappingError);
    const dateError = validateDateConfiguration(dates);
    if (dateError)
        throw new Error(dateError);
    const beforeInspection = await inspectRepository(repositoryPath);
    for (const mapping of mappings) {
        if (mapping.applyToAuthor && beforeInspection.authorIdentities.some((identity) => identity.name === mapping.replacementName &&
            identity.email === mapping.replacementEmail &&
            (identity.name !== mapping.existingName || identity.email !== mapping.existingEmail))) {
            throw new Error(`Replacement author identity already exists: ${mapping.replacementName} <${mapping.replacementEmail}>`);
        }
        if (mapping.applyToCommitter && beforeInspection.committerIdentities.some((identity) => identity.name === mapping.replacementName &&
            identity.email === mapping.replacementEmail &&
            (identity.name !== mapping.existingName || identity.email !== mapping.existingEmail))) {
            throw new Error(`Replacement committer identity already exists: ${mapping.replacementName} <${mapping.replacementEmail}>`);
        }
    }
    const before = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "rev-list", "--all", "--count"]);
    const mappingValues = mappings.map((mapping) => [
        ...[
            mapping.existingName,
            mapping.existingEmail,
            mapping.replacementName,
            mapping.replacementEmail,
        ].map((value) => Buffer.from(value, "utf8").toString("base64")),
        mapping.applyToAuthor,
        mapping.applyToCommitter,
    ]);
    const mappingData = Buffer.from(JSON.stringify(mappingValues)).toString("base64");
    const callback = [
        "import base64",
        `mapping_values = base64.b64decode(b'${mappingData}')`,
        "import json",
        "mapping_values = json.loads(mapping_values.decode('ascii'))",
        "mapping = {}",
        "for old_name, old_email, new_name, new_email, author_enabled, committer_enabled in mapping_values:",
        "    key = (base64.b64decode(old_name), base64.b64decode(old_email))",
        "    mapping[key] = (base64.b64decode(new_name), base64.b64decode(new_email), author_enabled, committer_enabled)",
        "author = mapping.get((commit.author_name, commit.author_email))",
        "if author and author[2]:",
        "    commit.author_name, commit.author_email = author[0], author[1]",
        "committer = mapping.get((commit.committer_name, commit.committer_email))",
        "if committer and committer[3]:",
        "    commit.committer_name, commit.committer_email = committer[0], committer[1]",
    ];
    if (dates.mode !== "preserve") {
        const target = gitDate(dates.targetDate);
        const cutoff = dates.mode === "older-than" ? gitDate(dates.cutoffDate) : undefined;
        callback.push(`target_date = b'${target.epoch} ${target.offset}'`);
        if (dates.mode === "older-than") {
            callback.push(`cutoff_epoch = ${cutoff.epoch}`);
            if (dates.author) {
                callback.push("if int(commit.author_date.split(b' ', 1)[0]) < cutoff_epoch:", "    commit.author_date = target_date");
            }
            if (dates.committer) {
                callback.push("if int(commit.committer_date.split(b' ', 1)[0]) < cutoff_epoch:", "    commit.committer_date = target_date");
            }
        }
        else {
            if (dates.author)
                callback.push("commit.author_date = target_date");
            if (dates.committer)
                callback.push("commit.committer_date = target_date");
        }
    }
    if (signal?.aborted)
        throw new Error("Rewrite cancelled.");
    const result = await (0, process_1.runProcess)("git", [
        "-C", repositoryPath, "filter-repo", "--force", "--commit-callback", callback.join("\n"),
    ], { timeoutMs: 30 * 60 * 1000, signal });
    if (result.cancelled)
        throw new Error("Rewrite cancelled.");
    if (result.exitCode !== 0) {
        throw new Error(result.stderr || result.stdout || "git-filter-repo failed.");
    }
    const after = await (0, process_1.runProcess)("git", ["-C", repositoryPath, "rev-list", "--all", "--count"]);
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
async function verifyMigration(repositoryPath, expected, mappings) {
    const verification = await verifyRepository(repositoryPath);
    const actual = await inspectRepository(repositoryPath);
    const errors = [...verification.errors];
    for (const [label, expectedRefs, actualRefs] of [
        ["branch", expected.branches, actual.branches],
        ["tag", expected.tags, actual.tags],
    ]) {
        const expectedSet = new Set(expectedRefs);
        const actualSet = new Set(actualRefs);
        for (const ref of expectedSet)
            if (!actualSet.has(ref))
                errors.push(`Expected ${label} is missing: ${ref}`);
        for (const ref of actualSet)
            if (!expectedSet.has(ref))
                errors.push(`Unexpected ${label} was created: ${ref}`);
    }
    const mappedIdentity = (identity, kind) => mappings.find((mapping) => mapping.existingName === identity.name &&
        mapping.existingEmail === identity.email &&
        (kind === "author" ? mapping.applyToAuthor : mapping.applyToCommitter));
    for (const [kind, beforeList, afterList, countKey] of [
        ["author", expected.authorIdentities, actual.authorIdentities, "authorCount"],
        ["committer", expected.committerIdentities, actual.committerIdentities, "committerCount"],
    ]) {
        for (const identity of beforeList) {
            const mapping = mappedIdentity(identity, kind);
            if (!mapping) {
                const preserved = afterList.find((candidate) => candidate.name === identity.name && candidate.email === identity.email);
                if (!preserved || preserved[countKey] !== identity[countKey]) {
                    errors.push(`Unselected ${kind} identity changed or disappeared: ${identity.name} <${identity.email}>`);
                }
            }
            else {
                const target = afterList.find((candidate) => candidate.name === mapping.replacementName && candidate.email === mapping.replacementEmail);
                if (!target || target[countKey] < identity[countKey]) {
                    errors.push(`Replacement ${kind} identity was not fully applied for ${identity.name} <${identity.email}>`);
                }
                if ((mapping.existingName !== mapping.replacementName ||
                    mapping.existingEmail !== mapping.replacementEmail) &&
                    afterList.some((candidate) => candidate.name === identity.name && candidate.email === identity.email)) {
                    errors.push(`Selected ${kind} identity remains after rewriting: ${identity.name} <${identity.email}>`);
                }
            }
        }
    }
    return { fsckPassed: verification.fsckPassed, errors };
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
    if (lsRemote.stdout.trim() && !force) {
        throw new Error("Destination repository is not empty. Confirm the destructive force-push option to overwrite it.");
    }
    const args = ["-C", repositoryPath, "push"];
    if (force)
        args.push("--force");
    args.push(destinationUrl, "--mirror");
    const push = await (0, process_1.runProcess)("git", args, { timeoutMs: 30 * 60 * 1000 });
    if (push.exitCode !== 0)
        throw new Error(push.stderr || "Push failed.");
}
