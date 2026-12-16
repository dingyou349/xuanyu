import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from 'react';
import type { PdEventRow } from '../primaryDirectionEngine';
import { formatDegree,formatLegacyDegree } from '../directionConstants';
import {primaryStarFilterOptions,PD_PROM_FILTER_EXTRA} from '../pdOriginalTable';
import {PdColumnFilter} from './PdColumnFilter';
import {PdSourceText} from './PdSourceText';

export interface PdTableViewProps {
  mobileViewMode: 'cards' | 'table';
  visibleCols: string[];
  pagedRows: PdEventRow[];
  loading: boolean;
  orbYears?: number;
  allRows?: PdEventRow[];
  promFilters?: string[];
  sigFilters?: string[];
  dateFilter?: string;
  onColumnFilter?: (column:'prom'|'sig'|'date',values:string[])=>void;
  onSelect?: (row:PdEventRow)=>void;
  eventSelectionDisabled?: boolean;
  selectedSeq?:number|null;
  nearestCurrentSeq?:number|null;
  stickyFirstColumn?:boolean;
  legacyDisplay?:boolean;
  setActiveLens: (lens: { row: PdEventRow; x: number; y: number } | null) => void;
}

export function PdTableView({
  mobileViewMode,
  visibleCols,
  pagedRows,
  loading,
  orbYears=0.25,
  allRows=[],promFilters=[],sigFilters=[],dateFilter='',onColumnFilter,
  setActiveLens,onSelect,selectedSeq,nearestCurrentSeq=null,stickyFirstColumn=false,eventSelectionDisabled=false,legacyDisplay=false,
}: PdTableViewProps) {
  const starOptions=primaryStarFilterOptions(allRows);
  return (
    <SharedTable stickyHeader stickyFirstColumn={stickyFirstColumn} density="compact" containerProps={{"className":`desktop-table-container ${mobileViewMode === 'table' ? 'mobile-visible' : ''}`,"tabIndex":0,"role":"region","aria-label":"主限推运数据表格"}} className="xuanyu-pd-pixel-table">
      <thead>
        <tr>
          {visibleCols.includes('dc') && <th className="pd-col-dc">顺/逆</th>}
          <th className="pd-col-arc">{legacyDisplay?'赤经':'Arc'}</th>
          {visibleCols.includes('age') && <th className="pd-col-age">年龄</th>}
          <th className="pd-col-prom"><div className="pd-col-heading">迫星
            {onColumnFilter&&<PdColumnFilter label="迫星" selected={promFilters}
             options={[...starOptions,...PD_PROM_FILTER_EXTRA]} onApply={values=>onColumnFilter('prom',values)}/>}</div></th>
          <th className="pd-col-sig"><div className="pd-col-heading">应星
            {onColumnFilter&&<PdColumnFilter label="应星" selected={sigFilters}
             options={starOptions} onApply={values=>onColumnFilter('sig',values)}/>}</div></th>
          <th className="pd-col-date"><div className="pd-col-heading"><span title="应期日期为世界时(UTC)墙钟;本地时区换算后可能相差一天">日期(UTC)</span>
            {onColumnFilter&&<PdColumnFilter label="日期" date selected={dateFilter?[dateFilter]:[]}
             onApply={values=>onColumnFilter('date',values)}/>}</div></th>
          {visibleCols.includes('orb') && <th className="pd-col-orb">影响期(±{orbYears < 1 ? `${Math.round(orbYears * 12)}月` : `${orbYears}年`})</th>}
          {visibleCols.includes('pole') && <th className="pd-col-pole">极点</th>}
          {onSelect && <th className="pd-col-action" aria-label="操作" />}
        </tr>
      </thead>
      <tbody>
        {pagedRows.map((row, idx) => {
          const isSelected = selectedSeq === row.seq;
          const isNearCurrent = nearestCurrentSeq === row.seq;
          const canSelect = Boolean(onSelect && !eventSelectionDisabled);
          return (
            <tr
              key={`${row.seq}-${row.degree}`}
              className={`${idx % 2 === 1 ? 'odd-row' : ''}${canSelect ? ' is-interactive' : ''}${isSelected ? ' is-selected' : ''}${isNearCurrent ? ' is-near-current' : ''}`.trim()}
              aria-selected={isSelected}
              onClick={canSelect ? () => onSelect!(row) : undefined}
            >
              {visibleCols.includes('dc') && (
                <td className="pd-dc-cell">
                  <span className={`pd-dc-badge ${row.isConverse ? 'is-converse' : 'is-direct'}`}>
                    {row.dcText}
                  </span>
                </td>
              )}
              <td className="font-mono-val pd-arc-cell xy-telemetry-num">
                {(legacyDisplay?formatLegacyDegree:formatDegree)(row.degree)}
              </td>
              {visibleCols.includes('age') && (
                <td className="font-mono-val age-cell xy-telemetry-num">
                  <span>{row.age}</span>
                  {isNearCurrent && <span className="pd-current-age-tag">近今</span>}
                </td>
              )}
              <td>
                <div
                  className="promittor-cell-hoverable"
                  tabIndex={0}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setActiveLens({ row, x: rect.left, y: rect.bottom + 4 });
                  }}
                  onMouseLeave={() => setActiveLens(null)}
                  onFocus={(e)=>{const rect=e.currentTarget.getBoundingClientRect();
                    setActiveLens({row,x:rect.left,y:rect.bottom+4});}}
                  onBlur={()=>setActiveLens(null)}
                >
                  <span className="prom-full-name"><PdSourceText id={row.promittorId}/></span>
                </div>
              </td>
              <td>
                <PdSourceText id={row.significatorId}/>
              </td>
              <td className="font-mono-val date-cell xy-telemetry-num">{row.date}</td>
              {visibleCols.includes('orb') && (
                <td className="font-mono-val orb-cell xy-telemetry-num">{row.orbRange}</td>
              )}
              {visibleCols.includes('pole') && (
                <td className="font-mono-val xy-telemetry-num" data-col="pole">{row.pole}</td>
              )}
              {onSelect && (
                <td className="pd-action-cell">
                  <ShadcnButton
                    unstyled
                    className="pd-event-action"
                    type="button"
                    aria-label={`查看第${row.seq}条主限事件法盘`}
                    disabled={eventSelectionDisabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(row);
                    }}
                  >
                    法盘
                  </ShadcnButton>
                </td>
              )}
            </tr>
          );
        })}
        {pagedRows.length === 0 && (
          <tr>
            <td colSpan={onSelect ? 9 : 8} className="empty-table-cell">
              {loading ? '正在高精度计算主限表…' : '当前筛选条件下暂无命中的主限事件'}
            </td>
          </tr>
        )}
      </tbody>
    </SharedTable>
  );
}
