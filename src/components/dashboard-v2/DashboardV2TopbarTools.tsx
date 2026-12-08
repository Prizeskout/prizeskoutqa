import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CornerDownLeft,
  FileText,
  LayoutDashboard,
  ListChecks,
  Search,
  X,
} from "lucide-react";
import type { DashboardV2ChromeData } from "./DashboardV2Shell";
import { PLATFORM_DEMO_CACHED, readCachedDemo } from "./useDashboardV2Modules";
import { useMerchantCredentials } from "@/lib/merchant-session";

export type DashboardV2SearchPage = { label: string; to: string; group?: string };

// Where each demonstration screen lives, so a table row found by search opens its page.
const DEMO_SCREEN_PATHS: Record<string, string> = {
  priority: "/dashboard/priority-centre",
  store: "/dashboard/store-manager",
  profit: "/dashboard/profit-intelligence",
  leakage: "/dashboard/margin-leakage",
  menu: "/dashboard/menu-intelligence",
  orders: "/dashboard/orders",
  branches: "/dashboard/branches",
  channels: "/dashboard/channels",
  settlements: "/dashboard/settlements",
  reports: "/dashboard/reports",
  integrations: "/dashboard/integrations",
  api: "/dashboard/api-developers",
  settings: "/dashboard/settings",
  access: "/dashboard/store-access",
  audit: "/dashboard/audit-log",
};

type SearchResult = {
  key: string;
  kind: "Page" | "Decision" | "Record";
  title: string;
  detail: string;
  href: string;
};

type DemoPanel = {
  id: string;
  type: string;
  title: string;
  rows?: ReadonlyArray<ReadonlyArray<string>>;
  feed?: ReadonlyArray<readonly [string, string, string, string, number?]>;
};
type DemoScreen = { kicker: string; title: string; panels: ReadonlyArray<DemoPanel> };

function demoScreens(merchantId: string | null | undefined) {
  const payload = readCachedDemo(merchantId) as unknown as Record<string, DemoScreen> | null;
  return payload ? Object.entries(payload) : [];
}

function useSearchIndex(pages: DashboardV2SearchPage[], chromeData?: DashboardV2ChromeData) {
  const { credentials } = useMerchantCredentials();
  const [records, setRecords] = useState<SearchResult[]>([]);
  useEffect(() => {
    const load = () => setRecords(recordResults(credentials.merchant_id));
    load();
    window.addEventListener(PLATFORM_DEMO_CACHED, load);
    return () => window.removeEventListener(PLATFORM_DEMO_CACHED, load);
  }, [credentials.merchant_id]);
  return useSearchResults(pages, chromeData, records);
}

function recordResults(merchantId: string | null | undefined) {
  const found: SearchResult[] = [];
  for (const [screen, config] of demoScreens(merchantId)) {
    const href = DEMO_SCREEN_PATHS[screen];
    if (!href) continue;
    for (const panel of config.panels ?? []) {
      for (const row of panel.rows ?? []) {
        if (!row[0]) continue;
        found.push({
          key: `${screen}-${panel.id}-${row[0]}`,
          kind: "Record",
          title: row[0],
          detail: `${config.kicker.split(" · ").pop()} · ${panel.title} · ${row.slice(1, 4).join(" · ")}`,
          href: `${href}?find=${encodeURIComponent(row[0])}`,
        });
      }
    }
  }
  return found;
}

function useSearchResults(
  pages: DashboardV2SearchPage[],
  chromeData: DashboardV2ChromeData | undefined,
  records: SearchResult[],
) {
  return useMemo<SearchResult[]>(
    () => [
      ...pages.map((page) => ({
        key: `page-${page.to}`,
        kind: "Page" as const,
        title: page.label,
        detail: page.group ?? "Dashboard",
        href: page.to,
      })),
      ...(chromeData?.priorityItems ?? []).map((item) => ({
        key: `decision-${item.id}`,
        kind: "Decision" as const,
        title: item.title,
        detail: [item.amount, item.state.replaceAll("_", " ")].filter(Boolean).join(" · "),
        href: "/dashboard/priority-centre",
      })),
      ...records,
    ],
    [chromeData?.priorityItems, pages, records],
  );
}

function score(result: SearchResult, words: string[]) {
  const title = result.title.toLowerCase();
  const all = `${title} ${result.detail.toLowerCase()}`;
  if (!words.every((word) => all.includes(word))) return -1;
  let value = result.kind === "Page" ? 3 : result.kind === "Decision" ? 2 : 1;
  if (title.startsWith(words[0]!)) value += 4;
  else if (words.every((word) => title.includes(word))) value += 2;
  return value;
}

const KIND_ICON = { Page: LayoutDashboard, Decision: ListChecks, Record: FileText } as const;

