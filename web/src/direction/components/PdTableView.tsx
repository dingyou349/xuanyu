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
  setActiveLens,onSelect,selectedSeq,eventSelectionDisabled=false,legacyDisplay=false,
}: PdTableViewProps) {
  const starOptions=primaryStarFilterOptions(allRows);
  return (
    
      <SharedTable density="compact" containerProps={{"className":`desktop-table-container ${mobileViewMode === 'table' ? 'mobile-visible' : ''}`,"tabIndex":0,"role":"region","aria-label":"主限推运数据表格"}} className="horosa-pd-pixel-table">
        <thead>
          <tr>
            {visibleCols.includes('dc') && <th style={{ width: 60 }}>顺/逆</th>}
            <th style={{ width: 88 }}>{legacyDisplay?'赤经':'Arc'}</th>
            {visibleCols.includes('age') && <th style={{ width: 60 }}>年龄</th>}
            <th style={{ width: 260 }}><div className="pd-col-heading">迫星
              {onColumnFilter&&<PdColumnFilter label="迫星" selected={promFilters}
               options={[...starOptions,...PD_PROM_FILTER_EXTRA]} onApply={values=>onColumnFilter('prom',values)}/>}</div></th>
            <th style={{ width: 104 }}><div className="pd-col-heading">应星
              {onColumnFilter&&<PdColumnFilter label="应星" selected={sigFilters}
               options={starOptions} onApply={values=>onColumnFilter('sig',values)}/>}</div></th>
            <th style={{ width: 184 }}><div className="pd-col-heading"><span title="应期日期为世界时(UTC)墙钟;本地时区换算后可能相差一天">日期(UTC)</span>
              {onColumnFilter&&<PdColumnFilter label="日期" date selected={dateFilter?[dateFilter]:[]}
               onApply={values=>onColumnFilter('date',values)}/>}</div></th>
            {visibleCols.includes('orb') && <th style={{ width: 172 }}>影响期(±{orbYears < 1 ? `${Math.round(orbYears * 12)}月` : `${orbYears}年`})</th>}
            {visibleCols.includes('pole') && <th style={{ width: 76 }}>极点</th>}
          </tr>
        </thead>
        <tbody>
          {pagedRows.map((row, idx) => (
            <tr key={`${row.seq}-${row.degree}`} className={idx % 2 === 1 ? 'odd-row' : ''}
              aria-selected={selectedSeq===row.seq}>
              {visibleCols.includes('dc') && (
                <td>
                  {row.dcText}
                </td>
              )}
              <td className="font-mono-val pd-arc-cell">{(legacyDisplay?formatLegacyDegree:formatDegree)(row.degree)}
                {onSelect&&<ShadcnButton unstyled className="pd-event-action" type="button" aria-label={`查看第${row.seq}条主限事件法盘`}
                  disabled={eventSelectionDisabled}
                  onClick={()=>onSelect(row)}>查看事件法盘</ShadcnButton>}
              </td>
              {visibleCols.includes('age') && (
                <td className="font-mono-val age-cell">{row.age}</td>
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
              <td className="font-mono-val date-cell">{row.date}</td>
              {visibleCols.includes('orb') && (
                <td className="font-mono-val orb-cell">{row.orbRange}</td>
              )}
              {visibleCols.includes('pole') && (
                <td className="font-mono-val">{row.pole}</td>
              )}
            </tr>
          ))}
          {pagedRows.length === 0 && (
            <tr>
              <td colSpan={8} className="empty-table-cell">
                {loading ? '正在高精度计算主限表…' : '当前筛选条件下暂无命中的主限事件'}
              </td>
            </tr>
          )}
        </tbody>
      </SharedTable>
    
  );
}
