import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCount } from "./dataService";

export function XuanShiPagination({ label, page, pages, onPage, edges = false }: {
  label: string;
  page: number;
  pages: number;
  onPage: (page: number) => void;
  edges?: boolean;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="xuanshi-pagination" aria-label={label}>
      {edges && <Button type="button" variant="outline" size="icon-sm" aria-label="首页" title="首页" disabled={page <= 1}
        onClick={() => onPage(1)}><ChevronsLeft aria-hidden="true" /></Button>}
      <Button type="button" variant="outline" size="sm" aria-label="上一页" disabled={page <= 1}
        onClick={() => onPage(page - 1)}><ChevronLeft aria-hidden="true" /><span>上一页</span></Button>
      <span className="xuanshi-page-count" aria-label={`第 ${page} 页，共 ${pages} 页`}>{formatCount(page)} / {formatCount(pages)}</span>
      <Button type="button" variant="outline" size="sm" aria-label="下一页" disabled={page >= pages}
        onClick={() => onPage(page + 1)}><span>下一页</span><ChevronRight aria-hidden="true" /></Button>
      {edges && <Button type="button" variant="outline" size="icon-sm" aria-label="末页" title="末页" disabled={page >= pages}
        onClick={() => onPage(pages)}><ChevronsRight aria-hidden="true" /></Button>}
    </nav>
  );
}
