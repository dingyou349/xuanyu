import { Button as ShadcnButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import React from 'react';
import { SwitchField } from '../../components/shared';
import { Icon } from '../../design/icons';
import { QiZhengReference } from './QiZhengReference';
import { GUOLAO_ALL_ASPECTS, MOIRA_PLANET_DEFS } from './qizhengConstants';
import type { QizhengDisplayConfig, QizhengRecord } from './qizhengTypes';

export interface QiZhengDisplaySettingsCardProps {
  displayTitleId: string;
  pick: boolean;
  classic: boolean;
  display: QizhengDisplayConfig;
  enabledAspects: string[];
  hiddenPlanets: string[];
  godFilterTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onDisplayChange: (patch: QizhengRecord) => void;
  onToggleAspect: (asp: string) => void;
  onTogglePlanet: (label: string) => void;
  onOpenGodFilter: () => void;
}

export const QiZhengDisplaySettingsCard: React.FC<QiZhengDisplaySettingsCardProps> = ({
  displayTitleId,
  pick,
  classic,
  display,
  enabledAspects,
  hiddenPlanets,
  godFilterTriggerRef,
  onDisplayChange,
  onToggleAspect,
  onTogglePlanet,
  onOpenGodFilter,
}) => (
  <Card as="section" variant="default" size="sm" aria-labelledby={displayTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
    <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
      <h3 id={displayTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">盘面显示</h3>
    </CardHeader>
    <CardContent className="@container/qizheng-display grid min-w-0 gap-2.5 px-2.5 py-2.5 md:gap-2 md:px-2 md:py-2">
      {!pick && !classic && (
        <div role="group" aria-label="相位类型" className="grid gap-1.5">
          <SwitchField size="sm" className="qizheng-display-switch" label="显示相位"
            checked={display.showAspects !== false} onChange={(value) => onDisplayChange({ showAspects: value })} />
          <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
            <span className="font-medium">相位类型</span>
            <span className="tabular-nums" title="已选相位">
              {GUOLAO_ALL_ASPECTS.filter((asp) => enabledAspects.includes(asp)).length} / {GUOLAO_ALL_ASPECTS.length}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 @min-[320px]/qizheng-display:grid-cols-7 @min-[320px]/qizheng-display:gap-x-[2px]">
            {GUOLAO_ALL_ASPECTS.map((asp) => (
              <ShadcnButton key={asp} type="button" variant="outline" size="field" className="qizheng-display-choice relative px-0"
                aria-pressed={enabledAspects.includes(asp)} onClick={() => onToggleAspect(asp)}>
                {asp}
              </ShadcnButton>
            ))}
          </div>
        </div>
      )}

      <div role="group" aria-label="星曜显隐" className="grid gap-1.5 border-t border-xy-border pt-2 first:border-t-0 first:pt-0">
        <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
          <span className="font-medium">星曜显隐</span>
          <span className="tabular-nums" title="已启用星曜">
            {MOIRA_PLANET_DEFS.filter((def) => !hiddenPlanets.includes(def.label)).length} / {MOIRA_PLANET_DEFS.length}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 @min-[284px]/qizheng-display:grid-cols-6">
          {MOIRA_PLANET_DEFS.map((def) => {
            const hidden = hiddenPlanets.includes(def.label);
            return (
              <ShadcnButton key={def.id} type="button" variant="outline" size="field" className="qizheng-display-choice relative px-0"
                aria-label={`${def.label} · ${def.fullName}`} aria-pressed={!hidden}
                title={hidden ? `显示${def.fullName}` : `隐藏${def.fullName}`} onClick={() => onTogglePlanet(def.label)}>
                {def.label}
              </ShadcnButton>
            );
          })}
        </div>
      </div>

      {!classic && (
        <>
          <div role="group" aria-label="标注与环层" className="grid gap-1.5 border-t border-xy-border pt-2">
            <span className="text-xs font-medium text-xy-text-secondary">标注与环层</span>
            <div className="grid gap-1 @min-[18rem]/qizheng-display:grid-cols-2">
              <SwitchField size="sm" className="qizheng-display-switch" label="庙旺标注" disabled={pick}
                checked={display.dignity !== false} onChange={(value) => onDisplayChange({ dignity: value })} />
              {!pick && (
                <>
                  <SwitchField size="sm" className="qizheng-display-switch" label="年岁限度环"
                    checked={display.ageRing !== false} onChange={(value) => onDisplayChange({ ageRing: value })} />
                  <SwitchField size="sm" className="qizheng-display-switch" label="流年神煞环"
                    checked={display.transitRing !== false} onChange={(value) => onDisplayChange({ transitRing: value })} />
                </>
              )}
              <SwitchField size="sm" className="qizheng-display-switch" label="西占宫位格"
                checked={display.westernHouseGrid !== false} onChange={(value) => onDisplayChange({ westernHouseGrid: value })} />
            </div>
          </div>
          <ShadcnButton ref={godFilterTriggerRef} type="button" variant="outline" size="field" aria-haspopup="dialog"
            className="w-full justify-start gap-1.5" onClick={onOpenGodFilter}>
            <Icon name="filter" className="size-3.5 text-xy-text-muted" />
            <span className="flex-1 text-left">神煞与容许度筛选</span>
            <Icon name="chevron" className="size-3 text-xy-text-muted" />
          </ShadcnButton>
          <QiZhengReference />
        </>
      )}
    </CardContent>
  </Card>
);
