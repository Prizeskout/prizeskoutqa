import { DashboardV2Shell } from "./DashboardV2Shell";
import { ExportButton } from "./DashboardV2Export";
import { useDashboardV2Summary } from "./useDashboardV2Summary";
import { useState, type ReactNode } from "react";
import { buildDashboardV2ChromeData } from "./dashboard-v2-chrome";
import { DashboardV2Sparkline } from "./DashboardV2Sparkline";
import { useDashboardV2Trend } from "./useDashboardV2Trend";
import { dashboardV2WindowLabel, useDashboardV2Window } from "./useDashboardV2Period";
import { MoneyRiver, PairedBars, keepAmountsTogether } from "./PlatformReferenceSections";
import type { DashboardV2Summary } from "@/server/core/dashboard-v2-summary";

const money = (value: number | null | undefined, currency?: string | null) =>
  value == null || !Number.isFinite(value)
    ? "Not calculated"
    : `${currency ? `${currency} ` : ""}${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)}`;
const compact = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "Not calculated"
    : new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(
        value,
      );
const compactMoney = (value: number, currency?: string | null) =>
  `${currency ? `${currency} ` : ""}${compact(value)}`;
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" });
const titleCase = (value: string) =>
  value === "unassigned"
    ? "Unassigned channel"
    : value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function DashboardV2Overview() {
  const load = useDashboardV2Summary();
  const summary = load.summary;
  const conclusion = summary?.conclusion ?? {
    title:
      load.phase === "loading"
        ? "Loading your financial records..."
        : "Financial information is not available.",
    detail: load.message ?? "Please sign in again to view this account.",
    next_action: "Sign in again and reload the dashboard.",
  };
  const bridge = summary?.metrics.profit_bridge ?? [];
  const bridgeMaximum = Math.max(1, ...bridge.map((row) => row.amount ?? 0));
  const bridgeByKey = new Map<string, (typeof bridge)[number]>(bridge.map((row) => [row.key, row]));
  const contributionAmount = bridgeByKey.get("contribution")?.amount ?? 0;
  const productCostAmount = bridgeByKey.get("product_cost")?.amount ?? 0;
  const reductionAmount = bridgeByKey.get("gross_to_net")?.amount ?? 0;
  const bridgeLayout = [
    {
      key: "gross_sales",
      label: "Gross sales",
      kind: "total",
      amount: bridgeByKey.get("gross_sales")?.amount,
      bottom: 0,
    },
    {
      key: "commission",
      label: "Commission",
      kind: bridgeByKey.has("commission") ? "deduction" : "unavailable",
      amount: bridgeByKey.get("commission")?.amount ?? null,
      bottom: contributionAmount + productCostAmount + reductionAmount,
    },
    {
      key: "promotions",
      label: "Promotions",
      kind: bridgeByKey.has("promotions") ? "deduction" : "unavailable",
      amount: bridgeByKey.get("promotions")?.amount ?? null,
      bottom: contributionAmount + productCostAmount + reductionAmount,
    },
    {
      key: "gross_to_net",
      label: bridgeByKey.has("platform_fees") ? "Platform fees" : "Recorded reductions",
      kind: "deduction",
      amount: bridgeByKey.get("platform_fees")?.amount ?? bridgeByKey.get("gross_to_net")?.amount,
      bottom: contributionAmount + productCostAmount,
    },
    {
      key: "refunds",
      label: "Refunds",
      kind: bridgeByKey.has("refunds") ? "deduction" : "unavailable",
      amount: bridgeByKey.get("refunds")?.amount ?? null,
      bottom: contributionAmount + productCostAmount,
    },
    {
      key: "product_cost",
      label: "COGS",
      kind: "cost",
      amount: bridgeByKey.get("product_cost")?.amount,
      bottom: contributionAmount,
    },
    {
      key: "adjustments",
      label: "Adjustments",
      kind: bridgeByKey.has("adjustments") ? "deduction" : "unavailable",
      amount: bridgeByKey.get("adjustments")?.amount ?? null,
      bottom: contributionAmount,
    },
    {
      key: "contribution",
      label: "True contribution",
      kind: "result",
      amount: bridgeByKey.get("contribution")?.amount,
      bottom: 0,
    },
  ];
  const periodWindow = useDashboardV2Window();
  const trend = useDashboardV2Trend(summary ?? null);
  const trendDays = trend.points.map((point) => point.day);
  const trendLine = (pick: (point: (typeof trend.points)[number]) => number, label: string, format: (value: number) => string) =>
    trend.state === "ready" ? (
      <DashboardV2Sparkline values={trend.points.map(pick)} days={trendDays} label={label} format={format} />
    ) : null;
  const river = riverBars(bridge, summary?.metrics.currency);
  const [bridgeView, setBridgeView] = useState<"Flow" | "Bars">("Flow");
  const [channelView, setChannelView] = useState<"Compare" | "Table">("Compare");
  const channels = summary?.metrics.by_channel ?? [];
  const channelPairs = channels.map((row) => [
    titleCase(row.channel),
    money(row.revenue, summary?.metrics.currency),
    money(row.contribution, summary?.metrics.currency),
    row.margin_pct == null ? "Not calculated" : `${row.margin_pct.toFixed(1)}%`,
  ]);
  const truthRows = summary ? [summary.truths.orders, summary.truths.contract, summary.truths.payout] : [];
  const verifiedTruths = truthRows.filter((truth) => truth.status === "verified").length;
  const confidencePct = truthRows.length
    ? Math.round((verifiedTruths / truthRows.length) * 100)
    : 0;
  const missingTruths = truthRows
    .filter((truth) => truth.status !== "verified")
    .map((truth) => `${titleCase(truth.key)} ${truth.status}`)
    .join(" · ");
  const contributionMovement = summary?.comparison.movements.find(
    (movement) => movement.key === "contribution",
  );
  // A column shows only when some branch has a recorded value. The payout variance is a
  // batch-level figure, so it is never repeated against individual branches.
  const branchRows = summary?.metrics.branch_performance.rows ?? [];
  const branchHasRevenue = branchRows.some((row) => Number(row.revenue) > 0);
  const branchHasOrders = branchRows.some((row) => Number(row.orders) > 0);
  const chromeData = {
    dataThrough: buildDashboardV2ChromeData(summary).dataThrough,
    calculatedAt: summary?.generated_at,
    confidenceLabel: summary ? `${confidencePct}%` : "—",
    confidenceDetail: summary
      ? `${verifiedTruths} of ${truthRows.length} required record types are ready.`
      : "Confidence will appear when your financial records finish loading.",
    confidenceMissing: missingTruths || undefined,
    priorityItems: (summary?.priority_decisions.items ?? []).map((item) => ({
      id: item.finding_id,
      title: item.title,
      detail: item.next_safe_action,
      amount: item.amount == null ? null : money(item.amount, item.currency),
      state: item.state,
    })),
  };

  return (
    <DashboardV2Shell chromeData={chromeData}>
      <div className="ps-v2-page-heading">
        <div>
          <p className="ps-v2-eyebrow">
            {dashboardV2WindowLabel(periodWindow)} · compared with{" "}
            {periodWindow.compare === "year" ? "the same period last year" : "the previous period"}
          </p>
          <h1>
            {keepAmountsTogether(summary?.comparison.summary ?? conclusion.title)}{" "}
            <span className="ps-v2-muted">{keepAmountsTogether(conclusion.detail)}</span>
          </h1>
        </div>
        <ExportButton
          filename="prizeskout-overview"
          sections={() => [
            {
              title: "Profit bridge",
              header: ["Line", `Amount${summary?.metrics.currency ? ` (${summary.metrics.currency})` : ""}`],
              rows: bridge.map((row) => [row.label, row.amount]),
            },
            {
              title: "Channel profitability",
              header: ["Channel", "Revenue", "Contribution", "Margin %"],
              rows: channels.map((row) => [titleCase(row.channel), row.revenue, row.contribution, row.margin_pct]),
            },
            {
              title: "Branch performance",
              header: ["Branch", "Contribution", "Margin %", ...(branchHasRevenue ? ["Revenue"] : []), ...(branchHasOrders ? ["Orders"] : [])],
              rows: branchRows.map((row) => [
                titleCase(row.branch),
                row.contribution,
                row.margin_pct,
                ...(branchHasRevenue ? [row.revenue] : []),
                ...(branchHasOrders ? [row.orders] : []),
              ]),
            },
            {
              title: "Priority decisions",
              header: ["Decision", "Amount", "State", "Finding"],
              rows: (summary?.priority_decisions.items ?? []).map((item) => [item.title, item.amount, item.state.replaceAll("_", " "), item.finding_id]),
            },
          ]}
        />
      </div>

      <section className="ps-v2-hero" aria-labelledby="v2-hero-title">
        <div className="ps-v2-hero-main">
          <div className="ps-v2-hero-kicker">
            <span className="ps-v2-label">True contribution profit</span>
            <span>After recorded platform fees and product costs</span>
          </div>
          <h2 id="v2-hero-title" className="ps-v2-dominant-metric">
            {money(summary?.metrics.true_contribution, summary?.metrics.currency)}
          </h2>
          <div className="ps-v2-hero-comparison">
            <b>
              {contributionMovement?.change_pct == null
                ? "Comparison unavailable"
                : `${contributionMovement.change_pct >= 0 ? "↑" : "↓"} ${Math.abs(contributionMovement.change_pct).toFixed(1)}%`}
            </b>
            <span>
              {contributionMovement
                ? `vs ${money(contributionMovement.previous, summary?.metrics.currency)} previous period · ${contributionMovement.change >= 0 ? "+" : "−"}${money(Math.abs(contributionMovement.change), summary?.metrics.currency)}`
                : (summary?.metrics.blockers[0] ?? "Waiting for enough information to compare.")}
            </span>
          </div>
          {contributionMovement ? (
            <PeriodBars
              current={contributionMovement.current}
              previous={contributionMovement.previous}
              currency={summary?.metrics.currency}
              evidence={summary?.latest_finding ? `Evidence ${summary.latest_finding.id}` : "Evidence-backed summary"}
            />
          ) : (
            <div className="ps-v2-hero-legend">
              <code>
                {summary?.latest_finding
                  ? `Evidence ${summary.latest_finding.id}`
                  : "Evidence-backed summary"}
              </code>
            </div>
          )}
        </div>
        <div className="ps-v2-metric-grid" aria-label="Financial summary">
          <div>
            <span>Gross sales</span>
            <strong>{money(summary?.metrics.gross_sales, summary?.metrics.currency)}</strong>
            {trendLine((point) => point.gross_sales, "Gross sales", (value) => money(value, summary?.metrics.currency))}
            <small>{money(summary?.metrics.orders)} orders evidenced</small>
          </div>
          <div>
            <span>Net revenue</span>
            <strong>{money(summary?.metrics.net_revenue, summary?.metrics.currency)}</strong>
            {trendLine((point) => point.net_revenue, "Net revenue", (value) => money(value, summary?.metrics.currency))}
            <small>After recorded reductions</small>
          </div>
          <div>
            <span>Contribution margin</span>
            <strong>
              {summary?.metrics.contribution_margin_pct == null
                ? "Not calculated"
                : `${summary.metrics.contribution_margin_pct.toFixed(1)}%`}
            </strong>
            {summary?.metrics.cost_coverage.complete &&
              trendLine(
                (point) => (point.net_revenue ? (point.contribution / point.net_revenue) * 100 : 0),
                "Contribution margin",
                (value) => `${value.toFixed(1)}%`,
              )}
            <small>Shown when all required costs are available</small>
          </div>
          <div data-tone="risk">
            <span>Margin at risk</span>
            <strong>Not calculated</strong>
            <small>No unsupported leakage total</small>
          </div>
          <div>
            <span>Settlement variance</span>
            <strong>
              {money(summary?.metrics.settlement_variance, summary?.metrics.currency)}
            </strong>
            <small>{summary?.reconciliation.label ?? "Finding not loaded"}</small>
          </div>
          <div data-tone="brand">
            <span>Recoverable margin</span>
            <strong>{money(summary?.metrics.recoverable_margin, summary?.metrics.currency)}</strong>
            <small>Only with attributable evidence</small>
          </div>
        </div>
      </section>

      <section className="ps-v2-signal-strip" aria-label="Operational signals">
        <div>
          <span className="ps-v2-label">Operational signals</span>
        </div>
        <div>
          <span className="ps-v2-signal-dot" />
          <span>
            <strong>Order Automation</strong>
            <small>Unavailable until Order Guard is provisioned</small>
          </span>
          <b>→</b>
        </div>
        <div>
          <span className="ps-v2-signal-dot" data-tone="warning" />
          <span>
            <strong>Promotion Health</strong>
            <small>Campaign evidence not loaded</small>
          </span>
          <b>→</b>
        </div>
      </section>

      <div className="ps-v2-dashboard-row ps-v2-dashboard-row-primary">
        <section className="ps-v2-card ps-v2-profit-bridge" aria-labelledby="v2-bridge-title">
          <Header
            title="Profit bridge"
            subtitle={`Where ${money(summary?.metrics.gross_sales, summary?.metrics.currency)} of evidenced gross sales goes before it becomes contribution`}
            aside={
              <span className="ps-v2-bridge-aside">
                {(!river || bridgeView === "Bars") && (
                  <span className="ps-v2-bridge-legend">
                    <i />
                    Platform <i />
                    Operational <i />
                    COGS
                  </span>
                )}
                {river && (
                  <span className="ps-platform-viewbar" role="group" aria-label="Profit bridge view">
                    {(["Flow", "Bars"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={bridgeView === option}
                        onClick={() => setBridgeView(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </span>
                )}
              </span>
            }
          />
          {river && bridgeView === "Flow" ? (
            <MoneyRiver bars={river} height={260} />
          ) : (
          <div
            className="ps-v2-bridge-chart"
            role="img"
            aria-label="Financial bridge from gross sales to true contribution"
          >
            {bridgeLayout.map((row) => (
              <div className="ps-v2-bridge-step" data-kind={row.kind} key={row.key}>
                <strong>
                  {row.amount == null
                    ? "—"
                    : `${row.kind === "deduction" || row.kind === "cost" ? "−" : ""}${compact(row.amount)}`}
                </strong>
                <div className="ps-v2-bridge-track">
                  <span
                    style={{
                      height:
                        row.amount == null
                          ? "2px"
                          : `${Math.max(3, (Math.abs(row.amount) / bridgeMaximum) * 100)}%`,
                      bottom: `${Math.max(0, (row.bottom / bridgeMaximum) * 100)}%`,
                    }}
                  />
                </div>
                <span>{row.label}</span>
              </div>
            ))}
          </div>
          )}
          <div className="ps-v2-bridge-note">
            <div>
              <strong>
                {summary?.metrics.cost_coverage.complete
                  ? "Contribution is evidence-complete."
                  : "Contribution is intentionally withheld."}
              </strong>
              <span>Unavailable deduction categories remain blank rather than inferred.</span>
            </div>
            <b>{money(summary?.metrics.true_contribution, summary?.metrics.currency)}</b>
          </div>
        </section>
        <section className="ps-v2-change-card" aria-labelledby="v2-change-title">
          <div>
            <span className="ps-v2-change-mark" />
            <h2 id="v2-change-title">What changed?</h2>
          </div>
          <p>
            {summary?.comparison?.summary ??
              "Waiting for enough information to compare with the previous period."}
          </p>
          {summary?.comparison?.state === "available" && summary.comparison.previous_period_start && (
            <small className="ps-v2-change-window">
              Compared with {shortDate(summary.comparison.previous_period_start)} –{" "}
              {shortDate(summary.comparison.previous_period_end)}
            </small>
          )}
          {summary?.comparison?.movements.map((movement, index) => {
            const scale = Math.max(Math.abs(movement.current ?? 0), Math.abs(movement.previous ?? 0)) || 1;
            const format = (value: number | null | undefined) =>
              value == null
                ? "Not recorded"
                : movement.unit === "points"
                  ? `${value.toFixed(1)}%`
                  : compactMoney(value, movement.unit === "money" ? summary.metrics.currency : null);
            return (
              <div className="ps-v2-change-driver" key={movement.key}>
                <span>{index + 1}</span>
                <div>
                  <strong>{movement.label}</strong>
                  <small>
                    {movement.change >= 0 ? "+" : "−"}
                    {movement.unit === "points"
                      ? `${Math.abs(movement.change).toFixed(1)} pts`
                      : money(
                          Math.abs(movement.change),
                          movement.unit === "money" ? summary.metrics.currency : null,
                        )}{" "}
                    ·{" "}
                    {movement.change_pct == null
                      ? "measured difference"
                      : `${Math.abs(movement.change_pct).toFixed(1)}% vs previous`}
                  </small>
                  {movement.current != null && movement.previous != null && (
                    <dl className="ps-v2-change-compare" data-direction={movement.change >= 0 ? "up" : "down"}>
                      <div>
                        <dt>Previous</dt>
                        <dd>
                          <span><i style={{ width: `${(Math.abs(movement.previous) / scale) * 100}%` }} /></span>
                          <b>{format(movement.previous)}</b>
                        </dd>
                      </div>
                      <div>
                        <dt>Current</dt>
                        <dd>
                          <span><i style={{ width: `${(Math.abs(movement.current) / scale) * 100}%` }} /></span>
                          <b>{format(movement.current)}</b>
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>
            );
          })}
          {!!summary?.comparison?.blockers.length && (
            <small className="ps-v2-change-boundary">
              Evidence boundary: {summary.comparison.blockers[0]} No cause is inferred.
            </small>
          )}
        </section>
      </div>

      <section className="ps-v2-card ps-v2-channel-card" aria-labelledby="v2-channel-title">
        <Header
          title="Channel profitability"
          subtitle="Revenue is not profit. Contribution is shown only when cost evidence is complete."
          aside={
            <span className="ps-v2-bridge-aside">
            {channels.length > 0 && (
              <span className="ps-platform-viewbar" role="group" aria-label="Channel profitability view">
                {(["Compare", "Table"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={channelView === option}
                    onClick={() => setChannelView(option)}
                  >
                    {option}
                  </button>
                ))}
              </span>
            )}
            <div className="ps-v2-period">
              <button disabled>Revenue</button>
              <button disabled className="active">
                Profit
              </button>
              <button disabled>Margin</button>
              <button disabled>Leakage</button>
              <button disabled>Variance</button>
            </div>
            </span>
          }
        />
        {channels.length ? (
          <>
            {channelView === "Compare" ? (
            <PairedBars
              rows={channelPairs}
              label={0}
              a={1}
              b={2}
              aLabel="Revenue"
              bLabel="Contribution"
              extra={{ index: 3, label: "Margin" }}
              parse={parseMoney}
            />
            ) : (
            <div className="ps-v2-table-wrap">
              <table className="ps-v2-channel-table">
                <caption className="ps-v2-sr-only">Channel profitability</caption>
                <thead>
                  <tr>
                    <th>Channel · revenue vs profit</th>
                    <th>Revenue</th>
                    <th>Orders</th>
                    <th>AOV</th>
                    <th>Eff. commission</th>
                    <th>Promo cost</th>
                    <th>COGS</th>
                    <th>Contribution</th>
                    <th>Margin</th>
                    <th>Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((row) => (
                    <tr key={row.channel}>
                      <th scope="row">
                        <span className="ps-v2-channel-mark">
                          {titleCase(row.channel).charAt(0)}
                        </span>
                        <span className="ps-v2-channel-name">
                          {titleCase(row.channel)}
                          <i />
                          <i />
                        </span>
                      </th>
                      <td>{money(row.revenue, summary?.metrics.currency)}</td>
                      <td>{money(row.orders)}</td>
                      <td>{money(row.orders ? row.revenue / row.orders : null)}</td>
                      <td>
                        {row.revenue && row.fees != null
                          ? `${((row.fees / row.revenue) * 100).toFixed(1)}%`
                          : "—"}
                      </td>
                      <td>{money(row.discounts)}</td>
                      <td>{money(row.product_cost)}</td>
                      <td>
                        <strong>{money(row.contribution)}</strong>
                      </td>
                      <td>
                        <strong>
                          {row.margin_pct == null
                            ? "Not calculated"
                            : `${row.margin_pct.toFixed(1)}%`}
                        </strong>
                      </td>
                      <td>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
            <footer className="ps-v2-channel-footer">
              <span>
                <i />
                Share of revenue
              </span>
              <span>
                <i />
                Share of contribution
              </span>
              <small>
                Channel variance remains unavailable without channel-allocated payout evidence.
              </small>
            </footer>
          </>
        ) : (
          <p className="ps-v2-empty-copy">No evidenced channel rows are available.</p>
        )}
      </section>

      <div id="margin-leakage" className="ps-v2-dashboard-row">
        <section
          className="ps-v2-card ps-v2-reconciliation-card"
          data-state={summary?.reconciliation.state ?? "unavailable"}
        >
          <SettlementLedger reconciliation={summary?.reconciliation} />
        </section>
        <section className="ps-v2-card ps-v2-priority-card ps-v2-leakage-card">
          <Header
            title="Margin leakage"
            subtitle="The most important issues to review"
            aside={<a className="ps-v2-action" href="/dashboard/priority-centre">All issues →</a>}
          />
          {summary?.priority_decisions?.items.length ? (
            <ol className="ps-v2-priority-list">
              {summary.priority_decisions.items.map((item) => (
                <li key={item.id}>
                  <span className="ps-v2-priority-rank">{item.rank}</span>
                  <div className="ps-v2-priority-body">
                    <div className="ps-v2-priority-title-row">
                      <div>
                        <small>{item.state.replaceAll("_", " ")}</small>
                        <strong>{item.title}</strong>
                        <span>{item.reference ?? "Recorded issue"}</span>
                      </div>
                      {item.amount != null && <strong>{money(item.amount, item.currency)}</strong>}
                    </div>
                    <p>{item.next_safe_action}</p>
                    <div className="ps-v2-priority-controls">
                      <span>{item.evidence_strength ?? "strength not recorded"} evidence</span>
                      <a href="/dashboard/priority-centre">
                        View evidence
                      </a>
                      <a href="/dashboard/priority-centre">
                        Investigate
                      </a>
                    </div>
                    <div className="ps-v2-priority-meta">
                      <span>Evidence {item.finding_id}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="ps-v2-empty-copy">No margin issues are ready to review.</p>
          )}
        </section>
      </div>

      <section id="branch-performance" className="ps-v2-branch-card">
        <div className="ps-v2-branch-main">
          <Header
            title="Branch performance"
            subtitle={
              summary?.metrics.branch_performance.ranked
                ? `${summary.metrics.branch_performance.rows.length} evidenced branches · ranked by contribution margin`
                : "Ranking withheld until identity and cost coverage are complete"
            }
            aside={
              <span
                className="ps-v2-coverage-badge"
                data-complete={summary?.metrics.branch_performance.ranked ?? false}
              >
                {summary?.metrics.branch_performance.ranked ? "All branches →" : "Ranking blocked"}
              </span>
            }
          />
          {summary?.metrics.branch_performance.rows.length ? (
            <div className="ps-v2-table-wrap ps-v2-branch-table-wrap">
              <table className="ps-v2-channel-table ps-v2-branch-table" data-cols={3 + Number(branchHasRevenue) + Number(branchHasOrders)}>
                <caption className="ps-v2-sr-only">Branch performance</caption>
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th>Contribution</th>
                    <th>Margin</th>
                    {branchHasRevenue && <th>Revenue</th>}
                    {branchHasOrders && <th>Orders</th>}
                  </tr>
                </thead>
                <tbody>
                  {summary.metrics.branch_performance.rows.map((row) => (
                    <tr key={row.branch}>
                      <th scope="row">
                        <span className="ps-v2-branch-dot" />
                        {titleCase(row.branch)}
                      </th>
                      <td>
                        <strong>{money(row.contribution, summary.metrics.currency)}</strong>
                      </td>
                      <td>
                        <span className="ps-v2-margin-cell">
                          <i
                            style={{
                              width:
                                row.margin_pct == null
                                  ? "0%"
                                  : `${Math.max(0, Math.min(100, row.margin_pct))}%`,
                            }}
                          />
                          <strong>
                            {row.margin_pct == null
                              ? "Not calculated"
                              : `${row.margin_pct.toFixed(1)}%`}
                          </strong>
                        </span>
                      </td>
                      {branchHasRevenue && <td>{money(row.revenue, summary.metrics.currency)}</td>}
                      {branchHasOrders && <td>{money(row.orders)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ps-v2-empty-copy">No identified branch evidence is available.</p>
          )}
        </div>
        <aside className="ps-v2-branch-attention">
          <span>Requires attention</span>
          <h2>
            {summary?.metrics.branch_performance.ranked
              ? "Review the lowest-margin evidenced branch"
              : "Branch comparison is not decision-ready"}
          </h2>
          <p>
            {summary?.metrics.branch_performance.blockers[0] ??
              "The current evidence does not support a branch-level intervention."}
          </p>
          <dl>
            <div>
              <dt>Settlement variance</dt>
              <dd>{money(summary?.reconciliation.variance, summary?.reconciliation.currency)}</dd>
            </div>
            <div>
              <dt>Evidence</dt>
              <dd>
                {summary?.reconciliation.finding_id
                  ? `Finding ${summary.reconciliation.finding_id}`
                  : "Not available"}
              </dd>
            </div>
          </dl>
          <div className="ps-v2-branch-actions">
            <a href="/dashboard/priority-centre">
              Investigate branch
            </a>
            <a href="/dashboard/priority-centre">
              Assign
            </a>
          </div>
        </aside>
      </section>
      <footer className="ps-v2-dashboard-footer">
        <span>
          True profit uses only costs and fees that PrizeSkout can match to your sales. Unmatched
          differences stay separate.
        </span>
        <span>{conclusion.next_action}</span>
      </footer>
    </DashboardV2Shell>
  );
}

type Reconciliation = DashboardV2Summary["reconciliation"];

/** True contribution this period against the previous period, both taken from
 *  the summary's own comparison. Replaces a decorative daily line that was not
 *  drawn from data: no daily series exists, so none is drawn. */
function PeriodBars({
  current,
  previous,
  currency,
  evidence,
}: {
  current: number;
  previous: number;
  currency?: string | null;
  evidence: string;
}) {
  const max = Math.max(1, Math.abs(current), Math.abs(previous));
  const rows = [
    { key: "current", label: "This period", value: current },
    { key: "previous", label: "Previous period", value: previous },
  ];
  return (
    <div className="ps-v2-period-bars">
      {rows.map((row) => (
        <div key={row.key} className="ps-v2-period-bar" data-k={row.key}>
          <span>{row.label}</span>
          <i>
            <b style={{ width: `${Math.max(0, (row.value / max) * 100)}%` }} />
          </i>
          <strong>{money(row.value, currency)}</strong>
        </div>
      ))}
      <code>{evidence}</code>
    </div>
  );
}
type BridgeRow = DashboardV2Summary["metrics"]["profit_bridge"][number];

/** Reads a formatted money string back to a number; "Not calculated" stays NaN. */
function parseMoney(value: string) {
  const digits = value.replace(/−/g, "-").replace(/[^0-9.-]/g, "");
  return digits ? Number(digits) : Number.NaN;
}

/** Flow from gross sales into each recorded deduction, cost and contribution.
 *  Uses the bridge rows in their own order. Returns null unless every part is
 *  recorded and the parts add up to gross sales, so the flow never shows an
 *  inferred or missing amount. */
function riverBars(bridge: ReadonlyArray<BridgeRow>, currency?: string | null) {
  const gross = bridge.find((row) => row.key === "gross_sales")?.amount;
  const detailed = bridge.some((row) => DETAILED_DEDUCTIONS.has(row.key));
  const parts = bridge.filter(
    (row) => row.key !== "gross_sales" && !(detailed && row.key === "gross_to_net"),
  );
  if (gross == null || !(gross > 0) || !parts.length) return null;
  if (parts.some((row) => row.amount == null || row.amount < 0)) return null;
  if (!parts.some((row) => row.key === "contribution")) return null;
  const sum = parts.reduce((total, row) => total + (row.amount ?? 0), 0);
  if (Math.abs(sum - gross) > gross * 0.005) return null;
  const fmt = (value: number) =>
    new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
  const ccy = currency ? `${currency} ` : "";
  let offset = 100;
  type Bar = readonly [string, number, number, string, string, number?];
  const bars: Bar[] = [["Gross sales", 0, 100, "var(--cb-c3)", `${ccy}${fmt(gross)}`, 600]];
  for (const row of parts) {
    const amount = row.amount ?? 0;
    const width = (amount / gross) * 100;
    offset -= width;
    const result = row.key === "contribution";
    const label = row.key === "gross_to_net" ? "Recorded reductions" : row.label;
    const color = result ? "var(--cb-up)" : row.kind === "cost" ? "var(--cb-warn)" : "var(--cb-down)";
    bars.push(
      result
        ? [label, Math.max(0, offset), width, color, `${ccy}${fmt(amount)}`, 600]
        : [label, Math.max(0, offset), width, color, `−${fmt(amount)}`],
    );
  }
  return bars;
}

const DETAILED_DEDUCTIONS = new Set(["commission", "promotions", "platform_fees", "refunds", "adjustments"]);

/** Splits "Commission QAR 1,320 · promo deductions QAR 640 · …" into lines.
 *  Returns null unless every segment parses, so free text is never mangled. */
function parseBreakdown(text: string | null | undefined) {
  if (!text) return null;
  const parts = text.replace(/\.\s*$/, "").split(/\s+·\s+/);
  if (parts.length < 2) return null;
  const rows = parts.map((part) => {
    const m = part.match(/^(.+?)\s+([A-Z]{3})\s+(-?[\d,]+(?:\.\d+)?)$/);
    return m ? { label: m[1].charAt(0).toUpperCase() + m[1].slice(1), amount: Number(m[3].replace(/,/g, "")) } : null;
  });
  return rows.every(Boolean) ? (rows as { label: string; amount: number }[]) : null;
}

function SettlementLedger({ reconciliation: r }: { reconciliation?: Reconciliation }) {
  const currency = r?.currency ?? null;
  const breakdown = parseBreakdown(r?.explanation);
  const status =
    r?.allocation_scope === "order"
      ? "Order allocated"
      : r?.allocation_scope === "batch"
        ? "Under review"
        : "Evidence required";
  const amount = (v: number | null | undefined) => money(v);
  return (
    <>
      <header className="ps-v2-ledger-head">
        <div>
          <h2>Settlement reconciliation</h2>
          <p>{r?.label ?? "Finding not loaded"}</p>
        </div>
        <dl>
          <div>
            <dt>Statement</dt>
            <dd>{r?.settlement_reference ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Finding</dt>
            <dd>{r?.finding_id ?? "None"}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd data-status={r?.allocation_scope ?? "unknown"}>{status}</dd>
          </div>
        </dl>
      </header>
      <table className="ps-v2-ledger">
        <caption>Amounts in {currency ?? "statement currency"}</caption>
        <tbody>
          <tr>
            <th scope="row">
              Expected payout <small>PrizeSkout model</small>
            </th>
            <td>{amount(r?.expected_amount)}</td>
          </tr>
          <tr>
            <th scope="row">
              Paid <small>Platform statement</small>
            </th>
            <td>{amount(r?.reported_amount)}</td>
          </tr>
          <tr className="ps-v2-ledger-total">
            <th scope="row">Variance</th>
            <td data-negative={(r?.variance ?? 0) < 0 || undefined}>{amount(r?.variance)}</td>
          </tr>
        </tbody>
        {breakdown ? (
          <tbody className="ps-v2-ledger-breakdown">
            <tr>
              <th scope="rowgroup" colSpan={2}>
                Breakdown recorded on the finding
              </th>
            </tr>
            {breakdown.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>{amount(row.amount)}</td>
              </tr>
            ))}
          </tbody>
        ) : null}
      </table>
      {!breakdown && r?.explanation ? <p className="ps-v2-ledger-note">{r.explanation}</p> : null}
      {r?.state === "unallocated" && (
        <p className="ps-v2-ledger-note">
          <strong>Not allocated to an order.</strong> This difference cannot become a claim without
          order-level evidence.
        </p>
      )}
    </>
  );
}

function Header({
  title,
  subtitle,
  aside,
}: {
  title: string;
  subtitle: string;
  aside?: ReactNode;
}) {
  return (
    <div className="ps-v2-section-heading">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {aside}
    </div>
  );
}
