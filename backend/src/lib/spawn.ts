import { spawn, type ChildProcess } from 'node:child_process';
import { JobCancelled, PipelineError, WorkerShutdown } from './errors';

const children = new Set<ChildProcess>();
let shuttingDown = false;

export function killAllChildren(): void {
  for (const child of children) stopChild(child);
}

export function beginShutdown(): void {
  shuttingDown = true;
  killAllChildren();
}

export function isShuttingDown(): boolean {
  return shuttingDown;
}

function stopChild(child: ChildProcess): void {
  const detached = process.platform !== 'win32';
  if (detached && child.pid) {
    try {
      process.kill(-child.pid, 'SIGKILL');
      return;
    } catch {
      // The process may already have exited, or it never became a group leader.
    }
  }
  child.kill('SIGKILL');
}

export type CommandResult = { code: number; stdout: string; stderr: string };

export async function runCommand(
  bin: string,
  args: string[],
  options: {
    cwd?: string;
    timeoutMs?: number;
    onStdout?: (chunk: string) => void;
    onStderr?: (chunk: string) => void;
    shouldStop?: () => boolean;
  } = {},
): Promise<CommandResult> {
  const detached = process.platform !== 'win32';
  const child = spawn(bin, args, {
    cwd: options.cwd,
    detached,
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);

  let stdout = '';
  let stderr = '';
  let timedOut = false;
  const stdoutCap = 20_000_000;
  const stderrCap = 400_000;

  const timer = options.timeoutMs
    ? setTimeout(() => {
        timedOut = true;
        stopChild(child);
      }, options.timeoutMs)
    : null;

  const stopTimer = setInterval(() => {
    if (shuttingDown || options.shouldStop?.()) stopChild(child);
  }, 1000);

  child.stdout?.setEncoding('utf8');
  child.stderr?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => {
    stdout += chunk;
    if (stdout.length > stdoutCap) stdout = stdout.slice(-stdoutCap);
    options.onStdout?.(chunk);
  });
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk;
    if (stderr.length > stderrCap) stderr = stderr.slice(-stderrCap);
    options.onStderr?.(chunk);
  });

  try {
    const code = await new Promise<number>((resolve, reject) => {
      child.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'ENOENT') {
          reject(new PipelineError(`Command not found: ${bin}`));
          return;
        }
        reject(err);
      });
      child.on('close', (exitCode) => {
        if (shuttingDown) {
          reject(new WorkerShutdown());
          return;
        }
        if (options.shouldStop?.()) {
          reject(new JobCancelled());
          return;
        }
        if (timedOut) {
          reject(new PipelineError('This job took too long and was stopped.'));
          return;
        }
        resolve(exitCode ?? 1);
      });
    });
    return { code, stdout, stderr };
  } finally {
    children.delete(child);
    if (timer) clearTimeout(timer);
    clearInterval(stopTimer);
  }
}
