import { useEffect, useState } from "react";
import type { DashboardV2Summary } from "@/server/core/dashboard-v2-summary";
import { useMerchantCredentials } from "@/lib/merchant-session";

export type DashboardV2TrendPoint = {
  day: string;
  gross_sales: number;
  net_revenue: number;
  orders: number;
  contribution: number;
};

export type DashboardV2Trend = {
  /** Only "ready" points are shown. */
  state: "loading" | "ready" | "withheld";
  currency: string | null;
  points: DashboardV2TrendPoint[];
};

type TrendsResponse = {
  ok?: boolean;
  currency?: string | null;
  points?: Array<{ bucket: string; start: string; gross_sales: number; net_revenue: number; contribution: number; orders: number }>;
};

/**
 * Day-by-day sales for the selected window, from the same retained order records as the
 * period totals. The series is withheld unless the summary has verified order evidence in
 * one currency and the daily records are in that same currency, so it can never show a
 * line the period figures would not back.
 */
export function useDashboardV2Trend(summary: DashboardV2Summary | null): DashboardV2Trend {
  const { credentials, resolving } = useMerchantCredentials();
  const [trend, setTrend] = useState<DashboardV2Trend>({ state: "loading", currency: null, points: [] });
  const verified = summary?.truths.orders.status === "verified";
  const currency = summary?.metrics.currency ?? null;
  const start = summary?.scope.period_start ?? null;
  const end = summary?.scope.period_end ?? null;

  useEffect(() => {
    if (resolving) return;
    if (!summary) {
      setTrend({ state: "loading", currency: null, points: [] });
      return;
    }
    if (!verified || !currency || !start || !end || !credentials.merchant_id || !credentials.access_code) {
      setTrend({ state: "withheld", currency, points: [] });
      return;
    }
    const controller = new AbortController();
    void fetch("/api/channels/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      cache: "no-store",
      body: JSON.stringify({
        merchant_id: credentials.merchant_id,
        access_code: credentials.access_code,
        platform: "profitability_trends",
        granularity: "day",
        dimension: "all",
        key: "",
      }),
    })
      .then(async (response) => (response.ok ? ((await response.json()) as TrendsResponse) : null))
      .then((body) => {
        const firstDay = start.slice(0, 10), lastDay = end.slice(0, 10);
        const points = (body?.points ?? [])
          .filter((point) => point.bucket >= firstDay && point.bucket <= lastDay)
          .map((point) => ({
            day: point.bucket,
            gross_sales: point.gross_sales,
            net_revenue: point.net_revenue,
            orders: point.orders,
            contribution: point.contribution,
          }));
        const sameCurrency = !body?.currency || body.currency.toUpperCase() === currency.toUpperCase();
        const enough = points.filter((point) => point.orders > 0).length >= 2;
        // The days must add up to the period figures they sit under; otherwise the line
        // describes different records (for example a demonstration summary) and is withheld.
        const adds = (daily: number, total: number | null | undefined) =>
          total != null && Number.isFinite(total) && Math.abs(daily - total) <= Math.max(1, Math.abs(total) * 0.01);
        const sum = (pick: (point: DashboardV2TrendPoint) => number) => points.reduce((total, point) => total + pick(point), 0);
        const consistent =
          adds(sum((point) => point.gross_sales), summary.metrics.gross_sales) &&
          adds(sum((point) => point.net_revenue), summary.metrics.net_revenue) &&
          adds(sum((point) => point.orders), summary.metrics.orders);
        setTrend(body?.ok && sameCurrency && enough && consistent ? { state: "ready", currency, points } : { state: "withheld", currency, points: [] });
      })
      .catch(() => {
        if (!controller.signal.aborted) setTrend({ state: "withheld", currency, points: [] });
      });
    return () => controller.abort();
  }, [credentials.access_code, credentials.merchant_id, currency, end, resolving, start, summary, verified]);

  return trend;
}
