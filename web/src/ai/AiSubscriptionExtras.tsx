import { Check, ChevronRight, HelpCircle, Minus, TableProperties } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SUBSCRIPTION_FAQ_ITEMS, TIER_COMPARISON_ROWS } from "./subscriptionPlanModels";

function CellValue({ value }: { value: string | boolean }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center text-xy-accent" aria-label="支持">
        <Check className="size-4" aria-hidden="true" />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center text-xy-text-muted" aria-label="不包含">
        <Minus className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  return <span>{value}</span>;
}

export function AiSubscriptionCompareSection({ defaultOpen = true }: { defaultOpen?: boolean }) {
  const [expanded, setExpanded] = useState(defaultOpen);

  return (
    <section className="xy-sub-inset-card" aria-label="各档权益全览对比">
      <div className="xy-sub-section-head">
        <div className="flex items-center gap-2">
          <TableProperties className="size-4 text-xy-accent" aria-hidden="true" />
          <h3 className="xy-sub-section-heading">四档权益对比</h3>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "收起对比表" : "展开完整对比"}
        </Button>
      </div>

      {expanded && (
        <Table
          stickyHeader
          stickyFirstColumn
          aria-label="Free、Go、Plus、Pro 权益对比表"
          containerProps={{ className: "xy-sub-table-wrap" }}
          className="xy-sub-compare-table"
        >
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="text-start">
                核心权益
              </TableHead>
              <TableHead scope="col" className="text-center">
                Free
              </TableHead>
              <TableHead scope="col" className="text-center">
                Go
              </TableHead>
              <TableHead scope="col" className="is-featured text-center">
                Plus 优选
              </TableHead>
              <TableHead scope="col" className="text-center">
                Pro
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {TIER_COMPARISON_ROWS.map((row) => (
              <TableRow key={row.label}>
                <TableHead scope="row">{row.label}</TableHead>
                <TableCell>
                  <CellValue value={row.free} />
                </TableCell>
                <TableCell>
                  <CellValue value={row.go} />
                </TableCell>
                <TableCell className="is-featured">
                  <CellValue value={row.plus} />
                </TableCell>
                <TableCell>
                  <CellValue value={row.pro} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

export function AiSubscriptionFaqSection() {
  return (
    <section className="xy-sub-inset-card" aria-labelledby="xy-sub-faq-heading">
      <div className="xy-sub-section-head">
        <div className="flex items-center gap-2">
          <HelpCircle className="size-4 text-xy-accent" aria-hidden="true" />
          <h3 id="xy-sub-faq-heading" className="xy-sub-section-heading">
            订阅与积分常见问题
          </h3>
        </div>
      </div>

      <div className="xy-sub-faq-list">
        {SUBSCRIPTION_FAQ_ITEMS.map((item) => (
          <details key={item.q} className="xy-sub-faq-item">
            <summary className="xy-sub-faq-summary">
              <ChevronRight className="xy-sub-faq-chevron size-4" aria-hidden="true" />
              <span>{item.q}</span>
            </summary>
            <div className="xy-sub-faq-body">{item.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
