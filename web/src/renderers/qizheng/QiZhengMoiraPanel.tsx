import { Input } from '@/components/ui/input';
import { InspectorTabStrip } from '@/components/workbench/InspectorTabStrip';
import { Search } from 'lucide-react';
import React, { useId, useMemo, useState } from 'react';
import { filterQizhengPatternDisplay } from '../../platform/qizheng/qizhengMoiraRules';
import { QiZhengGuolaoAncientPanel } from './QiZhengGuolaoAncientPanel';
import { QiZhengInspectorCard } from './QiZhengInspectorCard';
import type { MoiraYearContext } from './qizhengMoiraStudy';
import { guolaoShenShaTip } from './qizhengMoiraTables';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import type { QizhengDisplayConfig, QizhengParams, QizhengRecord } from './qizhengTypes';
import {
  QIZHENG_TAB_GROUPS,
  contractValueText,
  type QiZhengTab,
  type QiZhengTabGroupDef,
} from './qizhengMoiraPanelHelpers';
import { useQizhengMoiraPanelData } from './useQizhengMoiraPanelData';
import { QiZhengMoiraOverviewTab } from './QiZhengMoiraOverviewAndStarsTabs';
import { QiZhengMoiraPalaceTab, QiZhengMoiraStarsTab } from './QiZhengMoiraStarsAndPalaceTabs';
import {
  QiZhengMoiraLimitsTab,
  QiZhengMoiraMansionsTab,
  QiZhengMoiraTransitTab,
} from './QiZhengMoiraLimitsAndTransitTabs';
import {
  QiZhengMoiraAspectsTab,
  QiZhengMoiraElectionTab,
  QiZhengMoiraJudgmentTab,
  QiZhengMoiraPatternTab,
} from './QiZhengMoiraPatternAndJudgmentTabs';

export type { QiZhengTab } from './qizhengMoiraPanelHelpers';

export interface QiZhengMoiraPanelProps {
  rootValue?: unknown;
  value?: unknown;
  params?: QizhengParams | QizhengRecord | null;
  transitParams?: QizhengParams | QizhengRecord | null;
  display?: QizhengDisplayConfig | QizhengRecord;
  fields?: QizhengRecord;
  moiraChart?: unknown;
  transitValue?: unknown;
  transitEnabled?: boolean;
  transitLoading?: boolean;
  transitIssue?: string;
  birthYearStars?: MoiraYearContext;
  transitYearStars?: MoiraYearContext;
  snapshotSourceSignature?: string;
  electionReading?: React.ReactNode;
  studyTab?: QiZhengTab | null;
  onStudyTabChange?: (value: QiZhengTab) => void;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget | null) => void;
  onAskAi?: (prompt: string) => void;
  hideInspector?: boolean;
}

