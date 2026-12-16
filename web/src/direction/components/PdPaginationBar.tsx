import { Button as ShadcnButton } from "@/components/ui/button";
import React from 'react';
import {FieldSelect} from '../../components/shared/FieldSelect';

export interface PdPaginationBarProps {
  total: number;
  currentPage: number;
  totalPages: number;
  setPage: (updater: (prev: number) => number) => void;
  pageSize: number;
  setPageSize: (size: number) => void;
}

type PageItem = number | 'prev5' | 'next5';

// Match the source's five-page window and keep the first/last pages reachable.
function pageItems(current: number, total: number): PageItem[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  let left = Math.max(1, current - 2);
  let right = Math.min(current + 2, total);
  if (current <= 3) right = 5;
  if (total - current <= 2) left = total - 4;
  const items: PageItem[] = Array.from({ length: right - left + 1 }, (_, i) => left + i);
  if (current - 1 >= 4 && current !== 3) items.unshift('prev5');
  if (total - current >= 4 && current !== total - 2) items.push('next5');
  if (left !== 1) items.unshift(1);
  if (right !== total) items.push(total);
  return items;
}

export function PdPaginationBar({
  total,
  currentPage,
  totalPages,
  setPage,
  pageSize,
  setPageSize,
}: PdPaginationBarProps) {
  return (
    <div className="xuanyu-pd-pagination-bar">
      <span className="total-counter xy-telemetry-num">共 {total} 条</span>

      <div className="pagination-controls">
        <ShadcnButton unstyled
          type="button"
          className="page-btn prev-btn"
          disabled={currentPage <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          aria-label="上一页"
        >
          ‹
        </ShadcnButton>

        <span className="mobile-page-indicator xy-telemetry-num">
          {currentPage} / {totalPages || 1}
        </span>

        <div className="desktop-page-numbers">
          {pageItems(currentPage, totalPages).map((item) => {
            if (item === 'prev5' || item === 'next5') {
              const back = item === 'prev5';
              return <ShadcnButton unstyled key={item} type="button" className="page-num-btn page-jump-btn"
                aria-label={back ? '向前5页' : '向后5页'}
                title={back ? '向前 5 页' : '向后 5 页'}
                onClick={() => setPage(() => Math.max(1, Math.min(totalPages, currentPage + (back ? -5 : 5))))}>
                •••
              </ShadcnButton>;
            }
            return (
              <ShadcnButton unstyled
                key={item}
                type="button"
                className={`page-num-btn xy-telemetry-num ${currentPage === item ? 'active' : ''}`}
                aria-label={`第${item}页`}
                aria-current={currentPage === item ? 'page' : undefined}
                onClick={() => setPage(() => item)}
              >
                {item}
              </ShadcnButton>
            );
          })}
        </div>

        <ShadcnButton unstyled
          type="button"
          className="page-btn next-btn"
          disabled={currentPage >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          aria-label="下一页"
        >
          ›
        </ShadcnButton>
      </div>

      <div className="page-size-selector">
        <FieldSelect<number> ariaLabel="每页显示条数" selectClassName="page-size-select"
          value={pageSize} onChange={size => {
            setPageSize(size);
            setPage(() => Math.min(currentPage, Math.max(1, Math.ceil(total / size))));
          }}
          options={[20, 50, 100, 200].map(size => ({value:size,label:`${size} 条/页`}))}/>
      </div>
    </div>
  );
}
