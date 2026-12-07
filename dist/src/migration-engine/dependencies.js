"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectDependencies = detectDependencies;
const process_1 = require("./process");
async function commandVersion(executable, args) {
    try {
        const result = await (0, process_1.runProcess)(executable, args, { timeoutMs: 10_000 });
        if (result.exitCode !== 0)
            return undefined;
        return (result.stdout || result.stderr).trim().split("\n")[0];
    }
    catch {
        return undefined;
    }
}
async function detectDependencies(commands = {}) {
    const gitCommand = commands.git ?? "git";
    const pythonCommand = commands.python ??
        (process.platform === "win32" ? "py" : "python3");
    const filterCommand = commands.filterRepo ?? gitCommand;
    const gitVersion = await commandVersion(gitCommand, ["--version"]);
    const pythonVersion = await commandVersion(pythonCommand, ["--version"]);
    const filterVersion = await commandVersion(filterCommand, commands.filterRepo ? ["--version"] : ["filter-repo", "--version"]);
    const windowsGitGuide = process.platform === "win32"
        ? "Install 64-bit Git for Windows and enable Git from the command line. Restart this application afterward."
        : "Install Git using your operating system package manager.";
    const pythonGuide = process.platform === "win32"
        ? "Install Python 3 from python.org or Microsoft Store, select Add Python to PATH, then restart."
        : "Install Python 3 using your operating system package manager.";
    const filterGuide = process.platform === "win32"
        ? "Install git-filter-repo with: py -m pip install --user git-filter-repo"
        : "Install git-filter-repo with: python3 -m pip install --user git-filter-repo";
    return {
        git: {
            available: Boolean(gitVersion),
            version: gitVersion,
            guidance: gitVersion ? `Git is available (${gitVersion}).` : windowsGitGuide,
        },
        python: {
            available: Boolean(pythonVersion),
            version: pythonVersion,
            guidance: pythonVersion ? `Python is available (${pythonVersion}).` : pythonGuide,
        },
        filterRepo: {
            available: Boolean(filterVersion),
            version: filterVersion,
            guidance: filterVersion ? `git-filter-repo is available (${filterVersion}).` : filterGuide,
        },
        ready: Boolean(gitVersion && pythonVersion && filterVersion),
    };
}
