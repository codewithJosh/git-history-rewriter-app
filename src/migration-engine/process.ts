import { spawn, SpawnOptions } from "node:child_process";

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  cancelled: boolean;
}

export interface RunOptions extends SpawnOptions {
  timeoutMs?: number;
  onStdout?: (text: string) => void;
  onStderr?: (text: string) => void;
  signal?: AbortSignal;
}

export function runProcess(
  executable: string,
  args: string[],
  options: RunOptions = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      resolve({ exitCode: -1, stdout: "", stderr: "", timedOut: false, cancelled: true });
      return;
    }
    const {
      timeoutMs,
      onStdout,
      onStderr,
      signal,
      ...spawnOptions
    } = options;
    const child = spawn(executable, args, {
      ...spawnOptions,
      shell: false,
      env: { ...process.env, ...spawnOptions.env, GIT_TERMINAL_PROMPT: "0" },
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let cancelled = false;
    let timer: NodeJS.Timeout | undefined;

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
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on("close", (exitCode) => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      resolve({ exitCode: exitCode ?? -1, stdout, stderr, timedOut, cancelled });
    });
  });
}
