import { useState } from "react";
import { Download } from "lucide-react";

export type ExportSection = {
  title: string;
  header: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>;
};

const cell = (value: string | number | null | undefined) => {
  const text = value == null ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Writes the sections as one CSV file: a title line, a header line and rows for each. */
export function downloadCsv(filename: string, sections: ReadonlyArray<ExportSection>) {
  const lines: string[] = [];
  for (const section of sections) {
    if (!section.rows.length) continue;
    if (lines.length) lines.push("");
    lines.push(cell(section.title));
    lines.push(section.header.map(cell).join(","));
    for (const row of section.rows) lines.push(row.map(cell).join(","));
  }
  // A byte-order mark so spreadsheet apps read currency symbols and dashes correctly.
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Every HTML table on the page, as shown, for pages whose records are rendered as tables. */
export function pageTableSections(
  root: ParentNode = document.querySelector("main") ?? document,
): ExportSection[] {
  return [...root.querySelectorAll("table")].map((table, index) => {
    const heading =
      table.caption?.textContent?.trim() ||
      table.closest("section")?.querySelector("h2, h3")?.textContent?.trim() ||
      `Table ${index + 1}`;
    const text = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
    const header = [...table.querySelectorAll("thead th")].map(text);
    const rows = [...table.querySelectorAll("tbody tr")].map((row) =>
      [...row.querySelectorAll("th, td")].map(text),
    );
    return { title: heading, header, rows };
  });
}

export function ExportButton({
  filename,
  sections,
  label = "Export",
  className = "ps-v2-export",
  style,
}: {
  filename: string;
  sections: () => ReadonlyArray<ExportSection>;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [empty, setEmpty] = useState(false);
  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-live="polite"
      onClick={() => {
        const found = sections().filter((section) => section.rows.length);
        if (!found.length) {
          setEmpty(true);
          window.setTimeout(() => setEmpty(false), 2400);
          return;
        }
        downloadCsv(filename, found);
      }}
    >
      <Download size={13} aria-hidden="true" /> {empty ? "Nothing to export yet" : label}
    </button>
  );
}
