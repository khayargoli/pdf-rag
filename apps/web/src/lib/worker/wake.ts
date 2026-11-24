import { logger } from "@/lib/observability/logger";

/** Render free-tier cold starts often take 30–60s; keep the connection open. */
const WAKE_TIMEOUT_MS = 55_000;
const WAKE_MAX_ATTEMPTS = 2;
const WAKE_RETRY_DELAY_MS = 2_000;

/**
 * Nudge the worker so it claims a queued job.
 * Tolerates Render cold starts (long timeout + one retry).
 * Failures are swallowed — the worker poll loop is the safety net once it is up.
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

  for (let attempt = 1; attempt <= WAKE_MAX_ATTEMPTS; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), WAKE_TIMEOUT_MS);

      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res.ok) {
        if (attempt > 1) {
          logger.info("worker_wake_ok", { attempt });
        }
        return;
      }

      // 5xx during boot is worth retrying; 4xx (auth/config) is not.
      const retryable = res.status >= 500;
      logger.warn("worker_wake_failed", {
        status: res.status,
        attempt,
        retrying: retryable && attempt < WAKE_MAX_ATTEMPTS,
      });

      if (!retryable || attempt === WAKE_MAX_ATTEMPTS) return;
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      const aborted =
        (err instanceof Error && err.name === "AbortError") ||
        /aborted|timeout/i.test(message);

      logger.warn("worker_wake_failed", {
        error: message,
        attempt,
        aborted,
        retrying: attempt < WAKE_MAX_ATTEMPTS,
      });

      if (attempt === WAKE_MAX_ATTEMPTS) return;
    }

    await sleep(WAKE_RETRY_DELAY_MS);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
