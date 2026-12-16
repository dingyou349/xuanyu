import { Slider } from '@/components/ui/slider';
import { Table as SharedTable } from '@/components/ui/table';
import { Sparkles } from 'lucide-react';
import React from 'react';
import type { QizhengPatternResult } from '../../platform/qizheng/qizhengMoiraRules';
import type { moiraAspectRows } from './qizhengAspects';
import type { buildGuolaoMoiraInfoFacts } from './qizhengMoiraTables';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import type { QizhengParams, QizhengRecord } from './qizhengTypes';
import { QiZhengElectionDynamicPanel } from './QiZhengElectionDynamicPanel';
import { QiZhengElectionSnapshotPanel } from './QiZhengElectionSnapshotPanel';
import {
  contractValueText,
  type MoiraContractSections,
  type MoiraNatalPlanetItem,
} from './qizhengMoiraPanelHelpers';

type MoiraFacts = ReturnType<typeof buildGuolaoMoiraInfoFacts>;
type MoiraAspectRow = ReturnType<typeof moiraAspectRows>[number];

export interface QiZhengMoiraElectionTabProps {
  contractPan: QizhengRecord | null;
  contract: MoiraContractSections;
  rootValue: QizhengRecord | null;
  params: QizhengParams | QizhengRecord | null | undefined;
}

