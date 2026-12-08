import { useEffect, useState } from "react";

export type DashboardV2Period = 7 | 30 | "qtd" | "ytd" | "custom";
export type DashboardV2Compare = "previous" | "year";

/** The reporting window every dashboard page reads: a preset or a chosen date range, and what it is compared with. */
export type DashboardV2WindowState = {
  period: DashboardV2Period;
  /** Chosen range, as YYYY-MM-DD, when period is "custom". */
  from: string | null;
  to: string | null;
  compare: DashboardV2Compare;
};

const eventName = "prizeskout:dashboard-v2-period";
/** The summary service covers at most this many days in one window. */
export const DASHBOARD_V2_MAX_RANGE_DAYS = 90;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const dashboardV2Today = () => isoDay(new Date());

function readWindow(): DashboardV2WindowState {
  if (typeof window === "undefined") return { period: 30, from: null, to: null, compare: "previous" };
  const params = new URL(window.location.href).searchParams;
  const compare: DashboardV2Compare = params.get("compare") === "year" ? "year" : "previous";
  const from = params.get("from"), to = params.get("to");
  if (from && to && DATE.test(from) && DATE.test(to) && from <= to) return { period: "custom", from, to, compare };
  const value = params.get("period");
  const period = value === "7" ? 7 : value === "qtd" ? "qtd" : value === "ytd" ? "ytd" : 30;
  return { period, from: null, to: null, compare };
}

function rangeDays(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

export function dashboardV2PeriodDays(period: DashboardV2Period, now = new Date(), range?: { from: string | null; to: string | null }): number {
  if (typeof period === "number") return period;
  if (period === "custom") {
    const current = range ?? readWindow();
    return current.from && current.to ? Math.min(DASHBOARD_V2_MAX_RANGE_DAYS, Math.max(1, rangeDays(current.from, current.to))) : 30;
  }
  const start = period === "qtd" ? new Date(Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3, 1)) : new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  return Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86_400_000) + 1);
}

/** Query string for the dashboard APIs: days, plus an end date for a chosen range and the comparison. */
export function dashboardV2WindowQuery(state: DashboardV2WindowState): string {
  const params = new URLSearchParams({ days: String(dashboardV2PeriodDays(state.period, new Date(), state)) });
  if (state.period === "custom" && state.to && state.to < dashboardV2Today()) params.set("end", state.to);
  if (state.compare === "year") params.set("compare", "year");
  return params.toString();
}

/** Short words for the window, e.g. "Last 30 days" or "3 Nov – 2 Dec". */
export function dashboardV2WindowLabel(state: DashboardV2WindowState): string {
  if (state.period === "custom" && state.from && state.to) {
    const format = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" });
    return `${format(state.from)} – ${format(state.to)}`;
  }
  return state.period === "qtd" ? "Quarter to date" : state.period === "ytd" ? "Year to date" : `Last ${state.period} days`;
}

function writeWindow(next: DashboardV2WindowState) {
  const url = new URL(window.location.href);
  for (const key of ["period", "from", "to", "compare"]) url.searchParams.delete(key);
  if (next.period === "custom" && next.from && next.to) {
    url.searchParams.set("from", next.from);
    url.searchParams.set("to", next.to);
  } else if (next.period !== 30 && next.period !== "custom") url.searchParams.set("period", String(next.period));
  if (next.compare === "year") url.searchParams.set("compare", "year");
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new CustomEvent(eventName, { detail: readWindow() }));
}

export function setDashboardV2Period(period: Exclude<DashboardV2Period, "custom">): void {
  writeWindow({ ...readWindow(), period, from: null, to: null });
}

/** Chooses a date range. The range is clipped to today and to the longest window the service covers. */
export function setDashboardV2Range(from: string, to: string): void {
  const today = dashboardV2Today();
  let end = to > today ? today : to;
  let start = from > end ? end : from;
  if (rangeDays(start, end) > DASHBOARD_V2_MAX_RANGE_DAYS) {
    const clipped = new Date(`${end}T00:00:00Z`);
    clipped.setUTCDate(clipped.getUTCDate() - (DASHBOARD_V2_MAX_RANGE_DAYS - 1));
    start = isoDay(clipped);
  }
  writeWindow({ ...readWindow(), period: "custom", from: start, to: end });
}

export function setDashboardV2Compare(compare: DashboardV2Compare): void {
  writeWindow({ ...readWindow(), compare });
}

export function useDashboardV2Window(): DashboardV2WindowState {
  const [state, setState] = useState<DashboardV2WindowState>(readWindow);
  useEffect(() => {
    const sync = () => setState(readWindow());
    sync();
    window.addEventListener(eventName, sync);
    window.addEventListener("popstate", sync);
    return () => { window.removeEventListener(eventName, sync); window.removeEventListener("popstate", sync); };
  }, []);
  return state;
}

export function useDashboardV2Period(): DashboardV2Period {
  return useDashboardV2Window().period;
}
