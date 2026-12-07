import fs from "node:fs";
import path from "node:path";

type LockPayload = {
  pid: number;
  startedAt: string;
};

export class SyncLockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncLockError";
  }
}

function resolveDbPath() {
  const configured = process.env.DATABASE_URL ?? "./data/tokenledger.db";
  if (path.isAbsolute(configured)) return configured;
  return path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

function lockPath() {
  return path.join(path.dirname(resolveDbPath()), "sync.lock");
}

function readLock(lockFile: string): LockPayload | null {
  try {
    return JSON.parse(fs.readFileSync(lockFile, "utf8")) as LockPayload;
  } catch {
    return null;
  }
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Remove lock if the holder PID is gone (crash / kill -9). */
function clearStaleLock(lockFile: string): boolean {
  const data = readLock(lockFile);
  if (!data?.pid) {
    try {
      fs.unlinkSync(lockFile);
    } catch {
      /* ignore */
    }
    return true;
  }
  if (processAlive(data.pid)) return false;
  try {
    fs.unlinkSync(lockFile);
  } catch {
    /* ignore */
  }
  return true;
}

/**
 * Cross-process mutex for provider sync / cron ticks.
 * Prevents Next dashboard sync and CLI `cron:tick` from interleaving
 * SQLite writers (a common cause of index corruption under WAL).
 */
export async function withSyncLock<T>(
  fn: () => Promise<T>,
  opts: { waitMs?: number } = {},
): Promise<T> {
  const lockFile = lockPath();
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const waitMs = opts.waitMs ?? 90_000;
  const deadline = Date.now() + waitMs;

  for (;;) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      try {
        fs.writeFileSync(
          fd,
          JSON.stringify({
            pid: process.pid,
            startedAt: new Date().toISOString(),
          } satisfies LockPayload),
        );
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code !== "EEXIST") throw err;
      if (clearStaleLock(lockFile)) continue;
      if (Date.now() >= deadline) {
        const holder = readLock(lockFile);
        throw new SyncLockError(
          holder?.pid
            ? `Another Tokenledger sync is running (pid ${holder.pid}). Retry shortly.`
            : "Another Tokenledger sync is running. Retry shortly.",
        );
      }
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  try {
    return await fn();
  } finally {
    try {
      const holder = readLock(lockFile);
      if (holder?.pid === process.pid) fs.unlinkSync(lockFile);
    } catch {
      /* ignore */
    }
  }
}
