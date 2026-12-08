import { useEffect, useRef, useState } from "react";
import { CalendarRange, X } from "lucide-react";
import {
  DASHBOARD_V2_MAX_RANGE_DAYS,
  dashboardV2Today,
  dashboardV2WindowLabel,
  setDashboardV2Compare,
  setDashboardV2Period,
  setDashboardV2Range,
  useDashboardV2Window,
} from "./useDashboardV2Period";

const PRESETS = [
  [7, "7D"],
  [30, "30D"],
  ["qtd", "QTD"],
  ["ytd", "YTD"],
] as const;

const daysAgo = (days: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

/** Presets, a chosen date range, and what the window is compared with. */
export function DashboardV2PeriodPicker() {
  const state = useDashboardV2Window();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(state.from ?? daysAgo(29));
  const [to, setTo] = useState(state.to ?? dashboardV2Today());
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setFrom(state.from ?? daysAgo(29));
    setTo(state.to ?? dashboardV2Today());
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const onClick = (event: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
    // Reset the inputs each time the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const invalid = !from || !to || from > to;

  return (
    <div className="ps-v2-period-wrap" ref={wrap}>
      <div className="ps-v2-period" aria-label="Reporting period">
        {PRESETS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            className={state.period === value ? "active" : undefined}
            aria-pressed={state.period === value}
            onClick={() => setDashboardV2Period(value)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className={state.period === "custom" ? "active ps-v2-period-custom" : "ps-v2-period-custom"}
          aria-pressed={state.period === "custom"}
          aria-expanded={open}
          title={state.period === "custom" ? dashboardV2WindowLabel(state) : "Choose dates"}
          onClick={() => setOpen((current) => !current)}
        >
          <CalendarRange size={13} aria-hidden="true" />
          <span>{state.period === "custom" ? dashboardV2WindowLabel(state) : "Custom"}</span>
        </button>
      </div>
      {open && (
        <section className="ps-v2-period-popover" aria-label="Choose a reporting period">
          <header>
            <strong>Reporting period</strong>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={14} />
            </button>
          </header>
          <div className="ps-v2-period-fields">
            <label>
              <span>From</span>
              <input type="date" value={from} max={to || dashboardV2Today()} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              <span>To</span>
              <input type="date" value={to} min={from} max={dashboardV2Today()} onChange={(event) => setTo(event.target.value)} />
            </label>
          </div>
          <small className="ps-v2-period-hint" data-warn={span > DASHBOARD_V2_MAX_RANGE_DAYS || undefined}>
            {invalid
              ? "Choose a start date on or before the end date."
              : span > DASHBOARD_V2_MAX_RANGE_DAYS
                ? `Up to ${DASHBOARD_V2_MAX_RANGE_DAYS} days at a time: the range will end on ${to} and start ${DASHBOARD_V2_MAX_RANGE_DAYS} days before.`
                : `${span} day${span === 1 ? "" : "s"}`}
          </small>
          <fieldset className="ps-v2-period-compare">
            <legend>Compare with</legend>
            {(
              [
                ["previous", "Previous period"],
                ["year", "Same period last year"],
              ] as const
            ).map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="ps-v2-compare"
                  checked={state.compare === value}
                  onChange={() => setDashboardV2Compare(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <footer>
            <button type="button" className="ps-v2-period-cancel" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="ps-v2-period-apply"
              disabled={invalid}
              onClick={() => {
                setDashboardV2Range(from, to);
                setOpen(false);
              }}
            >
              Apply dates
            </button>
          </footer>
        </section>
      )}
    </div>
  );
}
