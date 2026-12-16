import { Table as SharedTable } from '@/components/ui/table';
import React from 'react';
import type { buildGuolaoMoiraInfoFacts } from './qizhengMoiraTables';
import type { QizhengDisplayConfig, QizhengRecord } from './qizhengTypes';
import type { MoiraOverviewMeta } from './qizhengMoiraPanelHelpers';

export { QiZhengMoiraPalaceTab, QiZhengMoiraStarsTab } from './QiZhengMoiraStarsAndPalaceTabs';

type MoiraFacts = ReturnType<typeof buildGuolaoMoiraInfoFacts>;

export function QiZhengRunLaw({
  law,
  summary = false,
}: {
  law: MoiraFacts['runLaw'];
  summary?: boolean;
}) {
  const type = law?.type;
  const title =
    type === 'dongwei'
      ? '洞微大限'
      : type === 'tong'
        ? '童限'
        : type === 'minor'
          ? '小限'
          : type === 'month'
            ? '月限'
            : '百六大限';
  const dongwei = type === 'dongwei';
  const rows = law?.rows ?? [];
  const activeIndex = dongwei
    ? rows.findIndex(
        (row) => law?.age !== null && law?.age !== undefined && law.age >= row.fromAge && law.age < row.toAge,
      )
    : (law?.curIdx ?? -1);
  const active = activeIndex >= 0 ? rows[activeIndex] : undefined;

  return (
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">行运法 · {title}</div>
      {!law ? (
        <div className="xuanyu-guolao-moira-empty">暂无数据（当前限法的盘面资料不足）</div>
      ) : type === 'tong' || type === 'month' || type === 'minor' || dongwei || summary ? (
        <div className="xuanyu-guolao-moira-kv-grid">
          {type === 'tong' ? (
            <>
              <div className="xuanyu-guolao-moira-kv">
                <span>{law.baseName} · 出童限</span>
                <strong>{law.exitAge} 岁</strong>
              </div>
              <div className="xuanyu-guolao-moira-kv">
                <span>行限顺序</span>
                <strong>{(law.palaces ?? []).join(' → ')}</strong>
              </div>
            </>
          ) : type === 'month' || type === 'minor' ? (
            <>
              <div className="xuanyu-guolao-moira-kv">
                <span>{law.age} 岁 · 行限</span>
                <strong>
                  {law.palaceZi} · {law.palaceName}
                </strong>
              </div>
              {type === 'month' && (
                <div className="xuanyu-guolao-moira-kv">
                  <span>生月</span>
                  <strong>{law.bMonth} 月</strong>
                </div>
              )}
            </>
          ) : dongwei ? (
            <>
              <div className="xuanyu-guolao-moira-kv">
                <span>起限年龄</span>
                <strong>{law.startAge} 岁</strong>
              </div>
              <div className="xuanyu-guolao-moira-kv">
                <span>当前限度</span>
                <strong>
                  {active && law.curDiaodu ? `${active.palace} · ${law.curDiaodu.deg}°` : '未到起限或超出限表'}
                </strong>
              </div>
            </>
          ) : (
            <div className="xuanyu-guolao-moira-kv">
              <span>当前限</span>
              <strong>
                {active ? `${active.palace} · ${active.fromAge}–${active.toAge} 岁` : '不在限表范围内'}
              </strong>
            </div>
          )}
        </div>
      ) : null}
      {!summary && rows.length > 0 && (
        <SharedTable
          aria-label={title}
          density="compact"
          containerProps={{ className: 'qizheng-table-container' }}
          className="qizheng-data-table"
        >
          <thead>
            <tr>
              <th>宫</th>
              <th>年数</th>
              <th>起止年龄</th>
              <th>{dongwei ? '入宫度' : '起止公历'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={row.index}
                className={activeIndex === index ? 'is-current' : undefined}
                aria-current={activeIndex === index || undefined}
              >
                <td>{row.palace}</td>
                <td>{row.years}</td>
                <td>
                  {row.fromAge}–{row.toAge}
                </td>
                <td>{dongwei ? `${row.entryDeg}°` : `${row.fromYear}–${row.toYear}`}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      )}
    </div>
  );
}

export interface QiZhengMoiraOverviewTabProps {
  facts: MoiraFacts;
  overview: MoiraOverviewMeta;
  kinStyle: boolean;
  display: QizhengDisplayConfig | QizhengRecord;
}

export const QiZhengMoiraOverviewTab: React.FC<QiZhengMoiraOverviewTabProps> = ({
  facts,
  overview,
  kinStyle,
  display,
}) => (
  <div className="qizheng-tab-pane">
    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">起盘与流年</div>
      <div className="xuanyu-guolao-moira-kv-grid">
        <div className="xuanyu-guolao-moira-kv">
          <span>计算法</span>
          <strong>地心计算法</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>本命时间</span>
          <strong>{overview.solarTimeText.trim() || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>本命四柱</span>
          <strong>{overview.baziText || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>流年</span>
          <strong>
            {facts.transitYearText} {facts.transitYear}年{' '}
            {facts.age !== null ? `(${facts.age}岁)` : '(岁数暂无数据)'}
          </strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>地点坐标</span>
          <strong>{overview.geoText || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>农历</span>
          <strong>{overview.lunarDisplay || '暂无数据'}</strong>
        </div>
      </div>
    </div>

    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">真太阳与出没</div>
      <div className="xuanyu-guolao-moira-kv-grid">
        <div className="xuanyu-guolao-moira-kv">
          <span>真太阳时间</span>
          <strong>{overview.trueSolar?.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || overview.trueSolar || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>报时星 (时星)</span>
          <strong>{overview.reportStar || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>日出时刻</span>
          <strong>{overview.sunriseTextValue || '暂无数据'}</strong>
        </div>
        <div className="xuanyu-guolao-moira-kv">
          <span>日落时刻</span>
          <strong>{overview.sunsetTextValue || '暂无数据'}</strong>
        </div>
      </div>
    </div>

    {(!kinStyle || display.showMingGong !== false) && (
      <div className="xuanyu-guolao-moira-section">
        <div className="xuanyu-guolao-moira-section-title">命身与限度</div>
        <div className="xuanyu-guolao-moira-anchor-grid">
          <div className="xuanyu-guolao-moira-anchor">
            <span>命主 / 命度</span>
            <strong>{facts.life ? `${facts.life.signName} ${facts.life.degreeText}`.trim() : '暂无数据'}</strong>
            <em>{facts.life ? `${facts.life.zi}宫 · ${facts.life.area} · 命度点` : '缺真实命度数据'}</em>
          </div>
          <div className="xuanyu-guolao-moira-anchor">
            <span>身主 / 身度</span>
            <strong>{facts.self ? `${facts.self.signName} ${facts.self.degreeText}`.trim() : '暂无数据'}</strong>
            <em>{facts.self ? `${facts.self.zi}宫 · ${facts.self.area} · 身度参考` : '缺真实身度数据'}</em>
          </div>
        </div>

        <div className="xuanyu-guolao-moira-anchor-grid xuanyu-guolao-moira-su-anchor-grid" style={{ marginTop: 6 }}>
          <div className="xuanyu-guolao-moira-anchor">
            <span>命度宿主</span>
            <strong>{facts.lifeSuHost?.value || '暂无数据'}</strong>
          </div>
          <div className="xuanyu-guolao-moira-anchor">
            <span>身度宿主</span>
            <strong>{facts.selfSuHost?.value || '暂无数据'}</strong>
          </div>
        </div>

        {facts.masterItems.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div className="xuanyu-guolao-moira-subtitle">
              三主 · 命宫配干 · 化曜（{facts.useDu ? '专度主' : '主宫主'}）
            </div>
            <div className="xuanyu-guolao-moira-kv-grid">
              {facts.masterItems.map((item, idx) => (
                <div className="xuanyu-guolao-moira-kv" key={`master-${idx}`}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )}

    {facts.helperRows.length > 0 && (
      <div className="xuanyu-guolao-moira-section">
        <div className="xuanyu-guolao-moira-section-title">难仇恩用（主星五行四役）</div>
        <div className="qizheng-helper-table">
          {facts.helperRows.map((row) => (
            <div className="qizheng-helper-row" key={`hlp-${row.head}`}>
              <div className="qizheng-helper-head">
                <strong>{row.head}行</strong>
                <span>({row.main})</span>
              </div>
              <div className="qizheng-helper-items">
                <span>难：<b>{row.roles[0]}</b></span>
                <span>仇：<b>{row.roles[1]}</b></span>
                <span>恩：<b>{row.roles[2]}</b></span>
                <span>用：<b>{row.roles[3]}</b></span>
              </div>
            </div>
          ))}
        </div>
      </div>
    )}

    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">虚实四柱（虚＝旬空）</div>
      {facts.weakSolid ? (
        <div className="xuanyu-guolao-moira-kv-grid">
          <div className="xuanyu-guolao-moira-kv">
            <span>虚 (旬空支)</span>
            <strong>{facts.weakSolid.weak.join(' ')}</strong>
          </div>
          <div className="xuanyu-guolao-moira-kv">
            <span>实 (实柱支)</span>
            <strong>{facts.weakSolid.solid.join(' ')}</strong>
          </div>
        </div>
      ) : (
        <div className="xuanyu-guolao-moira-empty">暂无数据（缺少四柱干支）</div>
      )}
    </div>

    <div className="xuanyu-guolao-moira-section">
      <div className="xuanyu-guolao-moira-section-title">
        {facts.limits
          ? `飞限 · 童限 · 小限 · 月限 · 限度（${facts.limits.age}岁 · ${facts.limits.transitYearText}年）`
          : '飞限 · 童限 · 小限 · 月限 · 限度'}
      </div>
      {facts.limits ? (
        <div className="xuanyu-guolao-moira-kv-grid">
          {facts.limits.items.map((it, idx) => (
            <div className="xuanyu-guolao-moira-kv" key={`lim-${idx}`}>
              <span>{it.label}</span>
              <strong className={it.missing ? 'is-missing' : undefined}>{it.value}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div className="xuanyu-guolao-moira-empty">暂无数据（缺少命度或生年，无法起限）</div>
      )}
    </div>

    <QiZhengRunLaw law={facts.runLaw} summary />
  </div>
);
