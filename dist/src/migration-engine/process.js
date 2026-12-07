"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runProcess = runProcess;
const node_child_process_1 = require("node:child_process");
function runProcess(executable, args, options = {}) {
    return new Promise((resolve, reject) => {
        if (options.signal?.aborted) {
            resolve({ exitCode: -1, stdout: "", stderr: "", timedOut: false, cancelled: true });
            return;
        }
        const { timeoutMs, onStdout, onStderr, signal, ...spawnOptions } = options;
        const child = (0, node_child_process_1.spawn)(executable, args, {
            ...spawnOptions,
            shell: false,
            env: { ...process.env, ...spawnOptions.env, GIT_TERMINAL_PROMPT: "0" },
        });
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        let cancelled = false;
        let timer;
        if (timeoutMs) {
            timer = setTimeout(() => {
                timedOut = true;
                child.kill("SIGKILL");
            }, options.timeoutMs);
        }
        const cancel = () => {
            cancelled = true;
            child.kill("SIGTERM");
        };
        signal?.addEventListener("abort", cancel, { once: true });
        child.stdout?.on("data", (chunk) => {
            const text = chunk.toString();
            stdout += text;
            onStdout?.(text);
        });
        child.stderr?.on("data", (chunk) => {
            const text = chunk.toString();
            stderr += text;
            onStderr?.(text);
        });
        child.on("error", (error) => {
            if (timer)
                clearTimeout(timer);
            reject(error);
        });
        child.on("close", (exitCode) => {
            if (timer)
                clearTimeout(timer);
            signal?.removeEventListener("abort", cancel);
            resolve({ exitCode: exitCode ?? -1, stdout, stderr, timedOut, cancelled });
        });
    });
}
