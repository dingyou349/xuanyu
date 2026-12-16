import React, { useMemo, useState } from 'react';
import { BookOpen, Compass, Clock } from 'lucide-react';
import { StudioReadingDeck } from '../../components/workbench/StudioReadingDeck';
import {
  buildVedicPlanetSummaryList,
  extractVedicBigFour,
  VEDIC_GLOSSARY_ITEMS,
} from './vedicPlainGuide';
import {
  dashaKeyToPlanetId,
  findNativeDashaBlock,
  readDashaLordKey,
  readDashaLordLabel,
} from './vedicPlainGuideData';
import { calculateVimshottariDasha, formatDuration } from './vedicDashaHelper';
import { VedicPlainOverviewTab } from './VedicPlainOverviewTab';
import { asChartObject, asRecord, asRecordArray, asString } from './vedicTypes';

export type VedicPlainTab = 'overview' | 'dasha' | 'glossary';

export interface VedicPlainDeckProps {
  chartObj: unknown;
  ascSignNumber: number;
  birthDate?: string;
  birthTime?: string;
  birthZone?: unknown;
  selectedPlanetId?: string | null;
  onFocusPlanet: (planetId: string) => void;
  onSwitchToPro: () => void;
  onAskAi?: (prompt: string) => void;
}

interface PlainAntarRow {
  planetId: string;
  lordCn: string;
  range: string;
  active: boolean;
}

interface PlainDashaRow {
  idx: number;
  planetId: string;
  lordCn: string;
  lordEn: string;
  range: string;
  yearsText: string;
  active: boolean;
  antars: PlainAntarRow[];
}