export const QiZhengMoiraPanel: React.FC<QiZhengMoiraPanelProps> = ({
  rootValue: rawRootValue, value, params, transitParams, display = {}, fields, moiraChart,
  transitValue, transitEnabled, transitLoading, transitIssue, birthYearStars, transitYearStars,
  snapshotSourceSignature, electionReading, studyTab, onStudyTabChange,
  selectedTarget = null, onSelectTarget, onAskAi, hideInspector = false,
}) => {
  const data = useQizhengMoiraPanelData({
    rawRootValue, value, params, transitParams, display, fields, moiraChart, transitValue, snapshotSourceSignature,
  });

  const tabId = useId();
  const [localTab, setLocalTab] = useState<QiZhengTab | null>(null);
  const [patternDisplayLevel, setPatternDisplayLevel] = useState<number>(5);
  const [patternFilter, setPatternFilter] = useState<'all' | 'good' | 'bad'>('all');
  const [godQuery, setGodQuery] = useState('');
  const [godToneFilter, setGodToneFilter] = useState<'all' | '吉' | '凶' | '中'>('all');

  const selectedTab = studyTab ?? localTab;
  const kinStyle = params?.chartStyle === 'qizhengkin' || params?.chartStyle === 'vertical';
  const visibleGroups = useMemo<QiZhengTabGroupDef[]>(() => {
    const base = QIZHENG_TAB_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !kinStyle ||
          ((item.value !== 'gods' || display.showShensha !== false) &&
            (item.value !== 'judgment' || display.showZhangguo !== false)),
      ),
    })).filter((group) => group.items.length > 0);
    return electionReading
      ? [{ key: 'pick', label: '择日', items: [{ value: 'pick', label: '天星择日' }] }, ...base]
      : base;
  }, [kinStyle, display.showShensha, display.showZhangguo, electionReading]);

  const tabs = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);
  const activeTab: QiZhengTab =
    selectedTab && tabs.some((tab) => tab.value === selectedTab) ? selectedTab : (tabs[0]?.value ?? 'overview');
  const activeGroup =
    visibleGroups.find((g) => g.items.some((item) => item.value === activeTab)) ?? visibleGroups[0];
  const handleSelectLeafTab = (next: QiZhengTab) => {
    if (onStudyTabChange) onStudyTabChange(next);
    else setLocalTab(next);
  };

  const filteredShenshaNames = useMemo(() => {
    const q = godQuery.trim().toLowerCase();
    return data.shenshaNames.filter((god) => {
      const tip = guolaoShenShaTip(god);
      if (godToneFilter !== 'all') {
        if (godToneFilter === '吉' && !tip.includes('吉')) return false;
        if (godToneFilter === '凶' && !tip.includes('凶')) return false;
        if (godToneFilter === '中' && (tip.includes('吉') || tip.includes('凶'))) return false;
      }
      if (!q) return true;
      return `${god} ${tip}`.toLowerCase().includes(q);
    });
  }, [data.shenshaNames, godQuery, godToneFilter]);

  const filteredPatternHits = useMemo(() => {
    const leveled = filterQizhengPatternDisplay(data.patternHits, patternDisplayLevel);
    return patternFilter === 'all' ? leveled : leveled.filter((hit) => hit.level === patternFilter);
  }, [data.patternHits, patternDisplayLevel, patternFilter]);

  return (
    <div className="xuanyu-guolao-moira-panel qizheng-pro-panel">
      {data.effectiveNatal && <span aria-label="七政本命盘已取数" style={{ display: 'none' }} />}
      <div className="qizheng-tab-header qizheng-pro-tab-header">
        <div className="qizheng-pro-group-tablist">
          <InspectorTabStrip<string>
            aria-label="七政判读主类"
            variant="auto"
            shape="rounded"
            value={activeGroup?.key ?? visibleGroups[0]?.key ?? 'overview'}
            onValueChange={(key) => {
              const target = visibleGroups.find((g) => g.key === key);
              if (target?.items[0]) handleSelectLeafTab(target.items[0].value);
            }}
            items={visibleGroups.map((group) => ({
              value: group.key,
              label: group.label,
              id: group.items.length === 1 ? `${tabId}-tab-${group.items[0].value}` : undefined,
              controlsId: group.items.length === 1 ? `${tabId}-panel-${group.items[0].value}` : undefined,
            }))}
          />
        </div>
      </div>

      <div className="qizheng-deck-body-stack">
        <div className="qizheng-deck-body-base">
          {tabs.filter((item) => item.value !== activeTab).map((item) => (
            <div key={item.value} id={`${tabId}-panel-${item.value}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${item.value}`} hidden />
          ))}
          <div className="qizheng-tab-content">
            {activeGroup && activeGroup.items.length > 1 && (
              <div className="qizheng-pane-subtabs qizheng-pro-subtabs">
                <InspectorTabStrip<QiZhengTab>
                  aria-label="七政判读页签"
                  variant="sub-segmented"
                  value={activeTab}
                  onValueChange={handleSelectLeafTab}
                  items={activeGroup.items.map((item) => ({
                    value: item.value,
                    label: item.label,
                    id: `${tabId}-tab-${item.value}`,
                    controlsId: `${tabId}-panel-${item.value}`,
                  }))}
                />
              </div>
            )}
            <div id={`${tabId}-panel-${activeTab}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${activeTab}`} tabIndex={0}>
              {data.contract.fallback && (
                <div className="xuanyu-guolao-moira-empty" role="status" aria-label="七政盘面数据不完整">
                  部分盘面数据暂缺，已按可用数据展示；缺失项显示「暂无数据」。
                </div>
              )}
              {data.nativeError && (
                <div className="xuanyu-guolao-moira-empty" role="status" aria-label="七政本命计算暂未完成">
                  本命盘计算暂未完成：{data.nativeError}（星曜、宿度、宫位等缺失项将显示「暂无数据」）
                </div>
              )}
              {activeTab === 'election' && (
                <QiZhengMoiraElectionTab contractPan={data.contractPan} contract={data.contract} rootValue={data.rootValue} params={params} />
              )}
              {activeTab === 'pick' && electionReading}
              {activeTab === 'ancient' && <QiZhengGuolaoAncientPanel rootValue={data.rootValue ?? undefined} />}
              {activeTab === 'overview' && (
                <QiZhengMoiraOverviewTab facts={data.facts} overview={data.overview} kinStyle={kinStyle} display={display} />
              )}
              {activeTab === 'stars' && (
                <QiZhengMoiraStarsTab
                  fullSource={data.fullSource} natalPlanets={data.natalPlanets} huayao={data.huayao}
                  birthYearStars={birthYearStars} transitYearStars={transitYearStars} display={display}
                  selectedTarget={selectedTarget} onSelectTarget={onSelectTarget}
                />
              )}
              {activeTab === 'palace' && <QiZhengMoiraPalaceTab facts={data.facts} />}
              {activeTab === 'gods' && (
                <div className="qizheng-tab-pane">
                  <div className="xuanyu-guolao-moira-section" aria-label="神煞">
                    <div className="xuanyu-guolao-moira-section-title">神煞全表（吉 / 凶 / 平）</div>
                    {data.contractPan ? (
                      data.contract.shenshaItems.length ? (
                        <div className="qizheng-gods-list">
                          {Object.entries(data.contract.shenshaBranchMap).map(([branch, names]) => (
                            <div className="qizheng-god-item" key={`contract-god-${branch}`}>
                              <div className="qizheng-god-name">{branch}支（{names.length}）</div>
                              <div className="qizheng-god-desc">{contractValueText(names)}</div>
                            </div>
                          ))}
                        </div>
                      ) : <div className="xuanyu-guolao-moira-empty">暂无数据</div>
                    ) : data.shenshaNames.length > 0 ? (
                      <>
                        <div className="qizheng-gods-toolbar">
                          <div className="qizheng-search-box">
                            <Search size={13} aria-hidden="true" className="qizheng-search-icon" />
                            <Input
                              unstyled type="search" className="qizheng-search-input"
                              aria-label="搜索神煞名称或释义" placeholder="搜索神煞（如：禄勋 / 驿马 / 劫杀）…"
                              value={godQuery} onChange={(e) => setGodQuery(e.target.value)}
                            />
                          </div>
                          <div className="qizheng-filter-pills" role="group" aria-label="神煞吉凶筛选">
                            {(['all', '吉', '凶', '中'] as const).map((tone) => (
                              <button
                                key={tone} type="button"
                                className={`qizheng-filter-pill ${godToneFilter === tone ? 'is-active' : ''}`}
                                aria-pressed={godToneFilter === tone}
                                onClick={() => setGodToneFilter(tone)}
                              >
                                {tone === 'all' ? `全部 (${data.shenshaNames.length})` : tone === '吉' ? '吉神' : tone === '凶' ? '凶煞' : '中性'}
                              </button>
                            ))}
                          </div>
                        </div>
                        {filteredShenshaNames.length > 0 ? (
                          <div className="qizheng-gods-list">
                            {filteredShenshaNames.map((god) => (
                              <div className="qizheng-god-item" key={`god-card-${god}`}>
                                <div className="qizheng-god-name">{god}</div>
                                <div className="qizheng-god-desc">{guolaoShenShaTip(god)}</div>
                              </div>
                            ))}
                          </div>
                        ) : <div className="xuanyu-guolao-moira-empty">未找到匹配「{godQuery}」的神煞条目。</div>}
                      </>
                    ) : <div className="xuanyu-guolao-moira-empty">暂无数据（当前暂未生成神煞数据）。</div>}
                  </div>
                </div>
              )}
              {activeTab === 'limits' && <QiZhengMoiraLimitsTab contractPan={data.contractPan} contract={data.contract} facts={data.facts} />}
              {activeTab === 'judgment' && (
                <QiZhengMoiraJudgmentTab
                  contractPan={data.contractPan} contract={data.contract} facts={data.facts}
                  aspectsList={data.aspectsList} shenshaNames={data.shenshaNames}
                />
              )}
              {activeTab === 'transit' && (
                <QiZhengMoiraTransitTab
                  contractPan={data.contractPan} contract={data.contract} facts={data.facts} fullSource={data.fullSource}
                  transitParams={transitParams} transitEnabled={transitEnabled} transitLoading={transitLoading}
                  transitIssue={transitIssue} transitError={data.transitError} transitPlanets={data.transitPlanets}
                />
              )}
              {activeTab === 'mansions' && (
                <QiZhengMoiraMansionsTab
                  contractPan={data.contractPan} contract={data.contract} fullSource={data.fullSource}
                  natalPlanets={data.natalPlanets} nativeSu28={data.nativeSu28} stellar={data.stellar}
                />
              )}
              {activeTab === 'pattern' && (
                <QiZhengMoiraPatternTab
                  patternResult={data.patternResult} patternHits={data.patternHits} filteredPatternHits={filteredPatternHits}
                  patternDisplayLevel={patternDisplayLevel} onPatternDisplayLevelChange={setPatternDisplayLevel}
                  patternFilter={patternFilter} onPatternFilterChange={setPatternFilter} onAskAi={onAskAi}
                />
              )}
              {activeTab === 'aspects' && (
                <QiZhengMoiraAspectsTab
                  coordinateNotice={data.coordinateNotice} aspectsList={data.aspectsList}
                  natalPlanets={data.natalPlanets} onSelectTarget={onSelectTarget}
                />
              )}
            </div>
          </div>
        </div>

        {selectedTarget && onSelectTarget && !hideInspector && (
          <div className="qizheng-deck-inspector-layer">
            <QiZhengInspectorCard
              target={selectedTarget} mode="pro" fourRoles={data.fourRoles} aspects={data.aspectsList}
              onClose={() => onSelectTarget(null)} onAskAi={onAskAi}
            />
          </div>
        )}
      </div>
    </div>
  );
};
