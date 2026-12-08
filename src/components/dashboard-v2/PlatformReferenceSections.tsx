import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Bot, Clock, FileCheck2, ServerCog, User } from "lucide-react";
import "./platform-reference-sections.css";

/* Sections adapted from 21st.dev Code and Chill pieces (Money River, Halden,
   Kurato) and restyled in the Corbel language. Every figure shown comes from
   the panel data passed in; nothing here derives or invents values. */

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** pushes stacked labels apart so no two overlap, staying inside [0, max] */
function relax(items: { id: string; c: number; h: number }[], max: number) {
  const list = [...items].sort((a, b) => a.c - b.c);
  const tops = list.map((p) => p.c - p.h / 2);
  for (let i = 1; i < list.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + list[i - 1]!.h + 2);
  for (let i = list.length - 1; i >= 0; i--) {
    const lim = i === list.length - 1 ? max - list[i]!.h : tops[i + 1]! - list[i]!.h - 2;
    tops[i] = Math.max(0, Math.min(tops[i]!, lim));
  }
  return Object.fromEntries(list.map((p, i) => [p.id, tops[i]!]));
}

/* ── Money River: the profit bridge as a flow ───────────────────────────── */

type Bar = readonly [string, number, number, string, string, number?];

export function MoneyRiver({ bars, height = 320 }: { bars: ReadonlyArray<Bar>; height?: number }) {
  const [source, ...outs] = bars;
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [pour, setPour] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; title: string; sub: string } | null>(null);
  const clipId = `ps-river-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.round(e.contentRect.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (reduced) { setPour(1); return; }
    let raf = 0;
    const t0 = performance.now() + 200;
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / 1300));
      setPour(t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const GAP = 6;
  const NW = 10;
  const pad = 6;
  const H = height - pad * 2;
  const narrow = w > 0 && w < 520;
  const L = narrow ? 8 : 120;
  const R = narrow ? 128 : 190;
  const x0 = L;
  const x1 = Math.max(L + 120, w - R - NW);

  const geo = useMemo(() => {
    const total = outs.reduce((s, b) => s + b[2], 0) || 1;
    const k = (H - GAP * (outs.length - 1)) / total;
    let y = 0;
    let sy = (H - total * k) / 2;
    const right = outs.map((b) => {
      const h = Math.max(1.5, b[2] * k);
      const node = { y, h, sy, sh: b[2] * k };
      y += h + GAP;
      sy += b[2] * k;
      return node;
    });
    return { right, srcY: (H - total * k) / 2, srcH: total * k, total };
  }, [outs, H]);

  const labelTop = useMemo(
    () => relax(outs.map((b, i) => ({ id: b[0], c: pad + geo.right[i]!.y + geo.right[i]!.h / 2, h: b[5] ? 34 : 18 })), height),
    [outs, geo, height],
  );

  if (!source) return null;
  const ribbon = (i: number) => {
    const n = geo.right[i]!;
    const a = x0 + NW, b = x1, mx = (a + b) / 2;
    const y1 = pad + n.sy, y2 = pad + n.y, ww = n.sh, hh = n.h;
    return `M${a},${y1} C${mx},${y1} ${mx},${y2} ${b},${y2} L${b},${y2 + hh} C${mx},${y2 + hh} ${mx},${y1 + ww} ${a},${y1 + ww} Z`;
  };
  const showTip = (e: ReactPointerEvent, title: string, sub: string) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setTip({ x: e.clientX - r.left, y: e.clientY - r.top, title, sub });
  };

  return (
    <div className="ps-river">
      {narrow && (
        <div className="ps-river-source-head">
          <span>{source[0]}</span>
          <strong>{source[4]}</strong>
        </div>
      )}
      <div
        ref={box}
        className="ps-river-canvas"
        style={{ height }}
        onPointerLeave={() => { setHover(null); setTip(null); }}
      >
        {w > 0 && (
          <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img"
            aria-label={`${source[0]} ${source[4]} flowing to ${outs.map((b) => `${b[0]} ${b[4]}`).join(", ")}`}>
            <defs>
              <clipPath id={clipId}><rect x="0" y="0" width={w * pour} height={height} /></clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              {outs.map((b, i) => (
                <path
                  key={b[0]}
                  d={ribbon(i)}
                  fill={b[3]}
                  className="ps-river-ribbon"
                  style={{ opacity: hover == null ? 0.34 : hover === i ? 0.7 : 0.08 }}
                  onPointerEnter={() => setHover(i)}
                  onPointerMove={(e) => showTip(e, `${source[0]} → ${b[0]}`, `${b[4]} · ${b[2]}% of ${source[0].toLowerCase()}`)}
                />
              ))}
            </g>
            <rect className="ps-river-node" x={x0} y={pad + geo.srcY} width={NW} height={geo.srcH} rx={NW / 2} fill={source[3]} />
            {outs.map((b, i) => (
              <rect
                key={b[0]}
                className="ps-river-node"
                x={x1}
                y={pad + geo.right[i]!.y}
                width={NW}
                height={geo.right[i]!.h}
                rx={Math.min(NW / 2, geo.right[i]!.h / 2)}
                fill={b[3]}
                style={{ opacity: hover != null && hover !== i ? 0.35 : 1, animationDelay: `${i * 40}ms` }}
                onPointerEnter={() => setHover(i)}
                onPointerMove={(e) => showTip(e, b[0], `${b[4]} · ${b[2]}% of ${source[0].toLowerCase()}`)}
              />
            ))}
          </svg>
        )}
        {w > 0 && (
          <>
            {!narrow && <div className="ps-river-label is-source" style={{ top: pad + geo.srcY + geo.srcH / 2, width: L - 12 }}>
              <span>{source[0]}</span>
              <strong>{source[4]}</strong>
            </div>}
            {outs.map((b, i) => (
              <div
                key={b[0]}
                className="ps-river-label"
                data-total={b[5] ? "true" : undefined}
                data-dim={hover != null && hover !== i ? "true" : undefined}
                style={{ top: labelTop[b[0]], left: x1 + NW + 10 }}
                onPointerEnter={() => setHover(i)}
              >
                <span>{b[0]}</span>
                <strong>{b[4]}</strong>
              </div>
            ))}
          </>
        )}
        {tip && (
          <div className="ps-river-tip" style={{ left: tip.x, top: tip.y }} role="presentation">
            <strong>{tip.title}</strong>
            <span>{tip.sub}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Decision board: the Priority Centre queue as a pipeline ────────────── */

type Row = ReadonlyArray<string>;

const toneOf = (value: string) =>
  value === "Critical" ? "negative" : value === "Opportunity" ? "positive" : value === "Needs review" ? "warning" : "neutral";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

export function DecisionBoard({
  rows,
  groupBy,
  onOpen,
}: {
  rows: ReadonlyArray<Row>;
  groupBy: number;
  onOpen: (index: number) => void;
}) {
  const groups = [...new Set(rows.map((r) => r[groupBy] ?? "—"))];
  return (
    <div className="ps-board" role="list" aria-label="Decision board">
      {groups.map((group) => {
        const items = rows.map((row, index) => ({ row, index })).filter(({ row }) => row[groupBy] === group);
        return (
          <section key={group} className="ps-board-col" data-board-tone={toneOf(group)} role="listitem" aria-label={`${group}, ${items.length} items`}>
            <header>
              <i aria-hidden="true" />
              <h3>{group}</h3>
              <span>{items.length}</span>
            </header>
            <div>
              {items.map(({ row, index }) => (
                <button key={index} type="button" className="ps-board-card" onClick={() => onOpen(index)}>
                  <small>{row[3]}</small>
                  <strong>{row[0]}</strong>
                  <b>{row[2]}</b>
                  <footer>
                    <span className="ps-board-avatar" aria-hidden="true">{initials(row[4] ?? "")}</span>
                    <span>{row[4]}</span>
                    <span className="ps-board-age"><Clock size={13} aria-hidden="true" /> {row[5]}</span>
                  </footer>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ── Timeline: activity and audit events on a rail ──────────────────────── */

export type TimelineItem = {
  key: string;
  time: string;
  title: string;
  detail?: string;
  tag?: string;
  tone?: string;
  live?: boolean;
  actor?: string;
  evidence?: string;
  onOpen?: () => void;
};

function splitTime(time: string) {
  const m = time.match(/^(.*?)\s*(\d{1,2}:\d{2})$/);
  return m && m[1] ? { day: m[1], clock: m[2]! } : { day: "", clock: time };
}

function ActorIcon({ tag }: { tag?: string }) {
  if (tag === "Agent") return <Bot size={14} aria-hidden="true" />;
  if (tag === "User") return <User size={14} aria-hidden="true" />;
  if (tag === "System") return <ServerCog size={14} aria-hidden="true" />;
  return <FileCheck2 size={14} aria-hidden="true" />;
}

export function Timeline({ items }: { items: ReadonlyArray<TimelineItem> }) {
  const days: { day: string; items: (TimelineItem & { clock: string })[] }[] = [];
  for (const item of items) {
    const { day, clock } = splitTime(item.time);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push({ ...item, clock });
    else days.push({ day, items: [{ ...item, clock }] });
  }
  return (
    <div className="ps-tl">
      {days.map((group, g) => (
        <section key={`${group.day}-${g}`} className="ps-tl-day" aria-label={group.day || "Today"}>
          {group.day && <h3>{group.day}</h3>}
          <ol>
            {group.items.map((item) => {
              const Body = item.onOpen ? "button" : "div";
              return (
                <li key={item.key} data-tl-tone={item.tone ?? "neutral"}>
                  <time>{item.clock}</time>
                  <i className="ps-tl-node" data-live={item.live ? "true" : undefined} aria-hidden="true" />
                  <Body className="ps-tl-card" {...(item.onOpen ? { type: "button" as const, onClick: item.onOpen } : {})}>
                    <header>
                      <strong>{item.title}</strong>
                      <span className="ps-tl-ico" aria-hidden="true"><ActorIcon tag={item.actor ?? item.tag} /></span>
                    </header>
                    {item.detail && <p>{item.detail}</p>}
                    {(item.tag || item.evidence) && (
                      <footer>
                        {item.tag && <span className="ps-tl-chip" data-tl-tone={item.tone ?? "neutral"}>{item.tag}</span>}
                        {item.evidence && <span className="ps-tl-ev">{item.evidence}</span>}
                      </footer>
                    )}
                  </Body>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
