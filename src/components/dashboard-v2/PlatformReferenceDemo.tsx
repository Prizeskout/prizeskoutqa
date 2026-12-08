import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search, Sparkles, X } from "lucide-react";
import type {
  DashboardV2PlatformDemoPayload,
  DashboardV2PlatformDemoScreen,
} from "@/server/core/dashboard-v2-platform-demo";
import "./platform-reference-demo.css";
import { ExportButton, type ExportSection } from "./DashboardV2Export";
import {
  CardGrid,
  DecisionBoard,
  IntegrationHub,
  MemberList,
  MoneyRiver,
  OrderList,
  PairedBars,
  keepAmountsTogether,
  PayoutSteps,
  PermissionMatrix,
  Timeline,
  type BoardFields,
  type CardFields,
} from "./PlatformReferenceSections";

export { platformReferenceChrome } from "./dashboard-v2-chrome";

type TablePanel = {
  id: string;
  type: "table";
  title: string;
  sub: string;
  col: string;
  cols: ReadonlyArray<readonly [string, string, string?, number?]>;
  rows: ReadonlyArray<ReadonlyArray<string>>;
  filter?: number;
  action?: string;
  foot?: string;
};
type BarsPanel = {
  id: string;
  type: "bars";
  title: string;
  sub: string;
  col: string;
  bars: ReadonlyArray<readonly [string, number, number, string, string, number?]>;
};
type FeedPanel = {
  id: string;
  type: "feed";
  title: string;
  sub: string;
  col: string;
  feed: ReadonlyArray<readonly [string, string, string, string, number?]>;
};
type TogglePanel = {
  id: string;
  type: "toggles";
  title: string;
  sub: string;
  col: string;
  toggles: ReadonlyArray<readonly [string, string, number, string]>;
};
type DemoPanel = TablePanel | BarsPanel | FeedPanel | TogglePanel;
type ScreenData = {
  kicker: string;
  title: string;
  sub: string;
  cta: string;
  q: string;
  kpis: ReadonlyArray<readonly [string, string, string, string]>;
  panels: ReadonlyArray<DemoPanel>;
};

const POSITIVE = new Set([
  "Matched", "Connected", "Healthy", "Active", "Resolved", "Star", "Approved",
  "Success", "Live", "Delivered", "On", "Done", "Accepted", "Sent", "✓", "Opportunity",
]);
const NEGATIVE = new Set([
  "Action required", "Critical", "Loss maker", "Failed", "Margin trap", "Blocked",
  "Attention", "Revoked", "Loss",
]);
const WARNING = new Set([
  "Under review", "Pilot", "Needs review", "Pending", "Volume driver", "Paused",
  "Invited", "Degraded", "Watch", "Held", "Awaiting approval", "Scheduled",
]);
const BRAND = new Set(["Pricing opportunity", "Planned", "Recommended", "Info"]);

function tone(value: string) {
  if (POSITIVE.has(value)) return "positive";
  if (NEGATIVE.has(value)) return "negative";
  if (WARNING.has(value)) return "warning";
  if (BRAND.has(value)) return "brand";
  return "neutral";
}

function sortable(value: string) {
  const match = value.replaceAll(",", "").replace("−", "-").match(/-?\d+(\.\d+)?/);
  if (!match) return value.toLowerCase();
  let number = Number(match[0]);
  if (/K\b/.test(value)) number *= 1_000;
  if (/M\b/.test(value)) number *= 1_000_000;
  return number;
}

/* Alternative views per table panel, adapted from 21st.dev sections. The
   table stays one click away; every view renders the panel's own strings. */
const ALT_VIEWS: Record<string, string> = {
  pq: "Board", lt: "Board", mt: "Board", at: "Timeline", it: "Hub", st: "Cycles",
  au: "Members", ar: "Matrix", rt: "Cards", ak: "Cards", wh: "Cards", sb: "Cards", ot: "List",
};
const BOARD_FIELDS: Record<string, BoardFields> = {
  pq: { group: 1, title: 0, eyebrow: 3, value: 2, owner: 4, age: 5 },
  lt: { group: 5, title: 0, eyebrow: 3, value: 1, foot: [[2], [4, "Confidence"]] },
  mt: { group: 1, title: 0, value: 7, valueLabel: "Talabat margin", note: 9, foot: [[8, "Orders"]] },
};
const CARD_FIELDS: Record<string, CardFields> = {
  rt: { title: 0, eyebrow: 1, badge: 3, meta: [2, 4], status: 5 },
  ak: { title: 0, badge: 1, chips: 2, meta: [3] },
  wh: { title: 0, value: 1, status: 2, mono: true },
  sb: { title: 0, eyebrow: 3, chips: 4, meta: [1, 2], status: 5 },
};

