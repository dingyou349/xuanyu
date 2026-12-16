import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { hasIndiaValue, INDIA_MISSING_TEXT, indiaText } from './vedicChartDisplay';
import { INDIA_PLANET_CN_NAMES } from './vedicConstants';
import { asRecord, asRecordArray } from './vedicTypes';

/**
 * 择时全量面板 —— 只渲染原生 Rust jyotish.muhurta 真值
 * （india_kp_muhurta.rs::compute_muhurta 728-781）：
 *   - birthMuhurta = 出生所在须臾（昼/夜各 15 须臾，出生相位判定）；
 *   - muhurtaTable = 昼/夜各 15 须臾全表（Rust all_muhurtas）；
 *   - horaTable    = 昼夜各 12 Hora 与主曜（Rust hora_with_session）；
 *   - choghadia    = 昼夜各 8 Choghadia 窗口与吉凶（Rust choghadia_with_session）；
 *   - panchaka     = Panchaka 余数与忌类判定；
 *   - abhijit      = 第 8 昼须臾 Abhijit 通用吉时标记。
 *
 * 严禁造假：缺失字段一律「未取数」，不以任何固定时刻/固定须臾替代。
 */

export interface VedicMuhurtaPanelProps {
  jyotish?: unknown;
}

const MISSING = INDIA_MISSING_TEXT;
const hasValue = hasIndiaValue;
const text = indiaText;

/** 原生吉凶枚举键的中文读数；键缺省时回退显示原生键本身。 */
const NATURE_CN: Record<string, string> = {
  auspicious: '吉',
  inauspicious: '凶',
  mixed: '吉凶参半',
  good: '吉',
  bad: '凶',
};

const natureText = (nature: unknown): string => {
  if (!hasValue(nature)) return MISSING;
  const key = String(nature);
  return NATURE_CN[key] ? `${NATURE_CN[key]} ${key}` : key;
};

const boolText = (value: unknown): string => (typeof value === 'boolean' ? (value ? '是' : '否') : MISSING);

/** 原生 weekday 索引：0=星期日 … 6=星期六（Rust BirthTime::weekday 与 vara 同口径）。 */
const WEEKDAY_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const weekdayText = (weekday: unknown): string => {
  if (typeof weekday !== 'number' || !Number.isFinite(weekday)) return MISSING;
  const label = WEEKDAY_CN[weekday];
  return label ? `${label}（weekday ${weekday}）` : `weekday ${weekday}`;
};

const jdText = (value: unknown): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : MISSING;

const planetName = (id: unknown): string => {
  if (!hasValue(id)) return MISSING;
  const key = String(id);
  const cn = INDIA_PLANET_CN_NAMES[key];
  return cn && cn !== key ? `${cn}（${key}）` : key;
};

const timeRangeText = (row: unknown): string => {
  const rec = asRecord(row);
  const start = text(rec?.start);
  const end = text(rec?.end);
  return start === MISSING && end === MISSING ? MISSING : `${start} ~ ${end}`;
};

const DAY_NIGHT_CN: Record<string, string> = { day: '昼', night: '夜' };

const periodText = (period: unknown): string => {
  if (!hasValue(period)) return MISSING;
  const key = String(period);
  return DAY_NIGHT_CN[key] ? `${DAY_NIGHT_CN[key]}（${key}）` : key;
};

const Section: React.FC<{ testId: string; title: string; children: React.ReactNode }> = ({
  testId,
  title,
  children,
}) => (
  <div data-testid={testId} style={{ marginTop: 10 }}>
    <div className="xuanyu-india-card-note">{title}</div>
    {children}
  </div>
);

const MissingNote: React.FC<{ what: string }> = ({ what }) => (
  <ResultFeedback className="xuanyu-india-card-note" status={<>
    当前盘面暂未生成{what}，请重新排盘。
  </>} />
);

function MuhurtaScrollTable({ headers, children }: { headers: readonly string[]; children: React.ReactNode }) {
  return (
    <SharedTable density="compact" containerProps={{ style: { overflowX: 'auto' } }} className="xuanyu-india-shad-table">
      <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </SharedTable>
  );
}

