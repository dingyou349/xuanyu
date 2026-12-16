import { Table as SharedTable } from '@/components/ui/table';
import React from 'react';
import { HOUSE_BRANCH, SIGN_NAMES, TWELVE_SIGNS } from './qizhengConstants';
import {
  palaceLimitYears,
  palaceLordName,
  type buildGuolaoMoiraInfoFacts,
} from './qizhengMoiraTables';
import { moiraTenGodName, type MoiraYearContext } from './qizhengMoiraStudy';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import type { QizhengDisplayConfig, QizhengRecord } from './qizhengTypes';
import type { MoiraHuayaoInfo, MoiraNatalPlanetItem } from './qizhengMoiraPanelHelpers';

type MoiraFacts = ReturnType<typeof buildGuolaoMoiraInfoFacts>;

function YearStarGroups({
  title,
  context,
  sequence,
}: {
  title: string;
  context: MoiraYearContext;
  sequence: unknown;
}) {
  if (!context.groups?.length) return null;
  return (
    <section aria-label={title} className="grid gap-2 rounded-md border border-xy-border bg-xy-surface px-2.5 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h4 className="m-0 text-xs font-semibold text-xy-text">{title}</h4>
        <span className="text-xs text-xy-text-secondary">
          {[context.yearPole, context.yearStar && `首曜 ${context.yearStar}`].filter(Boolean).join(' · ')}
        </span>
      </div>
      <dl className="m-0 divide-y divide-xy-border text-xs">
        {context.groups.map(({ main, mainStar, items }, index) => (
          <div key={`${main}-${index}`} className="grid grid-cols-[5.5em_minmax(0,1fr)] items-baseline gap-x-2 py-1.5">
            <dt className="flex items-baseline gap-1 font-semibold text-xy-text">
              <span>{moiraTenGodName(main, sequence)}</span>
              {mainStar && <span className="font-medium text-xy-accent">{mainStar}</span>}
            </dt>
            <dd className="m-0 flex flex-wrap gap-x-2 gap-y-1 text-xy-text-secondary">
              {items.slice(1).map(({ name, star }, itemIndex) => (
                <span key={`${name}-${itemIndex}`}>
                  {name}
                  {star && <span className="ml-0.5 text-xy-accent">{star}</span>}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export interface QiZhengMoiraStarsTabProps {
  fullSource: boolean;
  natalPlanets: MoiraNatalPlanetItem[];
  huayao: MoiraHuayaoInfo;
  birthYearStars?: MoiraYearContext;
  transitYearStars?: MoiraYearContext;
  display: QizhengDisplayConfig | QizhengRecord;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget | null) => void;
}

export const QiZhengMoiraStarsTab: React.FC<QiZhengMoiraStarsTabProps> = ({
  fullSource,
  natalPlanets,
  huayao,
  birthYearStars,
  transitYearStars,
  display,
  selectedTarget,
  onSelectTarget,
}) => (
  <div className="qizheng-tab-pane">
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">本命星点动态（庙旺所属 · 速度）</div>
      <SharedTable
        density="compact"
        containerProps={{ className: 'qizheng-table-container' }}
        className="qizheng-data-table"
      >
        <thead>
          <tr>
            <th>星曜</th>
            <th>{fullSource ? '盘面坐标' : '黄经'}</th>
            <th>落宫</th>
            <th>宿度</th>
            <th>状态</th>
            <th>速度</th>
            <th>行度</th>
          </tr>
        </thead>
        <tbody>
          {natalPlanets.map((p) => {
            const activeRow =
              selectedTarget?.kind === 'planet' &&
              !selectedTarget.isTransit &&
              selectedTarget.id === p.def.id;
            return (
              <tr
                key={`dyn-${p.def.id}`}
                className={`${onSelectTarget ? 'qizheng-clickable-row' : ''} ${activeRow ? 'is-current' : ''}`}
                onClick={() =>
                  onSelectTarget?.({
                    kind: 'planet',
                    id: p.def.id,
                    label: p.def.label,
                    fullName: p.def.fullName,
                    isTransit: false,
                    degree: p.displayDegree,
                    coordinate: p.coordinate ?? undefined,
                    branch: p.zhi,
                    mansion: p.mansion,
                    dignity: p.dignity,
                    motion: p.motion,
                    speed: p.speed,
                  })
                }
              >
                <td><strong>{p.def.fullName}</strong></td>
                <td>
                  {p.displayDegree === null
                    ? '暂无数据'
                    : `${p.displayDegree.toFixed(2)}°${fullSource && p.coordinate ? `（${p.coordinate}）` : ''}`}
                </td>
                <td>{p.zhi ? `${p.zhi}宫` : '暂无数据'}</td>
                <td>{p.mansion || '暂无数据'}</td>
                <td>
                  {p.dignity ? (
                    <span className={`qizheng-badge ${p.dignity}`}>{p.dignity}</span>
                  ) : (
                    <span className="qizheng-muted-dash">{p.displayDegree === null ? '暂无数据' : '—'}</span>
                  )}
                </td>
                <td>{p.speed === null ? '暂无数据' : `${p.speed.toFixed(3)}°`}</td>
                <td>{p.motion || '暂无数据'}</td>
              </tr>
            );
          })}
        </tbody>
      </SharedTable>
    </div>

    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">宫位化曜（本命 / 流年）</div>
      <div className="xuanyu-guolao-moira-kv-grid">
        <div className="xuanyu-guolao-moira-kv">
          <span>生年干化曜（A诀）</span>
          <strong>
            {huayao.stem
              ? `${huayao.stem}干化曜：${huayao.fullName || huayao.star || '暂无数据'}`
              : '暂无数据（缺少出生年份）'}
          </strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>化曜落宫</span>
          <strong>{huayao.zhi ? `${huayao.zhi}宫` : '暂无数据'}</strong>
        </div>
      </div>
    </div>

    {birthYearStars?.groups?.length || transitYearStars?.groups?.length ? (
      <section className="xuanyu-guolao-moira-section">
        <h3 className="xuanyu-guolao-moira-section-title">年曜与十神</h3>
        <div className="grid gap-2">
          {birthYearStars && (
            <YearStarGroups title="本命年曜" context={birthYearStars} sequence={display.tenGodSeq} />
          )}
          {transitYearStars && (
            <YearStarGroups title="流年年曜" context={transitYearStars} sequence={display.tenGodSeq} />
          )}
        </div>
      </section>
    ) : null}
  </div>
);

export const QiZhengMoiraPalaceTab: React.FC<{ facts: MoiraFacts }> = ({ facts }) => (
  <div className="qizheng-tab-pane">
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">十二宫位与分野</div>
      {facts.life?.zi && (
        <p className="qizheng-pro-note-bar">
          传统酉起十二宫固定宫主与洞微宫年参考 · 本盘实际立命在 <strong>{facts.life.zi}宫</strong>
        </p>
      )}
      <div className="qizheng-palace-grid">
        {HOUSE_BRANCH.map((hName, idx) => {
          const zhi = TWELVE_SIGNS[idx];
          const sign = SIGN_NAMES[idx];
          const lord = palaceLordName(zhi);
          const years = palaceLimitYears(hName);
          return (
            <div className="qizheng-palace-card" key={`h-${idx}`}>
              <div className="qizheng-palace-card-head">
                <strong>{idx + 1}. {hName}</strong>
                <span>{zhi}宫 · {sign}</span>
              </div>
              <div className="qizheng-palace-card-body">
                <span>主宰：<b>{lord || '暂无数据'}</b></span>
                <span>限期：<b>{years !== null ? `${years}年` : '暂无数据'}</b></span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
