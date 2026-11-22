import { logger } from "@/lib/observability/logger";

/**
 * Fire-and-forget nudge so the worker claims a job immediately.
 * Failures are swallowed — the worker poll loop is the safety net.
 */
export async function wakeWorker(): Promise<void> {
  const baseUrl = process.env.WORKER_BASE_URL?.trim();
  const secret = process.env.WORKER_SHARED_SECRET?.trim();

  if (!baseUrl || !secret) {
    logger.warn("worker_wake_skipped", {
      reason: "WORKER_BASE_URL or WORKER_SHARED_SECRET missing",
    });
    return;
  }

  const url = `${baseUrl.replace(/\/$/, "")}/jobs/wake`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3_000);

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!res.ok) {
      logger.warn("worker_wake_failed", { status: res.status });
    }
  } catch (err) {
    logger.warn("worker_wake_failed", {
      error: err instanceof Error ? err.message : "unknown error",
    });
  }
}