export const VedicMuhurtaPanel: React.FC<VedicMuhurtaPanelProps> = ({ jyotish }) => {
  const muhurta = asRecord(asRecord(jyotish)?.muhurta);
  const panelHeader = (
    <SharedSectionHeader title={<>Muhurta 择时全量 · 出生须臾 / 30 须臾表 / Hora / Choghadia / Panchaka / Abhijit</>}
      titleAs="h3" titleClassName="xuanyu-info-card-title" />
  );

  if (!muhurta) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-muhurta-panel">
        {panelHeader}
        <ResultFeedback className="xuanyu-india-card-note" status={<>当前盘面暂未生成 Muhurta 择时数据，请重新排盘。</>} />
      </SharedCard>
    );
  }

  const birth = asRecord(muhurta.birthMuhurta);
  const table = asRecord(muhurta.muhurtaTable);
  const hora = asRecord(muhurta.horaTable);
  const choghadia = asRecord(muhurta.choghadia);
  const panchaka = asRecord(muhurta.panchaka);
  const abhijit = asRecord(muhurta.abhijit);

  const periods: Array<{ key: 'day' | 'night'; label: string }> = [
    { key: 'day', label: '昼 15 须臾' },
    { key: 'night', label: '夜 15 须臾' },
  ];

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-muhurta-panel">
      {panelHeader}

      {hasValue(muhurta.vedicDate) && <div className="xuanyu-india-card-note" data-testid="muhurta-vedic-day">
        出生吠陀日：{text(muhurta.vedicDate)} · {weekdayText(muhurta.vedicWeekday)}。以日出为日界，日出前沿用前一天。
      </div>}

      <Section testId="muhurta-birth-section" title="出生须臾 Birth Muhurta">
        {!birth ? (
          <MissingNote what="出生须臾" />
        ) : (
          <>
            <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
              <tbody>
                <tr>
                  <td>时段</td>
                  <td data-testid="muhurta-birth-period">{periodText(birth.period)}</td>
                </tr>
                <tr>
                  <td>须臾序号</td>
                  <td data-testid="muhurta-birth-index">{text(birth.index)}</td>
                </tr>
                <tr>
                  <td>名称</td>
                  <td data-testid="muhurta-birth-name">
                    <strong className="xuanyu-india-emph">{text(birth.name)}</strong>
                    {hasValue(birth.nameEn) ? ` · ${birth.nameEn}` : ''}
                  </td>
                </tr>
                <tr>
                  <td>主神</td>
                  <td data-testid="muhurta-birth-lord">{text(birth.lord)}</td>
                </tr>
                <tr>
                  <td>吉凶</td>
                  <td data-testid="muhurta-birth-nature">{natureText(birth.nature)}</td>
                </tr>
                <tr>
                  <td>起点 JD</td>
                  <td data-testid="muhurta-birth-startJd">{jdText(birth.startJd)}</td>
                </tr>
                <tr>
                  <td>终点 JD</td>
                  <td data-testid="muhurta-birth-endJd">{jdText(birth.endJd)}</td>
                </tr>
              </tbody>
            </SharedTable>
            {birth.isAbhijit === true && (
              <div className="xuanyu-india-card-note" data-testid="muhurta-birth-abhijit">
                Abhijit 须臾 · {birth.abhijitAuspicious === false ? '周三不取吉' : birth.abhijitAuspicious === true ? '本吠陀日取吉' : '吉否待定'}
              </div>
            )}
          </>
        )}
      </Section>

      <Section testId="muhurta-table-section" title="30 须臾表（昼/夜各 15）">
        {!table ? (
          <MissingNote what="须臾表" />
        ) : (
          periods.map(({ key, label }) => {
            const rows = Array.isArray(table[key]) ? asRecordArray(table[key]) : null;
            if (!rows) {
              return (
                <div key={key} data-testid={`muhurta-${key}-missing`}>
                  <div className="xuanyu-india-card-note">{label}</div>
                  <ResultFeedback className="xuanyu-india-card-note" status={<>当前盘面暂未生成{label}数据。</>} />
                </div>
              );
            }
            return (
              <div key={key} style={{ marginTop: 4 }}>
                <div className="xuanyu-india-card-note">{label}</div>
                <MuhurtaScrollTable headers={['#', '名称', '梵名', '主神', '吉凶']}>
                  {rows.map((row, index) => (
                    <tr key={String(hasValue(row.index) ? row.index : index)} data-testid={`muhurta-${key}-${String(hasValue(row.index) ? row.index : index + 1)}`}>
                      <td>{text(row.index)}</td>
                      <td>{text(row.name)}{row.isAbhijit === true ? '（Abhijit）' : ''}</td>
                      <td>{text(row.nameEn)}</td>
                      <td>{text(row.lord)}</td>
                      <td>{natureText(row.nature)}</td>
                    </tr>
                  ))}
                </MuhurtaScrollTable>
              </div>
            );
          })
        )}
      </Section>

      <Section testId="muhurta-hora-section" title="Hora 昼夜时（各 12 段）">
        {!hora || !Array.isArray(hora.rows) ? (
          <MissingNote what="Hora 表" />
        ) : (
          <>
            <div className="xuanyu-india-card-note" data-testid="muhurta-hora-weekday">
              值日：{weekdayText(hora.weekday)}
            </div>
            <MuhurtaScrollTable headers={['#', '时段', '主曜', '起止']}>
              {asRecordArray(hora.rows).map((row, index) => (
                <tr key={String(hasValue(row.index) ? row.index : index)} data-testid={`hora-${String(hasValue(row.index) ? row.index : index + 1)}`}>
                  <td>{text(row.index)}</td>
                  <td>{periodText(row.period)}</td>
                  <td>{hasValue(row.lordCN) ? `${row.lordCN}（${text(row.lord)}）` : planetName(row.lord)}</td>
                  <td>{timeRangeText(row)}</td>
                </tr>
              ))}
            </MuhurtaScrollTable>
          </>
        )}
      </Section>

      <Section testId="muhurta-choghadia-section" title="Choghadia 昼夜八段">
        {!choghadia || !Array.isArray(choghadia.rows) ? (
          <MissingNote what="Choghadia 表" />
        ) : (
          <>
            <div className="xuanyu-india-card-note" data-testid="muhurta-choghadia-weekday">
              值日：{weekdayText(choghadia.weekday)}
            </div>
            <MuhurtaScrollTable headers={['#', '时段', '名称', '吉凶', '主曜', '起止']}>
              {asRecordArray(choghadia.rows).map((row, index) => (
                <tr key={`${String(row.period ?? '')}-${String(hasValue(row.index) ? row.index : index)}`} data-testid={`choghadia-${String(hasValue(row.index) ? row.index : index + 1)}`}>
                  <td>{text(row.index)}</td>
                  <td>{periodText(row.period)}</td>
                  <td>{text(row.cn)}{hasValue(row.key) ? `（${row.key}）` : ''}</td>
                  <td>{natureText(row.nature)}</td>
                  <td>{planetName(row.planet)}</td>
                  <td>{timeRangeText(row)}</td>
                </tr>
              ))}
            </MuhurtaScrollTable>
          </>
        )}
      </Section>

      <Section testId="muhurta-panchaka-section" title="Panchaka 五忌">
        {!panchaka ? (
          <MissingNote what="Panchaka 判定" />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
            <tbody>
              <tr>
                <td>余数</td>
                <td data-testid="muhurta-panchaka-remainder">{text(panchaka.remainder)}</td>
              </tr>
              <tr>
                <td>成局</td>
                <td data-testid="muhurta-panchaka-flag">{boolText(panchaka.isPanchaka)}</td>
              </tr>
              <tr>
                <td>忌类</td>
                <td data-testid="muhurta-panchaka-type">{text(panchaka.type)}</td>
              </tr>
              <tr>
                <td>读数</td>
                <td data-testid="muhurta-panchaka-label">
                  <strong className="xuanyu-india-emph">{text(panchaka.typeLabel)}</strong>
                </td>
              </tr>
              <tr>
                <td>说明</td>
                <td data-testid="muhurta-panchaka-note">{text(panchaka.note)}</td>
              </tr>
            </tbody>
          </SharedTable>
        )}
      </Section>

      <Section testId="muhurta-abhijit-section" title="Abhijit 至吉须臾">
        {!abhijit ? (
          <MissingNote what="Abhijit 吉时" />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
            <tbody>
              <tr>
                <td>须臾序号</td>
                <td data-testid="muhurta-abhijit-index">{text(abhijit.muhurtaIndex)}</td>
              </tr>
              <tr>
                <td>通用吉</td>
                <td data-testid="muhurta-abhijit-auspicious">{boolText(abhijit.auspicious)}</td>
              </tr>
              <tr>
                <td>说明</td>
                <td data-testid="muhurta-abhijit-note">{text(abhijit.note)}</td>
              </tr>
            </tbody>
          </SharedTable>
        )}
      </Section>

      <div className="xuanyu-india-card-note">
        所有须臾 / Hora / Choghadia 窗口均按真实日出日落切分，暂缺项不显示推测时刻。
      </div>
    </SharedCard>
  );
};
