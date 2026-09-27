import * as Sentry from "@sentry/nextjs";

type CronStatus = "ok" | "error";

/** Reports the lifecycle of a deployed Vercel cron invocation to Sentry. */
export function startCronCheckIn(monitorSlug: string) {
  const checkInId = Sentry.captureCheckIn({
    monitorSlug,
    status: "in_progress",
  });
  const startedAt = Date.now();

  return (status: CronStatus) => {
    Sentry.captureCheckIn({
      monitorSlug,
      status,
      checkInId,
      duration: (Date.now() - startedAt) / 1000,
    });
  };
}