export const QiZhengMoiraElectionTab: React.FC<QiZhengMoiraElectionTabProps> = ({
  contractPan,
  contract,
  rootValue,
  params,
}) => (
  <>
    {contractPan && (
      <div className="xuanyu-guolao-moira-section" aria-label="择日">
        <div className="xuanyu-guolao-moira-section-title">
          择日 · {contractValueText(contract.electional?.criteriaName)}
        </div>
        {contract.ratedDates.length ? (
          <>
            <div className="xuanyu-guolao-moira-kv-grid">
              <div className="xuanyu-guolao-moira-kv">
                <span>日期范围</span>
                <strong>
                  {contractValueText(contract.electional?.startDate)} 至{' '}
                  {contractValueText(contract.electional?.endDate)}
                </strong>
              </div>
              <div className="xuanyu-guolao-moira-kv">
                <span>首选日期</span>
                <strong>{contractValueText(contract.electional?.bestDate)}</strong>
              </div>
              <div className="xuanyu-guolao-moira-kv">
                <span>候选日期</span>
                <strong>{contract.ratedDates.length} 日</strong>
              </div>
            </div>
            <SharedTable
              density="compact"
              containerProps={{ className: 'qizheng-table-container' }}
              className="qizheng-data-table"
            >
              <thead>
                <tr>
                  <th>日期</th>
                  <th>星期</th>
                  <th>干支</th>
                  <th>评分</th>
                  <th>吉星</th>
                  <th>忌星</th>
                  <th>宜</th>
                  <th>忌</th>
                </tr>
              </thead>
              <tbody>
                {contract.ratedDates.map((item, idx) => (
                  <tr key={`contract-election-${String(item.date ?? idx)}`}>
                    <td><strong>{contractValueText(item.date)}</strong></td>
                    <td>{contractValueText(item.weekday)}</td>
                    <td>{contractValueText(item.stemBranch)}</td>
                    <td>{contractValueText(item.score)}</td>
                    <td>{contractValueText(item.auspiciousStars)}</td>
                    <td>{contractValueText(item.inauspiciousStars)}</td>
                    <td>{contractValueText(item.suitableFor)}</td>
                    <td>{contractValueText(item.avoid)}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          </>
        ) : (
          <div className="xuanyu-guolao-moira-empty">暂无数据</div>
        )}
      </div>
    )}
    <QiZhengElectionSnapshotPanel rootValue={rootValue ?? undefined} params={params ?? undefined} />
    <QiZhengElectionDynamicPanel params={params ?? undefined} />
  </>
);

export interface QiZhengMoiraJudgmentTabProps {
  contractPan: QizhengRecord | null;
  contract: MoiraContractSections;
  facts: MoiraFacts;
  aspectsList: MoiraAspectRow[];
  shenshaNames: string[];
}

export const QiZhengMoiraJudgmentTab: React.FC<QiZhengMoiraJudgmentTabProps> = ({
  contractPan,
  contract,
  facts,
  aspectsList,
  shenshaNames,
}) => (
  <div className="qizheng-tab-pane">
    {contractPan && (
      <div className="xuanyu-guolao-moira-section" aria-label="张果断语">
        <div className="xuanyu-guolao-moira-section-title">
          张果星宗断语 · 匹配 {contract.readings.length} 条 · 格局库{' '}
          {contractValueText(contract.zhangguo?.patternCount)} 条
        </div>
        {contract.readings.length ? (
          <div className="qizheng-patterns-list">
            {contract.readings.slice(0, 24).map((item, idx) => (
              <div
                className="qizheng-pattern-card"
                key={`contract-reading-${String(item.entry_id ?? idx)}`}
              >
                <div className="qizheng-pattern-head">
                  <span className="qizheng-level-tag">{contractValueText(item.reading_type)}</span>
                  <strong>
                    {contractValueText(item.star)}临{contractValueText(item.branch)}
                  </strong>
                </div>
                <div className="qizheng-pattern-body">
                  {contractValueText(item.description)}
                  {item.note ? `（${contractValueText(item.note)}）` : ''}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="xuanyu-guolao-moira-empty">暂无数据</div>
        )}
        {contract.patternGroups.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div className="xuanyu-guolao-moira-subtitle">
              格局分类（{contract.patternGroups.length} 类）
            </div>
            <div className="xuanyu-guolao-moira-kv-grid">
              {contract.patternGroups.map(([category, patterns]) => (
                <div className="xuanyu-guolao-moira-kv" key={`contract-pattern-${category}`}>
                  <span>{category}</span>
                  <strong>{patterns.length} 条</strong>
                </div>
              ))}
            </div>
            <ul className="qizheng-aspect-summary">
              {contract.patternGroups
                .flatMap(([category, patterns]) =>
                  patterns.slice(0, 2).map((pattern, pIdx) => (
                    <li
                      key={`contract-pattern-row-${category}-${String(pattern.pattern_id ?? pattern.name ?? pIdx)}`}
                    >
                      {category} · {contractValueText(pattern.name)}｜{contractValueText(pattern.condition)}
                    </li>
                  )),
                )
                .slice(0, 24)}
            </ul>
          </div>
        )}
      </div>
    )}
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">命身与主曜</div>
      <div className="xuanyu-guolao-moira-kv-grid">
        <div className="xuanyu-guolao-moira-kv">
          <span>命度</span>
          <strong>{facts.lifeSuHost?.value ?? '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>身度</span>
          <strong>{facts.selfSuHost?.value ?? '暂无数据'}</strong>
        </div>
        {facts.masterItems?.map((item) => (
          <div className="xuanyu-guolao-moira-kv" key={`master-${item.label}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
      <div className="xuanyu-guolao-moira-empty" style={{ marginTop: 10 }}>
        断语页只汇总真实命度、主曜、相位与神煞结构；原版自动吉凶判词规则层尚未交付，
        不以固定断语替代。
      </div>
    </div>
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">相位结构（{aspectsList.length}）</div>
      {aspectsList.length ? (
        <ul className="qizheng-aspect-summary">
          {aspectsList.slice(0, 12).map((row) => (
            <li key={`judge-${row.key}`}>
              {row.from} {row.aspect} {row.to} · {row.state}（{row.orb}）
            </li>
          ))}
        </ul>
      ) : (
        <div className="xuanyu-guolao-moira-empty">未形成主相位或星曜黄经不足。</div>
      )}
    </div>
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">神煞（{shenshaNames.length}）</div>
      <div className="qizheng-gods-list">
        {shenshaNames.length ? (
          shenshaNames.map((god) => (
            <span className="qizheng-god-chip" key={`judge-god-${god}`}>
              {god}
            </span>
          ))
        ) : (
          <div className="xuanyu-guolao-moira-empty">暂无数据</div>
        )}
      </div>
    </div>
  </div>
);

export interface QiZhengMoiraPatternTabProps {
  patternResult: QizhengPatternResult;
  patternHits: QizhengPatternResult['hits'];
  filteredPatternHits: QizhengPatternResult['hits'];
  patternDisplayLevel: number;
  onPatternDisplayLevelChange: (level: number) => void;
  patternFilter: 'all' | 'good' | 'bad';
  onPatternFilterChange: (filter: 'all' | 'good' | 'bad') => void;
  onAskAi?: (prompt: string) => void;
}

export const QiZhengMoiraPatternTab: React.FC<QiZhengMoiraPatternTabProps> = ({
  patternResult,
  patternHits,
  filteredPatternHits,
  patternDisplayLevel,
  onPatternDisplayLevelChange,
  patternFilter,
  onPatternFilterChange,
  onAskAi,
}) => (
  <div className="qizheng-tab-pane">
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">政余格局</div>
      {!patternResult.available ? (
        <div className="xuanyu-guolao-moira-empty">{patternResult.unavailableReason}</div>
      ) : (
        <>
          {patternHits.length > 0 && (
            <div className="qizheng-pattern-controls">
              <div className="qizheng-pattern-slider-box">
                <div className="qizheng-pattern-slider-head">
                  <strong>格局档位</strong>
                  <span>
                    {filteredPatternHits.length} / {patternHits.length} 条
                  </span>
                </div>
                <Slider
                  min={1}
                  max={5}
                  step={1}
                  value={patternDisplayLevel}
                  onValueChange={onPatternDisplayLevelChange}
                  thumbLabel="格局档位"
                  thumbValueText={`${patternDisplayLevel} 档，显示档位 ${5 - patternDisplayLevel} 及以上`}
                />
                <div className="qizheng-pattern-slider-scale">
                  <span>严格</span>
                  <span>{patternDisplayLevel} 档</span>
                  <span>全量</span>
                </div>
              </div>
              <div className="qizheng-filter-pills" role="group" aria-label="格局喜忌筛选">
                {(
                  [
                    ['all', '全部'],
                    ['good', '喜格'],
                    ['bad', '忌格'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`qizheng-filter-pill ${patternFilter === key ? 'is-active' : ''}`}
                    aria-pressed={patternFilter === key}
                    onClick={() => onPatternFilterChange(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredPatternHits.length > 0 ? (
            <div className="qizheng-patterns-list">
              {filteredPatternHits.map((hit) => (
                <div className={`qizheng-pattern-card ${hit.level}`} key={hit.id}>
                  <div className="qizheng-pattern-head">
                    <span className={`qizheng-level-tag ${hit.level}`}>
                      {hit.level === 'good' ? '吉' : hit.level === 'bad' ? '忌' : '平'}
                    </span>
                    <strong>{hit.name}</strong>
                    {onAskAi && (
                      <button
                        type="button"
                        className="qizheng-pattern-ai-btn"
                        onClick={() =>
                          onAskAi(
                            `我的七政四余命盘命中「${hit.name}」（${hit.detail}），请结合全盘恩难仇用、命度宿主与行运大限详解此格的现实表现与建议。`,
                          )
                        }
                      >
                        <Sparkles size={11} aria-hidden="true" />
                        AI 深解此格
                      </button>
                    )}
                  </div>
                  <div className="qizheng-pattern-body">{hit.detail}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="xuanyu-guolao-moira-empty">
              {patternHits.length
                ? '当前档位或筛选条件下无匹配格局，可调高档位查看。'
                : '当前盘未命中已接入的 Moira 政余喜格/忌格。'}
            </div>
          )}
        </>
      )}
    </div>
  </div>
);

export interface QiZhengMoiraAspectsTabProps {
  coordinateNotice: string;
  aspectsList: MoiraAspectRow[];
  natalPlanets: MoiraNatalPlanetItem[];
  onSelectTarget?: (target: QiZhengSelectedTarget | null) => void;
}

export const QiZhengMoiraAspectsTab: React.FC<QiZhengMoiraAspectsTabProps> = ({
  coordinateNotice,
  aspectsList,
  natalPlanets,
  onSelectTarget,
}) => (
  <div className="qizheng-tab-pane">
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">曜间相位列表（容许度误差）</div>
      {coordinateNotice && (
        <div className="xuanyu-guolao-moira-empty" role="note">
          {coordinateNotice}
        </div>
      )}
      {aspectsList.length > 0 ? (
        <SharedTable
          density="compact"
          containerProps={{ className: 'qizheng-table-container' }}
          className="qizheng-data-table"
        >
          <thead>
            <tr>
              <th>主星</th>
              <th>相位</th>
              <th>客星</th>
              <th>状态</th>
              <th>误差</th>
            </tr>
          </thead>
          <tbody>
            {aspectsList.map((row) => (
              <tr
                key={row.key}
                className={onSelectTarget ? 'qizheng-clickable-row' : undefined}
                onClick={() => {
                  const found = natalPlanets.find(
                    (p) => p.def.label === row.from || p.def.fullName === row.from,
                  );
                  if (found) {
                    onSelectTarget?.({
                      kind: 'planet',
                      id: found.def.id,
                      label: found.def.label,
                      fullName: found.def.fullName,
                      isTransit: false,
                      degree: found.displayDegree,
                      coordinate: found.coordinate ?? undefined,
                      branch: found.zhi,
                      mansion: found.mansion,
                      dignity: found.dignity,
                      motion: found.motion,
                      speed: found.speed,
                    });
                  }
                }}
              >
                <td><strong>{row.from}</strong></td>
                <td>
                  <span style={{ color: row.color, fontWeight: 700 }}>{row.aspect}</span>
                </td>
                <td><strong>{row.to}</strong></td>
                <td>{row.state}</td>
                <td>{row.orb}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      ) : (
        <div className="xuanyu-guolao-moira-empty">
          {natalPlanets.filter((p) => p.lon !== null).length < 2
            ? '暂无数据（缺少星曜黄经，暂无法计算相位）。'
            : '当前容许度下未形成主相位。'}
        </div>
      )}
    </div>
  </div>
);
