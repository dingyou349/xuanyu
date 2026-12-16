import * as React from "react"
import { cn } from "@/design/cn"
import { Button } from "./button"

function Table({
  className,
  containerProps,
  density = "default",
  stickyHeader = false,
  stickyFirstColumn = false,
  wrap = false,
  fitToPane = false,
  ...props
}: React.ComponentProps<"table"> & {
  containerProps?: React.ComponentProps<"div">
  density?: "default" | "compact" | "dense"
  stickyHeader?: boolean
  stickyFirstColumn?: boolean
  wrap?: boolean
  /** Use the available width for short columns, including in a narrow workbench pane. */
  fitToPane?: boolean
}) {
  const scrollLabel = !fitToPane ? props["aria-label"] : undefined
  const { className: containerClass, ...containerRest } = containerProps ?? {}
  return (
    <div
      data-slot="table-container"
      data-solid-glass="frame"
      data-table-scroll=""
      className={cn("relative w-full overflow-x-auto overscroll-x-contain", containerClass)}
      role={scrollLabel ? "region" : undefined}
      tabIndex={scrollLabel ? 0 : undefined}
      aria-label={scrollLabel ? `${scrollLabel}表格，可滚动` : undefined}
      {...containerRest}
    >
      <table
        data-slot="table"
        data-density={density}
        data-sticky-header={stickyHeader || undefined}
        data-sticky-first-column={stickyFirstColumn || undefined}
        data-wrap={wrap || undefined}
        data-table-fit={fitToPane || undefined}
        className={cn("w-full caption-bottom text-sm tabular-nums text-xy-text", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:border-xy-hairline", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-xy-hairline bg-xy-surface-sunken/70 font-medium text-xy-text [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-xy-hairline transition-colors duration-150 hover:bg-xy-surface-sunken/60 has-aria-expanded:bg-xy-surface-sunken/70 data-[state=selected]:bg-xy-accent-soft",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2.5 text-left align-middle text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-xy-text-muted [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-2.5 py-2 align-middle whitespace-nowrap text-xy-text [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-3 text-xs text-xy-text-muted", className)}
      {...props}
    />
  )
}

export interface ResultColumn<TRow extends Record<string, unknown> = Record<string, unknown>> {
  key: string
  title: React.ReactNode
  note?: string
  render?: (value: unknown, row: TRow) => React.ReactNode
  numeric?: boolean
}

export interface ResultTableProps<TRow extends Record<string, unknown> = Record<string, unknown>> {
  title: string
  columns: ResultColumn<TRow>[]
  rows: TRow[]
  weather?: boolean
  pageSize?: number
}

function ResultTable<TRow extends Record<string, unknown> = Record<string, unknown>>({
  title,
  columns,
  rows,
  weather = false,
  pageSize: requestedPageSize = 50,
}: ResultTableProps<TRow>) {
  const pageSize =
    Number.isFinite(requestedPageSize) && requestedPageSize > 0
      ? Math.floor(requestedPageSize) || 1
      : 50
  const [page, setPage] = React.useState(0)
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(page, last)
  const shown = rows.slice(current * pageSize, (current + 1) * pageSize)

  return (
    <>
      <p className="native-table-note">内容较宽时可横向滚动，首列固定。</p>
      <Table
        aria-label={title}
        density="compact"
        stickyHeader
        stickyFirstColumn
        wrap={weather}
        className={cn("native-result-table", weather && "native-result-table--weather")}
        containerProps={{
          className: "native-result-scroll",
          role: "region",
          tabIndex: 0,
          "aria-label": `${title}，可横向和纵向滚动`,
        }}
      >
        <TableHeader>
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} scope="col" className={c.numeric ? "native-number" : undefined}>
                {c.note ? (
                  <span tabIndex={0} title={c.note} className="native-column-note">
                    {c.title}
                  </span>
                ) : (
                  c.title
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.length ? (
            shown.map((row, i) => (
              <TableRow key={current * pageSize + i} data-highlighted={row.state ? true : undefined}>
                {columns.map((c) => {
                  const raw = row[c.key]
                  const display: React.ReactNode = c.render
                    ? c.render(raw, row)
                    : raw === null || raw === undefined
                      ? "—"
                      : (raw as React.ReactNode)
                  return (
                    <TableCell key={c.key} className={c.numeric ? "native-number" : undefined}>
                      {display}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={Math.max(1, columns.length)}>暂无数据</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {rows.length > pageSize && (
        <nav className="xy-table-pages native-table-pages" aria-label={`${title}分页`}>
          <span role="status">
            第 {current * pageSize + 1}–{Math.min((current + 1) * pageSize, rows.length)} 行，共 {rows.length} 行
          </span>
          <div>
            <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(0)}>
              首页
            </Button>
            <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
              上一页
            </Button>
            <Button variant="outline" size="sm" disabled={current === last} onClick={() => setPage(current + 1)}>
              下一页
            </Button>
            <Button variant="outline" size="sm" disabled={current === last} onClick={() => setPage(last)}>
              末页
            </Button>
          </div>
        </nav>
      )}
    </>
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
  ResultTable,
}
