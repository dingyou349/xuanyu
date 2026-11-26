import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { INDIA_PLANET_CN_NAMES } from './vedicConstants';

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
  jyotish?: any;
}

const MISSING = '未取数';

const hasValue = (value: any): boolean => value !== undefined && value !== null && value !== '';

const text = (value: any): string => (hasValue(value) ? String(value) : MISSING);

/** 原生吉凶枚举键的中文读数；键缺省时回退显示原生键本身。 */
const NATURE_CN: Record<string, string> = {
  auspicious: '吉',
  inauspicious: '凶',
  mixed: '吉凶参半',
  good: '吉',
  bad: '凶',
};

const natureText = (nature: any): string => {
  if (!hasValue(nature)) return MISSING;
  const key = String(nature);
  return NATURE_CN[key] ? `${NATURE_CN[key]} ${key}` : key;
};

const boolText = (value: any): string => (typeof value === 'boolean' ? (value ? '是' : '否') : MISSING);

/** 原生 weekday 索引：0=星期日 … 6=星期六（Rust BirthTime::weekday 与 vara 同口径）。 */
const WEEKDAY_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const weekdayText = (weekday: any): string => {
  if (typeof weekday !== 'number' || !Number.isFinite(weekday)) return MISSING;
  const label = WEEKDAY_CN[weekday];
  return label ? `${label}（weekday ${weekday}）` : `weekday ${weekday}`;
};

const jdText = (value: any): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : MISSING;

const planetName = (id: any): string => {
  if (!hasValue(id)) return MISSING;
  const key = String(id);
  const cn = INDIA_PLANET_CN_NAMES[key];
  return cn && cn !== key ? `${cn}（${key}）` : key;
};

const timeRangeText = (row: any): string => {
  const start = text(row?.start);
  const end = text(row?.end);
  return start === MISSING && end === MISSING ? MISSING : `${start} ~ ${end}`;
};

const DAY_NIGHT_CN: Record<string, string> = { day: '昼', night: '夜' };

const periodText = (period: any): string => {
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
    <div className="horosa-india-card-note">{title}</div>
    {children}
  </div>
);

const MissingNote: React.FC<{ what: string }> = ({ what }) => (
  <ResultFeedback className="horosa-india-card-note" status={<>
    本次排盘未返回原生 {what}，未取数。
  </>} />
);

