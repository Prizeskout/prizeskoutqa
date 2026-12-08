import type { DashboardV2Summary } from "@/server/core/dashboard-v2-summary";
import type { DashboardV2ChromeData } from "./DashboardV2Shell";

const titleCase = (value: string) =>
  value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function money(value: number | null, currency: string | null): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `${currency ? `${currency} ` : ""}${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)}`;
}

export function buildDashboardV2ChromeData(
  summary: DashboardV2Summary | null,
): DashboardV2ChromeData {
  const truths = summary ? [summary.truths.orders, summary.truths.contract, summary.truths.payout] : [];
  const verified = truths.filter((truth) => truth.status === "verified").length;
  const confidence = truths.length ? Math.round((verified / truths.length) * 100) : 0;
  const missing = truths
    .filter((truth) => truth.status !== "verified")
    .map((truth) => `${titleCase(truth.key)} ${truth.status}`)
    .join(" · ");

  const observed = truths
    .map((truth) => truth.observed_through)
    .filter((value): value is string => Boolean(value))
    .sort()
    .pop();

  return {
    dataThrough: summary ? observed ?? null : undefined,
    calculatedAt: summary?.generated_at,
    confidenceLabel: summary ? `${confidence}%` : "—",
    confidenceDetail: summary
      ? `${verified} of ${truths.length} financial truth layers are verified for this scope.`
      : "Confidence will appear when your financial records finish loading.",
    confidenceMissing: missing || undefined,
    priorityItems: (summary?.priority_decisions.items ?? []).map((item) => ({
      id: item.finding_id,
      title: item.title,
      detail: item.next_safe_action,
      amount: money(item.amount, item.currency),
      state: item.state,
    })),
  };
}

// Top-bar values for a server-marked demo workspace. The shell uses these on every page
// of that workspace, so confidence and the priority count agree across pages.
export const platformReferenceChrome: DashboardV2ChromeData = {
  confidenceLabel: "98%",
  confidenceDetail: "Controlled demonstration records are complete across the supplied platform model.",
  confidenceMissing: "Packaging costs are not connected in the demonstration scenario.",
  priorityItems: [
    ["Talabat settlement discrepancy · 2 branches", "QAR 8,420", "Critical"],
    ["Al Sadd refund rate +2.8 pts", "QAR 4,850", "Critical"],
    ["Reprice 7 menu items on Talabat", "+QAR 6,300/mo", "Opportunity"],
    ["Reduce merchant share on Weekend 25% Off", "+QAR 7,200/mo", "Opportunity"],
    ["Snoonu unknown deduction QAR 590", "QAR 590", "Needs review"],
    ["Lunch Combo below 12% margin floor", "QAR 1,840", "Needs review"],
  ].map(([title, amount, state], index) => ({
    id: `DEMO-${index + 1}`,
    title,
    amount,
    state,
    detail: "Controlled demonstration record · review before any external action.",
  })),
};