export const VedicPlainDeck: React.FC<VedicPlainDeckProps> = ({
  chartObj,
  ascSignNumber,
  birthDate,
  birthTime,
  birthZone,
  selectedPlanetId,
  onFocusPlanet,
  onSwitchToPro,
  onAskAi,
}) => {
  const [tab, setTab] = useState<VedicPlainTab>('overview');
  const [expandedMahaIdx, setExpandedMahaIdx] = useState<number | null>(null);

  const bigFour = useMemo(
    () => extractVedicBigFour(chartObj, ascSignNumber, birthDate, birthTime, birthZone),
    [chartObj, ascSignNumber, birthDate, birthTime, birthZone],
  );

  const planetRows = useMemo(
    () => buildVedicPlanetSummaryList(chartObj, ascSignNumber),
    [chartObj, ascSignNumber],
  );

  const dashaRows = useMemo<PlainDashaRow[]>(() => {
    const jyotish = asRecord(asChartObject(chartObj).jyotish);
    const native = findNativeDashaBlock(jyotish?.dasha);
    const nativeMahas = asRecordArray(native?.mahadashas);
    if (nativeMahas.length > 0) {
      return nativeMahas.map((m, idx) => {
        const key = readDashaLordKey(m.lord);
        const pid = dashaKeyToPlanetId(key);
        return {
          idx,
          planetId: pid,
          lordCn: asString(m.lordLabel) || readDashaLordLabel(m.lord, key),
          lordEn: key,
          range: m.start && m.end ? `${String(m.start).slice(0, 10)} ~ ${String(m.end).slice(0, 10)}` : formatDuration(Number(m.years || 0)),
          yearsText: formatDuration(Number(m.years || 0)),
          active: Boolean(m.active),
          antars: asRecordArray(m.antardashas).map((sub) => {
            const skey = readDashaLordKey(sub.lord);
            const spid = dashaKeyToPlanetId(skey);
            return {
              planetId: spid,
              lordCn: asString(sub.lordLabel) || readDashaLordLabel(sub.lord, skey),
              range: sub.start && sub.end ? `${String(sub.start).slice(0, 10)} ~ ${String(sub.end).slice(0, 10)}` : formatDuration(Number(sub.years || 0)),
              active: Boolean(sub.active),
            };
          }),
        };
      });
    }
    if (!birthDate || !birthTime) return [];
    try {
      const calc = calculateVimshottariDasha(chartObj, `${birthDate} ${birthTime}`, 365.25);
      if (!calc) return [];
      return calc.items.map((item, idx) => ({
        idx,
        planetId: dashaKeyToPlanetId(item.lord.key),
        lordCn: item.lord.label,
        lordEn: item.lord.en,
        range: `${item.startStr} ~ ${item.endStr}`,
        yearsText: formatDuration(item.years),
        active: item.active,
        antars: (item.antardashas || []).map((sub) => ({
          planetId: dashaKeyToPlanetId(sub.lord.key),
          lordCn: sub.lord.label,
          range: `${sub.startStr} ~ ${sub.endStr}`,
          active: sub.active,
        })),
      }));
    } catch {
      return [];
    }
  }, [chartObj, birthDate, birthTime, birthZone]);

  const { activeYogas, yogaTotal } = useMemo(() => {
    const jyotish = asRecord(asChartObject(chartObj).jyotish);
    const yogas = asRecord(jyotish?.yogas);
    const items = asRecordArray(yogas?.items);
    const summary = asRecord(yogas?.summary);
    return {
      activeYogas: items.slice(0, 12),
      yogaTotal: summary?.total ?? items.slice(0, 12).length,
    };
  }, [chartObj]);

  const aiQuickPrompts = useMemo(() => {
    const lagnaText = bigFour.lagna ? `上升${bigFour.lagna.signName}` : '上升命宫';
    const moonText = bigFour.moon ? `月亮${bigFour.moon.signName}` : '月亮星座';
    const nakText = bigFour.nakshatra ? `本命星宿${bigFour.nakshatra.zhName}（${bigFour.nakshatra.name}）` : '二十七宿';
    const dashaText = bigFour.currentDasha
      ? `当前「${bigFour.currentDasha.mahaLabel}大运${bigFour.currentDasha.antarLabel ? ` · ${bigFour.currentDasha.antarLabel}小运` : ''}」`
      : '当前大运';
    return [
      {
        label: '命格底色与天赋',
        prompt: `请用通俗易懂的中文解读我的印度占星命盘：${lagnaText}、${moonText}、${nakText}，我最突出的天赋优势与需要避免的性格盲点是什么？`,
      },
      {
        label: '当前大运与近三年节奏',
        prompt: `结合我的印度占星命盘，详细解读${dashaText}的主题重点，近 1–3 年适合发力还是稳守，有哪些关键节点？`,
      },
      {
        label: '感情婚姻与 D9 线索',
        prompt: `请结合我的印度占星本命盘（D1）与九分婚姻福德盘（D9），解析感情模式、理想伴侣特质与亲密关系经营建议。`,
      },
      {
        label: '事业财富与破局方向',
        prompt: `请结合印度占星第 2、10、11 宫与 D10 事业盘线索，分析我适合的行业赛道路线、赚钱方式与财富积累节奏。`,
      },
    ];
  }, [bigFour]);

  return (
    <StudioReadingDeck<VedicPlainTab>
      className="vedic-plain-deck"
      testId="vedic-plain-deck"
      tabsAriaLabel="印占简明解读页签"
      activeTab={tab}
      onTabChange={setTab}
      tabs={[
        {
          value: 'overview',
          label: (
            <span className="inline-flex items-center gap-1">
              <Compass size={14} aria-hidden="true" />
              <span>命盘总览</span>
            </span>
          ),
        },
        {
          value: 'dasha',
          label: (
            <span className="inline-flex items-center gap-1">
              <Clock size={14} aria-hidden="true" />
              <span>大运走势</span>
            </span>
          ),
        },
        {
          value: 'glossary',
          label: (
            <span className="inline-flex items-center gap-1">
              <BookOpen size={14} aria-hidden="true" />
              <span>格局词典</span>
            </span>
          ),
        },
      ]}
      proSwitchPrompt={{
        text: '解锁 Parāśara / KP / Jaimini 全 17 项、2×2 分盘、全吉盘与三旗盘',
        buttonLabel: '切换专业研盘',
        onSwitch: onSwitchToPro,
      }}
    >
      <div className="vedic-plain-body">
        {tab === 'overview' && (
          <VedicPlainOverviewTab
            bigFour={bigFour}
            planetRows={planetRows}
            selectedPlanetId={selectedPlanetId}
            aiQuickPrompts={aiQuickPrompts}
            onFocusPlanet={onFocusPlanet}
            onOpenDashaTab={() => setTab('dasha')}
            onAskAi={onAskAi}
          />
        )}

        {tab === 'dasha' && (
          <div className="vedic-plain-stack">
            <section className="vedic-plain-card">
              <div className="vedic-plain-card-head">
                <h3>120 年大运时间轴</h3>
                <span className="vedic-plain-hint">点大运行可展开小运并聚焦盘面</span>
              </div>
              {dashaRows.length === 0 ? (
                <p className="vedic-plain-empty">本次排盘未返回可展开的大运数据。</p>
              ) : (
                <div className="vedic-plain-dasha-list">
                  {dashaRows.map((row) => {
                    const isOpen = expandedMahaIdx === row.idx || (expandedMahaIdx === null && row.active);
                    return (
                      <div key={`${row.lordEn}-${row.idx}`} className={`vedic-plain-dasha-item ${row.active ? 'is-current' : ''}`}>
                        <button
                          type="button"
                          className="vedic-plain-dasha-trigger"
                          onClick={() => {
                            setExpandedMahaIdx(isOpen ? -1 : row.idx);
                            onFocusPlanet(row.planetId);
                          }}
                        >
                          <span className="vedic-pd-lord">
                            <strong>{row.lordCn}大运</strong>
                            <em>{row.lordEn}</em>
                            {row.active && <span className="vedic-current-badge">当前</span>}
                          </span>
                          <span className="vedic-pd-meta">
                            <span>{row.range}</span>
                            <em>{row.yearsText}</em>
                          </span>
                        </button>
                        {isOpen && row.antars.length > 0 && (
                          <div className="vedic-plain-antar-list">
                            {row.antars.map((sub, sIdx) => (
                              <button
                                key={`${sub.lordCn}-${sIdx}`}
                                type="button"
                                className={`vedic-plain-antar-row ${sub.active ? 'is-current' : ''}`}
                                onClick={() => onFocusPlanet(sub.planetId)}
                              >
                                <span>
                                  {row.lordCn} / <strong>{sub.lordCn}</strong>
                                  {sub.active && <em className="vedic-current-dot"> · 当下</em>}
                                </span>
                                <span className="vedic-pa-range">{sub.range}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'glossary' && (
          <div className="vedic-plain-stack">
            <section className="vedic-plain-card" aria-label="格局速览">
              <div className="vedic-plain-card-head">
                <h3>本盘格局（Yoga）</h3>
                <span className="vedic-plain-hint">
                  {activeYogas.length > 0 ? `已命中 ${String(yogaTotal)} 项` : '暂无命中'}
                </span>
              </div>
              {activeYogas.length > 0 ? (
                <div className="vedic-yoga-plain-list">
                  {activeYogas.map((yoga, idx) => {
                    const title = asString(yoga.zhName) || asString(yoga.name) || '未命名格局';
                    const category = asString(yoga.category);
                    const desc = asString(yoga.zhDesc) || asString(yoga.description) || asString(yoga.effect);
                    return (
                      <div key={`${String(yoga.name || yoga.id || idx)}-${idx}`} className="vedic-yoga-plain-item">
                        <div className="vedic-yoga-plain-head">
                          <strong>{title}</strong>
                          {category && <span className="vedic-mini-tag">{category}</span>}
                        </div>
                        {desc && <p>{desc}</p>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="vedic-plain-empty">本盘暂未检出符合条件的 Yoga 格局条目。</p>
              )}
            </section>

            <section className="vedic-plain-card" aria-label="一分钟印占词典">
              <div className="vedic-plain-card-head">
                <h3>一分钟读懂印度占星</h3>
              </div>
              <div className="vedic-glossary-list">
                {VEDIC_GLOSSARY_ITEMS.map((item) => (
                  <details key={item.term} className="vedic-glossary-item">
                    <summary>
                      <strong>{item.term}</strong>
                      <span>{item.en}</span>
                    </summary>
                    <p>{item.brief}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </StudioReadingDeck>
  );
};