const TABLE_PAGE_SIZE = 10;

function Table({
  panel,
  onPreview,
}: {
  panel: TablePanel;
  onPreview: (message: string) => void;
}) {
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ column: number; direction: 1 | -1 } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const altView = ALT_VIEWS[panel.id] ?? null;
  const [view, setView] = useState<string>(altView ?? "Table");
  // Filter on the panel's own filter column, or else on its first status column when that
  // column has a handful of distinct values.
  const filterColumn = useMemo(() => {
    if (panel.filter != null) return panel.filter;
    const pill = panel.cols.findIndex((column) => Boolean(column[3]));
    if (pill < 0) return null;
    const distinct = new Set(panel.rows.map((row) => row[pill] ?? "—")).size;
    return distinct >= 2 && distinct <= 8 && distinct < panel.rows.length ? pill : null;
  }, [panel.cols, panel.filter, panel.rows]);
  const options = filterColumn == null
    ? []
    : ["All", ...new Set(panel.rows.map((row) => row[filterColumn] ?? "—"))];
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = panel.rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => filter === "All" || filterColumn == null || row[filterColumn] === filter)
      .filter(({ row }) => !needle || row.some((cell) => cell.toLowerCase().includes(needle)));
    if (!sort) return visible;
    return [...visible].sort((a, b) => {
      const left = sortable(a.row[sort.column] ?? "");
      const right = sortable(b.row[sort.column] ?? "");
      return sort.direction * (
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right))
      );
    });
  }, [filter, filterColumn, panel.rows, query, sort]);
  // A record opened from dashboard search arrives as ?find=<row name>: show it in the table.
  useEffect(() => {
    const find = new URL(window.location.href).searchParams.get("find");
    if (find && panel.rows.some((row) => row[0] === find)) {
      setQuery(find);
      setView("Table");
    }
  }, [panel.rows]);
  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = rows.slice(currentPage * TABLE_PAGE_SIZE, (currentPage + 1) * TABLE_PAGE_SIZE);
  const searchable = panel.rows.length > 3;
  const template = panel.cols.map((column) => `minmax(0,${column[1]})`).join(" ");
  const selectedRow = selected == null ? null : panel.rows[selected];

  return (
    <>
      {altView && (
        <div className="ps-platform-viewbar" role="group" aria-label={`${panel.title} view`}>
          {[altView, "Table"].map((option) => (
            <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}>
              {option}
            </button>
          ))}
        </div>
      )}
      {panel.id === "ct" && (
        <PairedBars
          rows={panel.rows}
          label={0}
          a={1}
          b={7}
          aLabel="Revenue"
          bLabel="Contribution"
          extra={{ index: 8, label: "Margin" }}
          parse={(value) => Number(sortable(value))}
        />
      )}
      {view === "Board" && BOARD_FIELDS[panel.id] && (
        <DecisionBoard rows={panel.rows} fields={BOARD_FIELDS[panel.id]!} toneFor={tone} onOpen={setSelected} label={panel.title} />
      )}
      {view === "Hub" && <IntegrationHub rows={panel.rows} onOpen={setSelected} />}
      {view === "Cycles" && <PayoutSteps rows={panel.rows} cols={panel.cols} toneFor={tone} onOpen={setSelected} />}
      {view === "Members" && <MemberList rows={panel.rows} toneFor={tone} onOpen={setSelected} />}
      {view === "Matrix" && <PermissionMatrix rows={panel.rows} cols={panel.cols} />}
      {view === "List" && <OrderList rows={panel.rows} onOpen={setSelected} />}
      {view === "Cards" && CARD_FIELDS[panel.id] && (
        <CardGrid
          rows={panel.rows}
          cols={panel.cols}
          fields={CARD_FIELDS[panel.id]!}
          toneFor={tone}
          onOpen={setSelected}
          action={panel.id === "rt" ? panel.action : undefined}
          onAction={onPreview}
        />
      )}
      {view === "Timeline" && (
        <Timeline
          items={panel.rows.map((row, index) => ({
            key: `${panel.id}-${index}`,
            time: row[0] ?? "",
            title: row[3] ?? "",
            detail: [row[1], row[4]].filter(Boolean).join(" · "),
            tag: row[2],
            actor: row[2],
            evidence: row[5],
            onOpen: () => setSelected(index),
          }))}
        />
      )}
      {(searchable || (view === "Table" && options.length > 0)) && (
        <div className="ps-platform-table-tools">
          {searchable && (
            <label className="ps-platform-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder={`Search ${panel.title.toLowerCase()}`}
                aria-label={`Search ${panel.title}`}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                  if (event.target.value && view !== "Table") setView("Table");
                }}
              />
            </label>
          )}
          {view === "Table" && options.length > 0 && (
            <div className="ps-platform-filters" role="group" aria-label={`${panel.title} filters`}>
              {options.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={filter === option}
                  onClick={() => {
                    setFilter(option);
                    setPage(0);
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {view === "Table" && (
      <div className="ps-platform-table-scroll">
        <div
          className="ps-platform-table-row ps-platform-table-head"
          style={{ gridTemplateColumns: template, minWidth: panel.cols.length > 7 ? 1080 : panel.cols.length > 5 ? 760 : undefined }}
        >
          {panel.cols.map((column, columnIndex) => (
            <button
              key={column[0]}
              type="button"
              data-align={column[2] || "left"}
              data-sorted={sort?.column === columnIndex || undefined}
              aria-label={`Sort by ${column[0]}${sort?.column === columnIndex ? (sort.direction === 1 ? ", ascending" : ", descending") : ""}`}
              style={{ textAlign: (column[2] || "left") as "left" | "right" | "center" }}
              onClick={() => {
                setPage(0);
                setSort((current) => ({
                  column: columnIndex,
                  direction:
                    current?.column === columnIndex && current.direction === -1 ? 1 : -1,
                }));
              }}
            >
              <span>{column[0]}</span>
              {sort?.column === columnIndex ? (
                sort.direction === 1 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />
              ) : (
                <ChevronsUpDown size={12} aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
        {pageRows.map(({ row, index }) => (
          <button
            key={`${panel.id}-${index}`}
            type="button"
            className="ps-platform-table-row ps-platform-data-row"
            style={{ gridTemplateColumns: template, minWidth: panel.cols.length > 7 ? 1080 : panel.cols.length > 5 ? 760 : undefined }}
            onClick={() => setSelected(index)}
          >
            {row.map((value, columnIndex) => {
              const column = panel.cols[columnIndex];
              const pill = Boolean(column?.[3]);
              return (
                <span
                  key={`${value}-${columnIndex}`}
                  style={{ textAlign: (column?.[2] || "left") as "left" | "right" | "center" }}
                  data-pill={pill || undefined}
                  data-tone={pill ? tone(value) : undefined}
                >
                  {value}
                </span>
              );
            })}
          </button>
        ))}
        {rows.length === 0 && (
          <p className="ps-platform-table-empty">
            No rows match{query.trim() ? ` “${query.trim()}”` : ""}{filter !== "All" ? ` in ${filter}` : ""}.
          </p>
        )}
      </div>
      )}
      <footer className="ps-platform-panel-foot">
        <span>
          {query.trim() || filter !== "All"
            ? `${rows.length} of ${panel.rows.length} rows`
            : panel.foot ?? `${rows.length} rows`}
        </span>
        {view === "Table" && pageCount > 1 && (
          <span className="ps-platform-pager">
            <button type="button" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
              <ChevronLeft size={14} />
            </button>
            <em>
              {currentPage * TABLE_PAGE_SIZE + 1}–{Math.min(rows.length, (currentPage + 1) * TABLE_PAGE_SIZE)} of {rows.length}
            </em>
            <button type="button" aria-label="Next page" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>
              <ChevronRight size={14} />
            </button>
          </span>
        )}
        {panel.action && (
          <button type="button" onClick={() => onPreview(panel.action!)}>
            {panel.action}
          </button>
        )}
      </footer>
      {selectedRow && (
        <>
          <button
            type="button"
            className="ps-platform-drawer-scrim"
            aria-label="Close details"
            onClick={() => setSelected(null)}
          />
          <aside
            className="ps-platform-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ps-platform-drawer-title"
          >
            <header>
              <div>
                <small>{panel.title}</small>
                <strong id="ps-platform-drawer-title">{selectedRow[0]}</strong>
              </div>
              <button type="button" aria-label="Close details" onClick={() => setSelected(null)}>
                <X size={17} />
              </button>
            </header>
            <div className="ps-platform-drawer-body">
              {panel.cols.slice(1).map((column, index) => (
                <div key={column[0]}>
                  <span>{column[0]}</span>
                  <strong>{selectedRow[index + 1]}</strong>
                </div>
              ))}
              <p><i /> Controlled demonstration record · retained only for this demo workspace</p>
            </div>
            <footer>
              <a href={`/dashboard/ai-copilot?q=${encodeURIComponent(selectedRow[0])}`}>
                Ask Copilot
              </a>
              <button type="button" onClick={() => onPreview(panel.action ?? "Create action")}>
                {panel.action ?? "Create action"}
              </button>
            </footer>
          </aside>
        </>
      )}
    </>
  );
}

function Panel({
  panel,
  onPreview,
}: {
  panel: DemoPanel;
  onPreview: (message: string) => void;
}) {
  const [toggles, setToggles] = useState<Record<number, boolean>>({});
  return (
    <section className="ps-platform-panel" style={{ gridColumn: panel.col }}>
      <header>
        <div>
          <h2>{panel.title}</h2>
          <p>{panel.sub}</p>
        </div>
      </header>
      {panel.type === "table" && <Table panel={panel} onPreview={onPreview} />}
      {panel.type === "bars" && panel.id === "pb" && <MoneyRiver bars={panel.bars} />}
      {panel.type === "bars" && panel.id !== "pb" && (
        <div className="ps-platform-bars">
          {panel.bars.map(([label, offset, width, color, value, weight]) => (
            <div key={label}>
              <span style={{ fontWeight: weight ?? 400 }}>{label}</span>
              <i><b style={{ left: `${offset}%`, width: `${width}%`, background: color }} /></i>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
      {panel.type === "feed" && (
        <Timeline
          items={panel.feed.map(([time, title, detail, tag, live], index) => ({
            key: `${panel.id}-${index}`,
            time,
            title,
            detail,
            tag,
            tone: tone(tag),
            live: Boolean(live),
          }))}
        />
      )}
      {panel.type === "toggles" && (
        <div className="ps-platform-toggles">
          {panel.toggles.map(([title, detail, defaultOn, mode], index) => {
            const on = toggles[index] ?? Boolean(defaultOn);
            return (
              <button
                key={title}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => {
                  setToggles((current) => ({ ...current, [index]: !on }));
                  onPreview(`${title} · ${on ? "disabled" : "enabled"}`);
                }}
              >
                <div><strong>{title}</strong><span>{detail}</span></div>
                <em>{on ? mode : "Off"}</em>
                <i data-on={on}><b /></i>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

// Everything the page shows as figures and tables, with every row (not just the current page).
function screenSections(config: ScreenData): ExportSection[] {
  return [
    { title: `${config.kicker} summary`, header: ["Measure", "Value", "Detail"], rows: config.kpis.map(([label, value, detail]) => [label, value, detail]) },
    ...config.panels.flatMap((panel): ExportSection[] =>
      panel.type === "table"
        ? [{ title: panel.title, header: panel.cols.map((column) => column[0]), rows: panel.rows }]
        : panel.type === "bars"
          ? [{ title: panel.title, header: ["Item", "Value"], rows: panel.bars.map(([label, , , , value]) => [label, value]) }]
          : panel.type === "feed"
            ? [{ title: panel.title, header: ["Time", "Event", "Detail", "Status"], rows: panel.feed.map(([time, title, detail, tag]) => [time, title, detail, tag]) }]
            : [{ title: panel.title, header: ["Setting", "Detail", "Mode"], rows: panel.toggles.map(([title, detail, , mode]) => [title, detail, mode]) }],
    ),
  ];
}

export function PlatformReferenceDemo({
  screen,
  data,
}: {
  screen: DashboardV2PlatformDemoScreen;
  data: DashboardV2PlatformDemoPayload;
}) {
  const config = data[screen] as unknown as ScreenData;
  const [toast, setToast] = useState("");
  function preview(message: string) {
    setToast(`${message} · preview only — no live change sent`);
    window.setTimeout(() => setToast(""), 2800);
  }
  return (
    <div className="ps-platform-demo" data-screen={screen}>
      <div className="ps-platform-heading">
        <div>
          <p>{config.kicker}</p>
          <h1>{keepAmountsTogether(config.title)} <span>{keepAmountsTogether(config.sub)}</span></h1>
        </div>
        <div>
          <a href={`/dashboard/ai-copilot?q=${encodeURIComponent(config.q)}`}>
            <Sparkles size={13} aria-hidden="true" /> Ask Copilot
          </a>
          {config.cta.startsWith("Export") ? (
            <ExportButton
              className="ps-platform-export ps-platform-export-primary"
              filename={`prizeskout-${screen}`}
              label={config.cta}
              sections={() => screenSections(config)}
            />
          ) : (
            <>
              <ExportButton className="ps-platform-export" filename={`prizeskout-${screen}`} sections={() => screenSections(config)} />
              <button type="button" onClick={() => preview(config.cta)}>{config.cta}</button>
            </>
          )}
        </div>
      </div>
      <section className="ps-platform-kpis" aria-label={`${config.kicker} summary`}>
        {config.kpis.map(([label, value, detail, valueTone]) => (
          <article key={label} data-tone={valueTone || "neutral"}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{detail}</small>
          </article>
        ))}
      </section>
      <div className="ps-platform-panels">
        {config.panels.map((panel) => (
          <Panel key={panel.id} panel={panel} onPreview={preview} />
        ))}
      </div>
      <div className="ps-platform-toast" role="status" data-open={Boolean(toast)}>{toast}</div>
    </div>
  );
}
