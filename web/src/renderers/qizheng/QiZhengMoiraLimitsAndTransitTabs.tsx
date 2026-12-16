import { Table as SharedTable } from '@/components/ui/table';
import React from 'react';
import { YEAR_STAR_BY_STEM } from './qizhengConstants';
import type { buildGuolaoMoiraInfoFacts } from './qizhengMoiraTables';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengParams, QizhengRecord } from './qizhengTypes';
import {
  asRecordList,
  contractValueText,
  type MoiraContractSections,
  type MoiraNatalPlanetItem,
  type MoiraTransitPlanetItem,
} from './qizhengMoiraPanelHelpers';
import { QiZhengRunLaw } from './QiZhengMoiraOverviewAndStarsTabs';

type MoiraFacts = ReturnType<typeof buildGuolaoMoiraInfoFacts>;

export interface QiZhengMoiraLimitsTabProps {
  contractPan: QizhengRecord | null;
  contract: MoiraContractSections;
  facts: MoiraFacts;
}

export const QiZhengMoiraLimitsTab: React.FC<QiZhengMoiraLimitsTabProps> = ({
  contractPan,
  contract,
  facts,
}) => {
  const currentDasha = asRecord(contract.dasha?.current);
  return (
    <div className="qizheng-tab-pane">
      {contractPan && (
        <div className="xuanyu-guolao-moira-section" aria-label="大限">
          <div className="xuanyu-guolao-moira-section-title">
            大限 · {contractValueText(contract.dasha?.currentAge)} 岁
          </div>
          {contract.dashaPeriods.length ? (
            <>
              <div className="xuanyu-guolao-moira-kv-grid">
                <div className="xuanyu-guolao-moira-kv">
                  <span>当前大限</span>
                  <strong>
                    {contractValueText(currentDasha?.palace_name)}
                    {currentDasha?.start_age !== undefined
                      ? ` · ${contractValueText(currentDasha.start_age)}-${contractValueText(currentDasha.end_age)}岁`
                      : ''}
                    {currentDasha?.lord ? ` · 主 ${contractValueText(currentDasha.lord)}` : ''}
                  </strong>
                </div>
                <div className="xuanyu-guolao-moira-kv">
                  <span>流年</span>
                  <strong>
                    {contractValueText(contract.dasha?.flowYearBranchName)}｜
                    {contractValueText(contract.dasha?.flowYearPalace)}
                  </strong>
                </div>
                <div className="xuanyu-guolao-moira-kv">
                  <span>当前年龄</span>
                  <strong>{contractValueText(contract.dasha?.currentAge)}</strong>
                </div>
              </div>
              <SharedTable
                density="compact"
                containerProps={{ className: 'qizheng-table-container' }}
                className="qizheng-data-table"
              >
                <thead>
                  <tr>
                    <th>序</th>
                    <th>宫</th>
                    <th>支</th>
                    <th>主</th>
                    <th>年数</th>
                    <th>起止年龄</th>
                    <th>起止公历</th>
                  </tr>
                </thead>
                <tbody>
                  {contract.dashaPeriods.map((period, idx) => (
                    <tr
                      key={`contract-dasha-${String(period.palace_index ?? idx)}`}
                      className={Number(contract.dasha?.currentIndex) === idx ? 'is-current' : undefined}
                    >
                      <td>
                        {contractValueText(
                          period.palace_index !== undefined ? Number(period.palace_index) + 1 : idx + 1,
                        )}
                      </td>
                      <td><strong>{contractValueText(period.palace_name)}</strong></td>
                      <td>{contractValueText(period.branch_name)}</td>
                      <td>{contractValueText(period.lord)}</td>
                      <td>{contractValueText(period.years)}</td>
                      <td>
                        {contractValueText(period.start_age)} ~ {contractValueText(period.end_age)}
                      </td>
                      <td>
                        {contractValueText(period.start_year)} ~ {contractValueText(period.end_year)}
                      </td>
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
      <div className="xuanyu-guolao-moira-section">
        <div className="xuanyu-guolao-moira-section-title">
          年限 · {facts.age !== null ? `${facts.age} 岁` : '岁数暂无数据'}
          {facts.transitYearText ? ` · ${facts.transitYearText} 年` : ''}
          {facts.transitYearStem && YEAR_STAR_BY_STEM[facts.transitYearStem]
            ? ` · 岁首化星 ${YEAR_STAR_BY_STEM[facts.transitYearStem]}`
            : ''}
        </div>
        {facts.limits?.items?.length ? (
          <div className="xuanyu-guolao-moira-kv-grid">
            {facts.limits.items.map((item) => (
              <div className="xuanyu-guolao-moira-kv" key={`limit-${item.label}`}>
                <span>{item.label}</span>
                <strong className={item.missing ? 'is-missing' : undefined}>{item.value}</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="xuanyu-guolao-moira-empty">
            暂无数据（缺少命度或年龄，暂无法推算年限）。
          </div>
        )}
      </div>
      <QiZhengRunLaw law={facts.runLaw} />
    </div>
  );
};

export interface QiZhengMoiraTransitTabProps {
  contractPan: QizhengRecord | null;
  contract: MoiraContractSections;
  facts: MoiraFacts;
  fullSource: boolean;
  transitParams: QizhengParams | QizhengRecord | null | undefined;
  transitEnabled?: boolean;
  transitLoading?: boolean;
  transitIssue?: string;
  transitError: string;
  transitPlanets: MoiraTransitPlanetItem[];
}

export const QiZhengMoiraTransitTab: React.FC<QiZhengMoiraTransitTabProps> = ({
  contractPan,
  contract,
  facts,
  fullSource,
  transitParams,
  transitEnabled,
  transitLoading,
  transitIssue,
  transitError,
  transitPlanets,
}) => {
  const tpDate = asRecord(transitParams)?.date;
  return (
    <div className="qizheng-tab-pane">
      <div className="xuanyu-guolao-moira-section" aria-label="流时">
        <div className="xuanyu-guolao-moira-section-title">
          流时 ·{' '}
          {contractPan
            ? contract.transit
              ? `${contractValueText(contract.transit.year)}-${contractValueText(contract.transit.month)}-${contractValueText(contract.transit.day)} ${contractValueText(contract.transit.hour)}:${contractValueText(contract.transit.minute)}`
              : '流时暂无数据'
            : typeof tpDate === 'string' && tpDate
              ? tpDate
              : '目标日期暂无数据'}
          {facts.transitYearText ? ` · ${facts.transitYearText} 年` : ''}
          {facts.transitYearStem && YEAR_STAR_BY_STEM[facts.transitYearStem]
            ? ` · 岁首化星 ${YEAR_STAR_BY_STEM[facts.transitYearStem]}`
            : ''}
        </div>
        {contractPan ? (
          contract.transitPlanets.length ? (
            <SharedTable
              density="compact"
              containerProps={{ className: 'qizheng-table-container' }}
              className="qizheng-data-table"
            >
              <thead>
                <tr>
                  <th>星曜</th>
                  <th>星次</th>
                  <th>星度</th>
                  <th>宿度</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {contract.transitPlanets.map((row, idx) => (
                  <tr key={`contract-transit-${String(row.name ?? idx)}`}>
                    <td><strong>{contractValueText(row.name)}</strong></td>
                    <td>{contractValueText(row.signChinese)}</td>
                    <td>{contractValueText(row.signDegreeText)}</td>
                    <td>{contractValueText(row.mansionText)}</td>
                    <td>{contractValueText(row.status)}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          ) : (
            <div className="xuanyu-guolao-moira-empty" role="status">
              暂无数据。
            </div>
          )
        ) : fullSource && transitEnabled === false ? (
          <div className="xuanyu-guolao-moira-empty" role="status">流年未开启。</div>
        ) : fullSource && transitLoading ? (
          <div className="xuanyu-guolao-moira-empty" role="status">流年计算中。</div>
        ) : fullSource && transitIssue ? (
          <div className="xuanyu-guolao-moira-empty" role="status">流年计算失败：{transitIssue}</div>
        ) : transitError ? (
          <div className="xuanyu-guolao-moira-empty" role="status">
            暂无数据：{transitError}
          </div>
        ) : transitPlanets.length ? (
          <SharedTable
            density="compact"
            containerProps={{ className: 'qizheng-table-container' }}
            className="qizheng-data-table"
          >
            <thead>
              <tr>
                <th>星曜</th>
                <th>{fullSource ? '盘面坐标' : '黄经'}</th>
                <th>宿度</th>
              </tr>
            </thead>
            <tbody>
              {transitPlanets.map((row) => (
                <tr key={`transit-${row.id}`}>
                  <td><strong>{row.label}</strong></td>
                  <td>
                    {row.displayDegree === null
                      ? '暂无数据'
                      : `${row.displayDegree.toFixed(4)}°${fullSource && row.coordinate ? `（${row.coordinate}）` : ''}`}
                  </td>
                  <td>{row.mansion}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : (
          <div className="xuanyu-guolao-moira-empty" role="status">
            暂无数据。
          </div>
        )}
      </div>
    </div>
  );
};

export interface QiZhengMoiraMansionsTabProps {
  contractPan: QizhengRecord | null;
  contract: MoiraContractSections;
  fullSource: boolean;
  natalPlanets: MoiraNatalPlanetItem[];
  nativeSu28: boolean;
  stellar: Array<[string, number]>;
}

export const QiZhengMoiraMansionsTab: React.FC<QiZhengMoiraMansionsTabProps> = ({
  contractPan,
  contract,
  fullSource,
  natalPlanets,
  nativeSu28,
  stellar,
}) => (
  <div className="qizheng-tab-pane">
    {contractPan ? (
      contract.mansions.length ? (
        contract.mansions.map((system, systemIdx) => {
          const boundaries = asRecordList(system.boundaries);
          const planets = asRecordList(system.planets);
          return (
            <div
              className="xuanyu-guolao-moira-section"
              aria-label="宿度"
              key={`contract-mansions-${String(system.label ?? systemIdx)}`}
            >
              <div className="xuanyu-guolao-moira-section-title">
                {contractValueText(system.label)}宿度 · 宿界与入宿
              </div>
              <div className="xuanyu-guolao-moira-empty">
                宿界：
                {boundaries.length
                  ? boundaries
                      .map((b) => `${contractValueText(b.name)} ${contractValueText(b.position)}`)
                      .join('  ')
                  : '暂无数据'}
              </div>
              {planets.length ? (
                <SharedTable
                  density="compact"
                  containerProps={{ className: 'qizheng-table-container' }}
                  className="qizheng-data-table"
                >
                  <thead>
                    <tr>
                      <th>星曜</th>
                      <th>五行</th>
                      <th>入宿</th>
                      <th>宿元素</th>
                      <th>入宿度</th>
                      <th>黄道位置</th>
                      <th>高度角</th>
                      <th>状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planets.map((planet, idx) => (
                      <tr key={`contract-mansion-${systemIdx}-${String(planet.name ?? idx)}`}>
                        <td><strong>{contractValueText(planet.name)}</strong></td>
                        <td>{contractValueText(planet.element)}</td>
                        <td>{contractValueText(planet.mansion)}</td>
                        <td>{contractValueText(planet.mansionElement)}</td>
                        <td>{contractValueText(planet.mansionDegree)}</td>
                        <td>{contractValueText(planet.zodiacPosition)}</td>
                        <td>{contractValueText(planet.altitude)}</td>
                        <td>{contractValueText(planet.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              ) : (
                <div className="xuanyu-guolao-moira-empty">暂无数据</div>
              )}
            </div>
          );
        })
      ) : (
        <div className="xuanyu-guolao-moira-section">
          <div className="xuanyu-guolao-moira-empty">暂无数据</div>
        </div>
      )
    ) : (
      <>
        <div className="xuanyu-guolao-moira-section">
          <div className="xuanyu-guolao-moira-section-title">本命星曜宿度</div>
          <SharedTable
            density="compact"
            containerProps={{ className: 'qizheng-table-container' }}
            className="qizheng-data-table"
          >
            <thead>
              <tr>
                <th>星曜</th>
                <th>{fullSource ? '盘面坐标' : '黄经'}</th>
                <th>宫支</th>
                <th>宿度</th>
              </tr>
            </thead>
            <tbody>
              {natalPlanets.map((p) => (
                <tr key={`mansion-${p.def.id}`}>
                  <td><strong>{p.def.fullName}</strong></td>
                  <td>
                    {p.displayDegree === null
                      ? '暂无数据'
                      : `${p.displayDegree.toFixed(4)}°${fullSource && p.coordinate ? `（${p.coordinate}）` : ''}`}
                  </td>
                  <td>{p.zhi ?? '暂无数据'}</td>
                  <td>{p.mansion ?? '暂无数据'}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </div>
        <div className="xuanyu-guolao-moira-section">
          <div className="xuanyu-guolao-moira-section-title">
            二十八宿距星 · {nativeSu28 ? '本盘实测宿界' : '通行距星表（非本盘结果）'}
          </div>
          <SharedTable
            density="compact"
            containerProps={{ className: 'qizheng-table-container' }}
            className="qizheng-data-table"
          >
            <thead>
              <tr>
                <th>宿</th>
                <th>距星赤经 / 黄经</th>
              </tr>
            </thead>
            <tbody>
              {stellar.map(([name, val], index) => (
                <tr key={`su28-${name}-${index}`}>
                  <td><strong>{name}</strong></td>
                  <td>{Number.isFinite(val) ? val.toFixed(4) : '暂无数据'}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </div>
      </>
    )}
  </div>
);
