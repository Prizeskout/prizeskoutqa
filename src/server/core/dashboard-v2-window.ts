// The reporting window a dashboard request asks for: N days ending today (the default),
// or N days ending on a chosen date, compared with the window just before it or with
// the same window one year earlier. Every value is checked; anything invalid falls back
// to the default window rather than widening what is read.

export type DashboardV2Compare = "previous" | "year";

export type DashboardV2Window = {
  days: number;
  /** End of the window (end of that UTC day), or null for "up to now". */
  end: Date | null;
  compare: DashboardV2Compare;
};

export const DASHBOARD_V2_MAX_DAYS = 366;
/** A custom range may end at most this many days ago. */
const MAX_LOOKBACK_DAYS = 2 * 366;

export function parseDashboardV2Window(url: URL, now = new Date()): DashboardV2Window {
  const requestedDays = Number(url.searchParams.get("days") ?? 30);
  const days = Number.isFinite(requestedDays)
    ? Math.max(1, Math.min(DASHBOARD_V2_MAX_DAYS, Math.floor(requestedDays)))
    : 30;
  const compare: DashboardV2Compare = url.searchParams.get("compare") === "year" ? "year" : "previous";

  let end: Date | null = null;
  const endParam = url.searchParams.get("end");
  if (endParam && /^\d{4}-\d{2}-\d{2}$/.test(endParam)) {
    const parsed = new Date(`${endParam}T23:59:59.999Z`);
    const today = new Date(now);
    today.setUTCHours(23, 59, 59, 999);
    const oldest = new Date(today);
    oldest.setUTCDate(oldest.getUTCDate() - MAX_LOOKBACK_DAYS);
    // A date that does not exist (2026-02-31) parses to another day; reject it.
    const real = !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === endParam;
    // An end date of today means "up to now", the default window.
    if (real && parsed < today && parsed >= oldest) end = parsed;
  }
  return { days, end, compare };
}

/** First instant of the window. */
export function dashboardV2WindowStart(window: DashboardV2Window, now = new Date()): Date {
  const start = new Date(window.end ?? now);
  start.setUTCDate(start.getUTCDate() - (window.days - 1));
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

/** End of the comparison window: just before this window, or the same day a year earlier. */
export function dashboardV2ComparisonEnd(window: DashboardV2Window, now = new Date()): Date {
  const end = new Date(window.end ?? now);
  if (window.compare === "year") end.setUTCFullYear(end.getUTCFullYear() - 1);
  else end.setUTCDate(end.getUTCDate() - window.days);
  return end;
}
