import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Bot, Check, Clock, FileCheck2, Minus, ServerCog, User } from "lucide-react";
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

/* ── Board: grouped rows as a pipeline (Halden) ────────────────────────── */

type Row = ReadonlyArray<string>;

export function initials(name: string) {
  return name.split(/\s+/).filter((p) => /^[A-Za-z]/.test(p)).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "·";
}

export type BoardFields = {
  group: number;
  title: number;
  eyebrow?: number;
  value?: number;
  valueLabel?: string;
  note?: number;
  owner?: number;
  age?: number;
  foot?: ReadonlyArray<readonly [number, string?]>;
};

export function DecisionBoard({
  rows,
  fields,
  toneFor,
  onOpen,
  label = "Board",
}: {
  rows: ReadonlyArray<Row>;
  fields: BoardFields;
  toneFor: (value: string) => string;
  onOpen: (index: number) => void;
  label?: string;
}) {
  const f = fields;
  const groups = [...new Set(rows.map((r) => r[f.group] ?? "—"))];
  return (
    <div className="ps-board" role="list" aria-label={label} style={{ ["--cols" as string]: groups.length }}>
      {groups.map((group) => {
        const items = rows.map((row, index) => ({ row, index })).filter(({ row }) => row[f.group] === group);
        return (
          <section key={group} className="ps-board-col" data-board-tone={toneFor(group)} role="listitem" aria-label={`${group}, ${items.length} items`}>
            <header>
              <i aria-hidden="true" />
              <h3>{group}</h3>
              <span>{items.length}</span>
            </header>
            <div>
              {items.map(({ row, index }) => (
                <button key={index} type="button" className="ps-board-card" onClick={() => onOpen(index)}>
                  {f.eyebrow != null && <small>{row[f.eyebrow]}</small>}
                  <strong>{row[f.title]}</strong>
                  {f.value != null && (
                    <b>
                      {row[f.value]}
                      {f.valueLabel && <em>{f.valueLabel}</em>}
                    </b>
                  )}
                  {f.note != null && <p>{row[f.note]}</p>}
                  <footer>
                    {f.owner != null && (
                      <>
                        <span className="ps-board-avatar" aria-hidden="true">{initials(row[f.owner] ?? "")}</span>
                        <span>{row[f.owner]}</span>
                      </>
                    )}
                    {f.foot?.map(([i, name]) => <span key={i}>{name ? `${name} ${row[i]}` : row[i]}</span>)}
                    {f.age != null && <span className="ps-board-age"><Clock size={13} aria-hidden="true" /> {row[f.age]}</span>}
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

/* ── Paired bars: two measures per subject on one axis (vizcn Paired Bars) ─ */

export function PairedBars({
  rows,
  label,
  a,
  b,
  aLabel,
  bLabel,
  extra,
  parse,
}: {
  rows: ReadonlyArray<Row>;
  label: number;
  a: number;
  b: number;
  aLabel: string;
  bLabel: string;
  extra?: { index: number; label: string };
  parse: (value: string) => number;
}) {
  const values = rows.flatMap((r) => [parse(r[a] ?? ""), parse(r[b] ?? "")]).filter((v) => Number.isFinite(v));
  const max = Math.max(1, ...values);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className="ps-paired">
      <div className="ps-paired-legend" aria-hidden="true">
        <span><i data-k="a" /> {aLabel}</span>
        <span><i data-k="b" /> {bLabel}</span>
      </div>
      {rows.map((row, i) => (
        <section key={`${row[label]}-${i}`} className="ps-paired-group">
          <h3>
            {row[label]}
            {extra && <em>{extra.label} {row[extra.index]}</em>}
          </h3>
          {([[a, aLabel, "a"], [b, bLabel, "b"]] as const).map(([index, name, key]) => (
            <div key={key} className="ps-paired-row" title={`${row[label]} · ${name} · ${row[index]}`}>
              <span>{name}</span>
              <i><b data-k={key} style={{ width: pct(parse(row[index] ?? "")) }} /></i>
              <strong>{row[index]}</strong>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/* ── Payout steps: expected → statement → bank (Steps) ─────────────────── */

type Cols = ReadonlyArray<ReadonlyArray<unknown>>;
const colName = (cols: Cols, i: number) => String(cols[i]?.[0] ?? "");

export function PayoutSteps({
  rows,
  cols,
  toneFor,
  onOpen,
}: {
  rows: ReadonlyArray<Row>;
  cols: Cols;
  toneFor: (value: string) => string;
  onOpen: (index: number) => void;
}) {
  const stages = [3, 4, 5];
  return (
    <div className="ps-steps-list">
      {rows.map((row, index) => (
        <button key={`${row[0]}-${index}`} type="button" className="ps-steps-card" onClick={() => onOpen(index)}>
          <header>
            <div>
              <strong>{row[0]}</strong>
              <small>{row[1]} · {row[2]}</small>
            </div>
            <span className="ps-tl-chip" data-tl-tone={toneFor(row[7] ?? "")}>{row[7]}</span>
          </header>
          <ol className="ps-steps">
            {stages.map((col, k) => {
              const state = k === 0 || row[col] === row[stages[0]!] ? "done" : "differs";
              return (
                <li key={col} data-state={state}>
                  <span className="ps-steps-dot" aria-hidden="true">{state === "differs" ? "!" : k + 1}</span>
                  <span className="ps-steps-text">
                    <small>{colName(cols, col)}</small>
                    <strong>{row[col]}</strong>
                    {state === "differs" && <span className="sr-only">differs from the expected amount</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <footer>
            <span>{colName(cols, 6) || "Variance"}</span>
            <strong data-zero={/^(QAR\s*)?0$/.test(row[6] ?? "") || undefined}>{row[6]}</strong>
          </footer>
        </button>
      ))}
    </div>
  );
}

/* ── Integration hub: connections wired to PrizeSkout (Integration Card) ─ */

export function IntegrationHub({
  rows,
  onOpen,
}: {
  rows: ReadonlyArray<Row>;
  onOpen: (index: number) => void;
}) {
  const half = Math.ceil(rows.length / 2);
  const sides = [rows.slice(0, half), rows.slice(half)];
  const ROW = 64;
  const H = Math.max(half, rows.length - half) * ROW;
  const state = (row: Row) =>
    row[6] === "Healthy" ? "healthy" : row[6] === "Degraded" ? "degraded" : "pending";
  const live = (row: Row) => row[2] === "Connected" || row[2] === "Pilot";
  return (
    <div className="ps-hub" style={{ height: H }}>
      <svg className="ps-hub-wires" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {sides.map((side, s) =>
          side.map((row, i) => {
            const y = ROW * i + ROW / 2 + (H - side.length * ROW) / 2;
            const x1 = s === 0 ? 30 : 70;
            const x2 = s === 0 ? 43 : 57;
            const mx = (x1 + x2) / 2;
            const d = `M${x1},${y} C${mx},${y} ${mx},${H / 2} ${x2},${H / 2}`;
            return (
              <g key={`${s}-${i}`} data-state={state(row)}>
                <path d={d} className="ps-hub-track" vectorEffect="non-scaling-stroke" data-live={live(row) || undefined} />
                {live(row) && <path d={d} className="ps-hub-pulse" vectorEffect="non-scaling-stroke" style={{ animationDelay: `${(i + s) * 0.45}s` }} />}
              </g>
            );
          }),
        )}
      </svg>
      {sides.map((side, s) => (
        <div key={s} className="ps-hub-side" data-side={s === 0 ? "left" : "right"}>
          {side.map((row, i) => (
            <button key={row[0]} type="button" className="ps-hub-node" data-state={state(row)} onClick={() => onOpen(s === 0 ? i : half + i)}>
              <span className="ps-hub-mark" aria-hidden="true">{initials(row[0] ?? "")}</span>
              <span className="ps-hub-name">
                <strong>{row[0]}</strong>
                <small>{row[1]} · {row[2]}</small>
              </span>
              <i title={row[6]} aria-label={row[6]} />
            </button>
          ))}
        </div>
      ))}
      <div className="ps-hub-core" aria-hidden="true">
        <span>PrizeSkout</span>
      </div>
    </div>
  );
}

/* ── Members: people with role, scope and status (Members Table Block) ──── */

export function MemberList({
  rows,
  toneFor,
  onOpen,
}: {
  rows: ReadonlyArray<Row>;
  toneFor: (value: string) => string;
  onOpen: (index: number) => void;
}) {
  const invited = rows.filter((r) => r[5] === "Invited").length;
  return (
    <div className="ps-members">
      <div className="ps-members-bar">
        <strong>Members</strong>
        <span>{rows.length - invited} active{invited ? ` · ${invited} invited` : ""}</span>
      </div>
      <ul>
        {rows.map((row, index) => (
          <li key={`${row[0]}-${index}`}>
            <button type="button" onClick={() => onOpen(index)}>
              <span className="ps-board-avatar" data-invited={row[5] === "Invited" || undefined} aria-hidden="true">{initials(row[0] ?? "")}</span>
              <span className="ps-members-who">
                <strong>{row[0]}</strong>
                <small>{row[2]} · {row[3]}</small>
              </span>
              <span className="ps-members-role">{row[1]}</span>
              <span className="ps-members-seen">{row[4]}</span>
              <span className="ps-tl-chip" data-tl-tone={toneFor(row[5] ?? "")}>{row[5]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Permission matrix: roles as columns, spotlight on hover (Spotlight) ─ */

export function PermissionMatrix({ rows, cols }: { rows: ReadonlyArray<Row>; cols: Cols }) {
  const [spot, setSpot] = useState<number | null>(null);
  const perms = cols.slice(1).map((c) => String(c[0]));
  return (
    <div className="ps-matrix-scroll">
      <table className="ps-matrix" onMouseLeave={() => setSpot(null)}>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Permission</span></th>
            {rows.map((row, r) => (
              <th key={row[0]} scope="col" data-spot={spot === r || undefined} onMouseEnter={() => setSpot(r)}>
                <button type="button" onFocus={() => setSpot(r)} onClick={() => setSpot(spot === r ? null : r)} aria-pressed={spot === r}>
                  {row[0]}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {perms.map((perm, p) => (
            <tr key={perm}>
              <th scope="row">{perm}</th>
              {rows.map((row, r) => {
                const v = row[p + 1] ?? "";
                return (
                  <td key={r} data-spot={spot === r || undefined} onMouseEnter={() => setSpot(r)}>
                    {v === "✓" ? (
                      <span className="ps-matrix-yes"><Check size={14} aria-hidden="true" /><span className="sr-only">Allowed</span></span>
                    ) : v === "—" ? (
                      <span className="ps-matrix-no"><Minus size={14} aria-hidden="true" /><span className="sr-only">Not allowed</span></span>
                    ) : (
                      <span className="ps-matrix-part">{v}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Card grid: one card per record (Vessa cards) ───────────────────────── */

export type CardFields = {
  title: number;
  eyebrow?: number;
  badge?: number;
  value?: number;
  chips?: number;
  meta?: number[];
  status?: number;
  mono?: boolean;
};

export function CardGrid({
  rows,
  cols,
  fields,
  toneFor,
  onOpen,
  action,
  onAction,
}: {
  rows: ReadonlyArray<Row>;
  cols: Cols;
  fields: CardFields;
  toneFor: (value: string) => string;
  onOpen: (index: number) => void;
  action?: string;
  onAction?: (message: string) => void;
}) {
  const f = fields;
  return (
    <div className="ps-cards">
      {rows.map((row, index) => (
        <div key={`${row[f.title]}-${index}`} className="ps-card">
          <button type="button" className="ps-card-main" onClick={() => onOpen(index)}>
            {(f.eyebrow != null || f.badge != null) && (
              <header>
                {f.eyebrow != null && <small>{row[f.eyebrow]}</small>}
                {f.badge != null && <span className="ps-card-badge">{row[f.badge]}</span>}
              </header>
            )}
            <strong data-mono={f.mono || undefined}>{row[f.title]}</strong>
            {f.value != null && <b>{row[f.value]} <em>{colName(cols, f.value)}</em></b>}
            {f.chips != null && (
              <span className="ps-card-chips">
                {(row[f.chips] ?? "").split(" · ").map((chip) => <span key={chip}>{chip}</span>)}
              </span>
            )}
            {f.meta && (
              <dl>
                {f.meta.map((i) => (
                  <div key={i}><dt>{colName(cols, i)}</dt><dd>{row[i]}</dd></div>
                ))}
              </dl>
            )}
          </button>
          {(f.status != null || action) && (
            <footer>
              {f.status != null && <span className="ps-tl-chip" data-tl-tone={toneFor(row[f.status] ?? "")}>{row[f.status]}</span>}
              {action && onAction && (
                <button type="button" className="ps-card-action" onClick={() => onAction(`${action} · ${row[f.title]}`)}>{action}</button>
              )}
            </footer>
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Order list: one line per order with a margin meter (Vessa orders) ─── */

export function OrderList({ rows, onOpen }: { rows: ReadonlyArray<Row>; onOpen: (index: number) => void }) {
  return (
    <ul className="ps-orders">
      {rows.map((row, index) => {
        const margin = Number.parseFloat((row[9] ?? "").replace("−", "-"));
        return (
          <li key={`${row[0]}-${index}`}>
            <button type="button" onClick={() => onOpen(index)}>
              <span className="ps-orders-id">
                <strong>{row[0]}</strong>
                <small>{row[2]} · {row[3]}</small>
              </span>
              <span className="ps-orders-channel">{row[1]}</span>
              <span className="ps-orders-num"><small>Gross</small>{row[4]}</span>
              <span className="ps-orders-num"><small>Contribution</small>{row[8]}</span>
              <span className="ps-orders-margin" data-low={(Number.isFinite(margin) && margin < 15) || undefined}>
                <i><b style={{ width: `${Number.isFinite(margin) ? Math.max(0, Math.min(100, margin)) : 0}%` }} /></i>
                <strong>{row[9]}</strong>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}


/** Keeps a currency or sign on the same line as its amount, so a heading never
 *  breaks between "QAR" and "41,280". Display only: the text itself is unchanged. */
export function keepAmountsTogether(text: string) {
  const parts = text.split(/([+−-]?(?:QAR|SAR|AED|KWD|USD|EUR) [+−-]?[\d][\d.,]*[KkMm%]?)/g);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 ? <span key={index} className="ps-nowrap">{part}</span> : part,
  );
}