/** Search across pages, priority decisions and table records. Opens with Ctrl/⌘ K or "/". */
export function DashboardV2Search({
  pages,
  chromeData,
}: {
  pages: DashboardV2SearchPage[];
  chromeData?: DashboardV2ChromeData;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const index = useSearchIndex(pages, chromeData);
  const [mac, setMac] = useState(false);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setActive(0);
    window.setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return index.filter((result) => result.kind !== "Record").slice(0, 12);
    return index
      .map((result) => ({ result, value: score(result, words) }))
      .filter(({ value }) => value >= 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 30)
      .map(({ result }) => result);
  }, [index, query]);

  const go = (result: SearchResult | undefined) => {
    if (!result) return;
    setOpen(false);
    window.location.assign(result.href);
  };

  return (
    <>
      <button
        type="button"
        className="ps-v2-search-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Search size={14} aria-hidden="true" />
        <span>Search</span>
        <kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      {open && (
        <>
          <button
            type="button"
            className="ps-v2-search-scrim"
            aria-label="Close search"
            onClick={() => setOpen(false)}
          />
          <section
            className="ps-v2-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search the dashboard"
          >
            <label className="ps-v2-search-field">
              <Search size={16} aria-hidden="true" />
              <input
                ref={input}
                autoFocus
                type="search"
                value={query}
                placeholder="Search pages, decisions, orders, branches, items…"
                aria-label="Search the dashboard"
                aria-controls="ps-v2-search-results"
                aria-activedescendant={results[active] ? `ps-v2-search-${active}` : undefined}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpen(false);
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActive((current) => Math.min(results.length - 1, current + 1));
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActive((current) => Math.max(0, current - 1));
                  }
                  if (event.key === "Enter") go(results[active]);
                }}
              />
              <button type="button" aria-label="Close search" onClick={() => setOpen(false)}>
                <X size={15} />
              </button>
            </label>
            <ul id="ps-v2-search-results" role="listbox" aria-label="Search results">
              {results.map((result, position) => {
                const Icon = KIND_ICON[result.kind];
                return (
                  <li
                    key={result.key}
                    id={`ps-v2-search-${position}`}
                    role="option"
                    aria-selected={position === active}
                    onMouseEnter={() => setActive(position)}
                    onClick={() => go(result)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span>
                      <strong>{result.title}</strong>
                      <small>{result.detail}</small>
                    </span>
                    <em>{result.kind}</em>
                  </li>
                );
              })}
              {!results.length && (
                <li className="ps-v2-search-empty">Nothing matches “{query.trim()}”.</li>
              )}
            </ul>
            <footer>
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> to move
              </span>
              <span>
                <kbd>
                  <CornerDownLeft size={11} />
                </kbd>{" "}
                to open
              </span>
              <span>
                <kbd>Esc</kbd> to close
              </span>
            </footer>
          </section>
        </>
      )}
    </>
  );
}

type Notice = {
  id: string;
  kind: "Decision" | "Agent" | "Data";
  title: string;
  detail: string;
  time?: string;
  href: string;
};

/** Decisions waiting for the merchant and what agents and guardrails did on their behalf. */
export function DashboardV2Notifications({ chromeData }: { chromeData?: DashboardV2ChromeData }) {
  const { credentials } = useMerchantCredentials();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [agentNotices, setAgentNotices] = useState<Notice[]>([]);
  const seenKey = `prizeskout:v2-seen-notices:${credentials.merchant_id ?? "anonymous"}`;

  useEffect(() => {
    try {
      setSeen(JSON.parse(window.localStorage.getItem(seenKey) ?? "[]") as string[]);
    } catch {
      setSeen([]);
    }
    const load = () => {
      const store = demoScreens(credentials.merchant_id).find(
        ([screen]) => screen === "store",
      )?.[1];
      const feed = store?.panels.find((panel) => panel.type === "feed")?.feed ?? [];
      setAgentNotices(
        feed.map(([time, title, detail, tag]) => ({
          id: `agent-${time}-${title}`,
          kind: "Agent" as const,
          title,
          detail: `${tag} · ${detail}`,
          time,
          href: "/dashboard/store-manager",
        })),
      );
    };
    load();
    window.addEventListener(PLATFORM_DEMO_CACHED, load);
    return () => window.removeEventListener(PLATFORM_DEMO_CACHED, load);
  }, [credentials.merchant_id, seenKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const notices: Notice[] = [
    ...(chromeData?.priorityItems ?? []).map((item) => ({
      id: `decision-${item.id}`,
      kind: "Decision" as const,
      title: item.title,
      detail: [item.amount, item.state.replaceAll("_", " ")].filter(Boolean).join(" · "),
      href: "/dashboard/priority-centre",
    })),
    ...agentNotices,
    ...(chromeData?.confidenceMissing
      ? [
          {
            id: `data-${chromeData.confidenceMissing}`,
            kind: "Data" as const,
            title: "Data still needed",
            detail: chromeData.confidenceMissing,
            href: "/dashboard/integrations",
          },
        ]
      : []),
  ];
  const unread = notices.filter((notice) => !seen.includes(notice.id)).length;

  // Opening the panel marks everything as read; the items that were new keep their dot
  // until the panel closes.
  const [shownUnread, setShownUnread] = useState<string[]>([]);
  const toggle = () => {
    if (!open) {
      const ids = notices.map((notice) => notice.id);
      setShownUnread(ids.filter((id) => !seen.includes(id)));
      setSeen(ids);
      try {
        window.localStorage.setItem(seenKey, JSON.stringify(ids));
      } catch {
        /* storage blocked */
      }
    }
    setOpen(!open);
  };

  return (
    <div className="ps-v2-notify-wrap">
      <button
        type="button"
        className="ps-v2-notify"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        onClick={toggle}
      >
        <Bell size={15} aria-hidden="true" />
        {unread > 0 && <b>{unread > 9 ? "9+" : unread}</b>}
      </button>
      {open && (
        <section className="ps-v2-notify-popover" aria-label="Notifications">
          <header>
            <strong>Notifications</strong>
            <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}>
              <X size={14} />
            </button>
          </header>
          {notices.length ? (
            <ul>
              {notices.map((notice) => (
                <li key={notice.id} data-unread={shownUnread.includes(notice.id) || undefined}>
                  <a href={notice.href}>
                    <em data-kind={notice.kind}>
                      {notice.kind === "Agent"
                        ? "Agent action"
                        : notice.kind === "Decision"
                          ? "Needs decision"
                          : "Data"}
                    </em>
                    <strong>{notice.title}</strong>
                    <small>{notice.detail}</small>
                    {notice.time && <time>{notice.time}</time>}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ps-v2-notify-empty">
              Nothing new. Decisions and agent actions will appear here.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