export const VedicMuhurtaPanel: React.FC<VedicMuhurtaPanelProps> = ({ jyotish }) => {
  const muhurta = jyotish?.muhurta && typeof jyotish.muhurta === 'object' ? jyotish.muhurta : null;

  if (!muhurta) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-muhurta-panel">
        <SharedSectionHeader title={<>
          Muhurta 择时全量 · 出生须臾 / 30 须臾表 / Hora / Choghadia / Panchaka / Abhijit
        </>} titleAs="h3" titleClassName="horosa-info-card-title" />
        <ResultFeedback className="horosa-india-card-note" status={<>
          本次排盘未返回原生择时数据（jyotish.muhurta 缺失），未取数。
        </>} />
      </SharedCard>
    );
  }

  const birth = muhurta.birthMuhurta && typeof muhurta.birthMuhurta === 'object' ? muhurta.birthMuhurta : null;
  const table = muhurta.muhurtaTable && typeof muhurta.muhurtaTable === 'object' ? muhurta.muhurtaTable : null;
  const hora = muhurta.horaTable && typeof muhurta.horaTable === 'object' ? muhurta.horaTable : null;
  const choghadia = muhurta.choghadia && typeof muhurta.choghadia === 'object' ? muhurta.choghadia : null;
  const panchaka = muhurta.panchaka && typeof muhurta.panchaka === 'object' ? muhurta.panchaka : null;
  const abhijit = muhurta.abhijit && typeof muhurta.abhijit === 'object' ? muhurta.abhijit : null;

  const periods: Array<{ key: 'day' | 'night'; label: string }> = [
    { key: 'day', label: '昼 15 须臾' },
    { key: 'night', label: '夜 15 须臾' },
  ];

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-muhurta-panel">
      <SharedSectionHeader title={<>
        Muhurta 择时全量 · 出生须臾 / 30 须臾表 / Hora / Choghadia / Panchaka / Abhijit
      </>} titleAs="h3" titleClassName="horosa-info-card-title" />

      {hasValue(muhurta.vedicDate) && <div className="horosa-india-card-note" data-testid="muhurta-vedic-day">
        出生吠陀日：{text(muhurta.vedicDate)} · {weekdayText(muhurta.vedicWeekday)}。以日出为日界，日出前沿用前一天。
      </div>}

      <Section testId="muhurta-birth-section" title="出生须臾 Birth Muhurta（原生 birthMuhurta）">
        {!birth ? (
          <MissingNote what="出生须臾（muhurta.birthMuhurta）" />
        ) : (
          <>
            <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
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
                    <strong className="horosa-india-emph">{text(birth.name)}</strong>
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
              <div className="horosa-india-card-note" data-testid="muhurta-birth-abhijit">
                Abhijit 须臾 · {birth.abhijitAuspicious === false ? '周三不取吉' : birth.abhijitAuspicious === true ? '本吠陀日取吉' : '吉否未取数'}
              </div>
            )}
          </>
        )}
      </Section>

      <Section testId="muhurta-table-section" title="30 须臾表（昼/夜各 15，原生 muhurtaTable）">
        {!table ? (
          <MissingNote what="须臾表（muhurta.muhurtaTable）" />
        ) : (
          periods.map(({ key, label }) => {
            const rows = Array.isArray(table[key]) ? table[key] : null;
            if (!rows) {
              return (
                <div key={key} data-testid={`muhurta-${key}-missing`}>
                  <div className="horosa-india-card-note">{label}</div>
                  <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回原生{label}数据，未取数。</>} />
                </div>
              );
            }
            return (
              <div key={key} style={{ marginTop: 4 }}>
                <div className="horosa-india-card-note">{label}</div>
                
                  <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>名称</th>
                        <th>梵名</th>
                        <th>主神</th>
                        <th>吉凶</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row: any, index: number) => (
                        <tr key={hasValue(row?.index) ? row.index : index} data-testid={`muhurta-${key}-${hasValue(row?.index) ? row.index : index + 1}`}>
                          <td>{text(row?.index)}</td>
                          <td>{text(row?.name)}{row?.isAbhijit === true ? '（Abhijit）' : ''}</td>
                          <td>{text(row?.nameEn)}</td>
                          <td>{text(row?.lord)}</td>
                          <td>{natureText(row?.nature)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </SharedTable>
                
              </div>
            );
          })
        )}
      </Section>

      <Section testId="muhurta-hora-section" title="Hora 昼夜时（各 12 段，原生 horaTable）">
        {!hora || !Array.isArray(hora.rows) ? (
          <MissingNote what="Hora 表（muhurta.horaTable）" />
        ) : (
          <>
            <div className="horosa-india-card-note" data-testid="muhurta-hora-weekday">
              值日：{weekdayText(hora.weekday)}
            </div>
            
              <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>时段</th>
                    <th>主曜</th>
                    <th>起止</th>
                  </tr>
                </thead>
                <tbody>
                  {hora.rows.map((row: any, index: number) => (
                    <tr key={hasValue(row?.index) ? row.index : index} data-testid={`hora-${hasValue(row?.index) ? row.index : index + 1}`}>
                      <td>{text(row?.index)}</td>
                      <td>{periodText(row?.period)}</td>
                      <td>
                        {hasValue(row?.lordCN)
                          ? `${row.lordCN}（${text(row?.lord)}）`
                          : planetName(row?.lord)}
                      </td>
                      <td>{timeRangeText(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            
          </>
        )}
      </Section>

      <Section testId="muhurta-choghadia-section" title="Choghadia 昼夜八段（原生 choghadia）">
        {!choghadia || !Array.isArray(choghadia.rows) ? (
          <MissingNote what="Choghadia 表（muhurta.choghadia）" />
        ) : (
          <>
            <div className="horosa-india-card-note" data-testid="muhurta-choghadia-weekday">
              值日：{weekdayText(choghadia.weekday)}
            </div>
            
              <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>时段</th>
                    <th>名称</th>
                    <th>吉凶</th>
                    <th>主曜</th>
                    <th>起止</th>
                  </tr>
                </thead>
                <tbody>
                  {choghadia.rows.map((row: any, index: number) => (
                    <tr key={`${row?.period ?? ''}-${hasValue(row?.index) ? row.index : index}`} data-testid={`choghadia-${hasValue(row?.index) ? row.index : index + 1}`}>
                      <td>{text(row?.index)}</td>
                      <td>{periodText(row?.period)}</td>
                      <td>
                        {text(row?.cn)}
                        {hasValue(row?.key) ? `（${row.key}）` : ''}
                      </td>
                      <td>{natureText(row?.nature)}</td>
                      <td>{planetName(row?.planet)}</td>
                      <td>{timeRangeText(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            
          </>
        )}
      </Section>

      <Section testId="muhurta-panchaka-section" title="Panchaka 五忌（原生 panchaka）">
        {!panchaka ? (
          <MissingNote what="Panchaka 判定（muhurta.panchaka）" />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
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
                  <strong className="horosa-india-emph">{text(panchaka.typeLabel)}</strong>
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

      <Section testId="muhurta-abhijit-section" title="Abhijit 至吉须臾（原生 abhijit）">
        {!abhijit ? (
          <MissingNote what="Abhijit 吉时（muhurta.abhijit）" />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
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

      <div className="horosa-india-card-note">
        所有须臾 / Hora / Choghadia 窗口均由原生内核按真实日出日落切分；未取数项不回退示例时刻。
      </div>
    </SharedCard>
  );
};
