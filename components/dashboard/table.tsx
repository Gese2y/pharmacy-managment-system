import { useEffect, useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Printer,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import { useDash } from "./state";
import { Pack } from "./art";

export type Grid = { titles: string[]; rows: (string | number)[][] };
export function download(grid: Grid, label: string) {
  const data = [grid.titles, ...grid.rows]
    .map((line) =>
      line
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob(["\ufeff", data], { type: "text/csv;charset=utf-8" }),
  );
  a.href = url;
  a.download = "Gelead-" + label.replace(/\s/g, "-") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function printGrid(grid: Grid, label: string, caption: string) {
  const frame = document.createElement("iframe");
  frame.title = "Print";
  frame.style.cssText = "position:fixed;left:-9000px;width:800px;height:500px;";
  document.body.append(frame);
  const doc = frame.contentDocument!;
  const style = doc.createElement("style");
  style.textContent =
    "body{font:12px system-ui;color:#142448}h1{font-size:23px;color:#1031ba}table{border-collapse:collapse;width:100%}tr{break-inside:avoid}th,td{text-align:left;border-bottom:1px solid #ccc;padding:8px 5px}p{margin-bottom:24px}";
  doc.head.append(style);
  const head = doc.createElement("h1");
  head.textContent = "Gelead Pharmacy · " + label;
  const sub = doc.createElement("p");
  sub.textContent = caption;
  const table = doc.createElement("table");
  const tr = table.createTHead().insertRow();
  for (const h of grid.titles) {
    const th = doc.createElement("th");
    th.textContent = h;
    tr.append(th);
  }
  const body = table.createTBody();
  grid.rows.forEach((row) => {
    const line = body.insertRow();
    for (const v of row) line.insertCell().textContent = String(v);
  });
  doc.title = label;
  doc.body.append(head, sub, table);
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 30000);
}
export function DataTable({
  grid,
  title,
  filter,
  initial,
  onSelect,
  actions,
  badge,
  mark,
  selected,
  onView,
}: {
  grid: Grid;
  title: string;
  filter?: number;
  initial?: string;
  onSelect?: (index: number) => void;
  actions?: React.ReactNode;
  // Extra markup after the first cell, such as an unread count.
  badge?: (index: number) => React.ReactNode;
  // Markup before one column's value, e.g. a Low chip beside a stock count.
  mark?: [number, (index: number) => React.ReactNode];
  // The row shown in a side panel, highlighted in the table.
  selected?: number;
  // Reports the rows on the current page, e.g. for page totals.
  onView?: (indices: number[]) => void;
}) {
  const { t, today, p, branch, toast, catalog } = useDash();
  const [query, search] = useState("");
  const [pick, select] = useState(initial || "");
  const [sorting, sort] = useState<SortingState>([]);
  const data = useMemo(
    () =>
      grid.rows
        .map((cells, i) => ({ cells, i }))
        .filter(
          ({ cells }) =>
            (!pick || filter === undefined || cells[filter] === pick) &&
            (!query ||
              cells.some((v) =>
                (String(v) + " " + t(String(v)))
                  .toLowerCase()
                  .includes(query.trim().toLowerCase()),
              )),
        ),
    [grid, query, pick, filter, p.am],
  );
  const columns = useMemo(
    () =>
      grid.titles.map((h, i) => ({
        id: String(i),
        header: t(h),
        accessorFn: (r: { cells: (string | number)[]; i: number }) => {
          const v = r.cells[i];
          return typeof v === "string" && /^[.,\d]+$/.test(v)
            ? Number(v.replaceAll(",", ""))
            : v;
        },
      })),
    [grid.titles, p.am],
  );
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: sort,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  });
  const visible = table
    .getRowModel()
    .rows.map((r) => r.original.i)
    .join(",");
  useEffect(() => {
    onView?.(visible ? visible.split(",").map(Number) : []);
  }, [visible]);
  const output = () => ({
    titles: grid.titles.map(t),
    rows: table
      .getSortedRowModel()
      .rows.map((r) => r.original.cells.map((v) => t(String(v)))),
  });
  return (
    <section className="tile dataPanel">
      <div className="tableTop">
        <h2>
          {t(title)}
          <small>{data.length.toLocaleString("en-US")}</small>
        </h2>
        {actions}
        <div className="exports">
          <button
            className="d-btn"
            disabled={!data.length}
            onClick={() => {
              download(output(), title);
              toast(t("CSV downloaded"));
            }}
          >
            <Download size={15} /> CSV
          </button>
          <button
            className="d-btn"
            disabled={!data.length}
            onClick={() =>
              printGrid(
                output(),
                t(title),
                t(branch) + " · " + today + " · " + t("Pharmacy records"),
              )
            }
          >
            <Printer size={16} /> {t("Print / PDF")}
          </button>
        </div>
      </div>
      <div className="filters">
        <label>
          <Search size={17} />
          <input
            value={query}
            placeholder={t("Search records")}
            aria-label={t("Search records")}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {filter !== undefined && (
          <select
            aria-label={t(grid.titles[filter])}
            value={pick}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">
              {t("All")} · {t(grid.titles[filter])}
            </option>
            {[
              ...new Set([
                ...grid.rows.map((row) => String(row[filter])),
                ...(pick ? [pick] : []),
              ]),
            ].map((v) => (
              <option key={v} value={v}>
                {t(v)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="hScroll">
        <table>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((h) => (
                  <th key={h.id}>
                    <button onClick={h.column.getToggleSortingHandler()}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getIsSorted() === "asc" ? (
                        <ArrowUp />
                      ) : h.column.getIsSorted() === "desc" ? (
                        <ArrowDown />
                      ) : (
                        <ArrowUpDown />
                      )}
                    </button>
                  </th>
                ))}
                {onSelect && <th />}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onSelect ? () => onSelect(row.original.i) : undefined}
                className={
                  (onSelect ? "selectable" : "") +
                  (selected === row.original.i ? " chosen" : "")
                }
                aria-selected={
                  selected === undefined
                    ? undefined
                    : selected === row.original.i
                }
              >
                {row.original.cells.map((v, i) => {
                  const index = catalog.indexOf(String(v));
                  return (
                    <td key={i}>
                      {index >= 0 ? (
                        <span className="itemName">
                          <Pack id={index} />
                          {v}
                        </span>
                      ) : grid.titles[i] === "Status" ? (
                        <span
                          className={
                            "status st-" + String(v).replaceAll(" ", "")
                          }
                        >
                          {t(String(v))}
                        </span>
                      ) : mark && i === mark[0] ? (
                        <span className="cellMark">
                          {mark[1](row.original.i)}
                          {t(String(v))}
                        </span>
                      ) : i === 0 && badge ? (
                        <span className="itemName">
                          {t(String(v))}
                          {badge(row.original.i)}
                        </span>
                      ) : (
                        t(String(v))
                      )}
                    </td>
                  );
                })}
                {onSelect && (
                  <td>
                    <button
                      className="textLink"
                      aria-label={t("Open") + " " + row.original.cells[0]}
                    >
                      <ArrowUpRight size={17} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length === 0 && <p className="blank">{t("No matching records")}</p>}
      <div className="paginate">
        <span>
          {t("Page")} {table.getState().pagination.pageIndex + 1} /{" "}
          {Math.max(1, table.getPageCount())}
        </span>
        <button
          aria-label={t("Previous")}
          className="d-round"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          className="d-round"
          aria-label={t("Next")}
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </section>
  );
}
