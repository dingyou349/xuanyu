import React from 'react';
import { ResultFeedback } from '@/components/ui/feedback';
import { Card as SharedCard } from '@/components/ui/card';
import { INFO_CARD } from '@/components/shared/surfaces';
import { SectionHeader as SharedSectionHeader } from '@/components/shared/SectionHeader';
import { FieldSelect } from '../../components/shared';
import {
  INDIA_DASHA_SEED_OPTIONS,
  INDIA_DASHA_SYSTEM_OPTIONS,
  INDIA_DASHA_YEAR_OPTIONS,
} from './vedicConstants';
import { formatDuration } from './vedicDashaHelper';
import type { VedicDashaDeckResult } from './vedicDashaDeckModel';
import { asString, type VedicRecord } from './vedicTypes';

export interface VedicDashaHeaderCardProps {
  dashaSystem: string;
  dashaSeed: string;
  yearLength: number;
  nativeDasha: VedicRecord | null;
  dashaResult: VedicDashaDeckResult | null;
  hasSudarshanaRows: boolean;
  onSystemChange: (next: string) => void;
  onSeedChange: (next: string) => void;
  onYearLengthChange: (next: number) => void;
}

export const VedicDashaHeaderCard: React.FC<VedicDashaHeaderCardProps> = ({
  dashaSystem,
  dashaSeed,
  yearLength,
  nativeDasha,
  dashaResult,
  hasSudarshanaRows,
  onSystemChange,
  onSeedChange,
  onYearLengthChange,
}) => (
  <>
    <div className="xuanyu-india-dasha-syssel">
      <div className="xuanyu-india-dasha-syssel-row">
        <FieldSelect
          label="大运体系"
          value={dashaSystem}
          onChange={(val) => onSystemChange(String(val))}
          options={INDIA_DASHA_SYSTEM_OPTIONS}
        />
        <FieldSelect
          label="起点"
          value={dashaSeed}
          onChange={(val) => onSeedChange(String(val))}
          options={INDIA_DASHA_SEED_OPTIONS}
        />
        <FieldSelect
          label="年长"
          value={yearLength}
          onChange={(val) => onYearLengthChange(Number(val))}
          options={INDIA_DASHA_YEAR_OPTIONS}
        />
      </div>
      <div className="xuanyu-india-card-note">
        当前选择 {yearLength} 日/年；运期按当前盘面与各体系周期比例展开。
      </div>
    </div>

    {!dashaResult && !hasSudarshanaRows && (
      <ResultFeedback
        className="xuanyu-india-card-note"
        status={
          <>
            {nativeDasha?.reason === 'condition_not_met'
              ? '此盘不满足该条件大运的适用条件。'
              : '当前大运体系暂无已校验的运期数据。'}
          </>
        }
      />
    )}

    {dashaResult && (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card xuanyu-india-dasha-overview`}>
        <SharedSectionHeader
          title={<>{asString(nativeDasha?.system) || dashaSystem} 大运</>}
          titleAs="h3"
          titleClassName="xuanyu-info-card-title"
        />
        {Boolean(nativeDasha?.moonNakshatra) && (
          <>
            <div className="xuanyu-info-row">
              <span>{dashaSeed === 'moon' ? '月宿' : '起点宿'}</span>
              <strong>{dashaResult.nakshatra.index}. {dashaResult.nakshatra.name}</strong>
            </div>
            <div className="xuanyu-info-row">
              <span>运元</span>
              <strong>{dashaResult.nakshatra.lord.label} · {dashaResult.nakshatra.lord.en}</strong>
            </div>
          </>
        )}
        {typeof nativeDasha?.firstBalanceYears === 'number' && (
          <div className="xuanyu-info-row">
            <span>出生余运</span>
            <strong>{formatDuration(dashaResult.firstBalanceYears)}</strong>
          </div>
        )}
        <div className="xuanyu-info-row">
          <span>当前</span>
          <strong>
            {dashaResult.currentLord ? `${dashaResult.currentLord.label} · ${dashaResult.currentLord.en}` : '—'}
          </strong>
        </div>
      </SharedCard>
    )}
  </>
);
