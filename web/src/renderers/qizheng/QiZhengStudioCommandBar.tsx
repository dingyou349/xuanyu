import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { CircleDot, Rows3 } from 'lucide-react';
import React from 'react';
import { TermTooltip } from '../../components/shared/TermTooltip';
import {
  StudioCommandBar,
  StudioModeSwitch,
  StudioSegmentedControl,
  TechniqueQuickFunctions,
} from '../../components/workbench';
import { QIZHENG_CHART_STYLES } from './qizhengConstants';
import type { QiZhengRingDensity } from './qizhengPlainGuide';
import type { QizhengRecord } from './qizhengTypes';

export interface QiZhengStudioCommandBarProps {
  chartName?: string;
  chartStyleName: string;
  style: string;
  usingFull: boolean;
  isEmbeddedPreview: boolean;
  phone: boolean;
  zeriMode: boolean;
  canUsePlainMode: boolean;
  effectiveViewMode: 'plain' | 'pro';
  onViewModeChange: (next: 'plain' | 'pro') => void;
  ringDensity: QiZhengRingDensity;
  onRingDensityChange: (next: QiZhengRingDensity) => void;
  fields: QizhengRecord;
  qzChart: QizhengRecord;
  electionLifeDeg?: number | null;
  lifeDegreeSummary: string;
  lifeMasterSummary: string;
  sunMomentShort: string;
  mobileBoardView: 'wheel' | 'cards';
  onMobileBoardViewChange: (next: 'wheel' | 'cards') => void;
  canPinSidebar: boolean;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
  onFieldsChange: (patch: Record<string, unknown>) => void;
  onClearSelection: () => void;
}

export const QiZhengStudioCommandBar: React.FC<QiZhengStudioCommandBarProps> = ({
  chartName,
  chartStyleName,
  style,
  usingFull,
  isEmbeddedPreview,
  phone,
  zeriMode,
  canUsePlainMode,
  effectiveViewMode,
  onViewModeChange,
  ringDensity,
  onRingDensityChange,
  fields,
  qzChart,
  electionLifeDeg,
  lifeDegreeSummary,
  lifeMasterSummary,
  sunMomentShort,
  mobileBoardView,
  onMobileBoardViewChange,
  canPinSidebar,
  isPinnedLeft,
  onTogglePin,
  drawerOpen,
  onOpenDrawer,
  onFieldsChange,
  onClearSelection,
}) => (
  <StudioCommandBar
    className="qizheng-command-bar"
    ariaLabel="七政四余工具栏"
    left={
      <>
        {!isEmbeddedPreview && <h2 className="qizheng-command-title">{chartName || chartStyleName}</h2>}
        <span
          className="qizheng-command-pill xy-studio-meta-pill"
          title={usingFull && style !== 'pick' ? `真太阳时：${sunMomentShort}` : undefined}
        >
          {style === 'pick' ? (
            <>立命 {electionLifeDeg == null ? '暂无数据' : `${electionLifeDeg.toFixed(1)}°`}</>
          ) : !usingFull ? (
            <>
              <TermTooltip term="命宫身宫" domain="qizheng" mode={effectiveViewMode}>
                命宫
              </TermTooltip>{' '}
              {typeof qzChart.mingGongBranchName === 'string' && qzChart.mingGongBranchName
                ? qzChart.mingGongBranchName
                : '暂无数据'}
            </>
          ) : (
            <>
              <TermTooltip term="政余曜" domain="qizheng" mode={effectiveViewMode}>
                命度
              </TermTooltip>{' '}
              {lifeDegreeSummary}
              {!isEmbeddedPreview ? ` · 命主 ${lifeMasterSummary}` : ''}
            </>
          )}
        </span>

        {canUsePlainMode && (
          <StudioModeSwitch
            ariaLabel="七政视图模式"
            value={effectiveViewMode}
            onChange={onViewModeChange}
            compact={phone || isEmbeddedPreview}
            plainLabel="简明解读"
            proLabel="专业研盘"
            compactPlainLabel="简明"
            compactProLabel="专业"
          />
        )}
      </>
    }
    center={
      <>
        <Select
          value={style === 'vertical' ? 'qizhengkin' : style}
          onValueChange={(nextValue) => {
            if (!nextValue) return;
            onClearSelection();
            onFieldsChange({ chartStyle: String(nextValue) });
          }}
        >
          <SelectTrigger
            aria-label="星盘样式快切"
            className="qizheng-style-quick-trigger inline-flex w-auto shrink-0 h-7 min-h-7 px-2.5 py-0 gap-1.5 text-xs font-semibold max-md:h-(--xy-touch) max-md:min-h-(--xy-touch) max-md:text-[13px]"
          >
            <span>{chartStyleName}</span>
          </SelectTrigger>
          <SelectContent>
            {QIZHENG_CHART_STYLES.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} data-value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!phone && style === 'moira' && (
          <StudioSegmentedControl<QiZhengRingDensity>
            ariaLabel="星盘环层清晰度"
            value={ringDensity}
            onValueChange={onRingDensityChange}
            options={[
              { value: 'clean', label: '净盘' },
              { value: 'standard', label: '标准' },
              { value: 'full', label: '全环' },
            ]}
          />
        )}

        {style === 'classic' && (
          <StudioSegmentedControl<'square' | 'circle'>
            ariaLabel="经典原盘形态"
            value={(fields.classicShape || 'square') === 'circle' ? 'circle' : 'square'}
            onValueChange={(val) => {
              onClearSelection();
              onFieldsChange({ classicShape: val });
            }}
            options={[
              { value: 'square', label: '方盘' },
              { value: 'circle', label: '圆盘' },
            ]}
          />
        )}

        {style === 'pick' && (
          <StudioSegmentedControl<'horizon' | 'quick'>
            ariaLabel="天星择日动盘模式"
            value={fields.dynMode === 'quick' ? 'quick' : 'horizon'}
            onValueChange={(val) => onFieldsChange({ dynMode: val })}
            options={[
              { value: 'horizon', label: '地平' },
              { value: 'quick', label: '黄道' },
            ]}
          />
        )}

        {!usingFull && (
          <StudioSegmentedControl<'none' | 'active'>
            ariaLabel="坚七政本命与流时快切"
            value={(fields.qizhengKinTransitMode || 'none') === 'none' ? 'none' : 'active'}
            onValueChange={(val) =>
              onFieldsChange({ qizhengKinTransitMode: val === 'active' ? 'now' : 'none' })
            }
            options={[
              { value: 'none', label: '本命' },
              { value: 'active', label: '流时' },
            ]}
          />
        )}
      </>
    }
    quickFunctions={
      <TechniqueQuickFunctions variant="inline" kind={['qizhengkin', 'qizheng']} label="七政四余" />
    }
    actions={
      phone ? (
        <StudioSegmentedControl<'wheel' | 'cards'>
          ariaLabel="七政移动视图"
          value={mobileBoardView}
          onValueChange={onMobileBoardViewChange}
          options={[
            {
              value: 'wheel',
              icon: <CircleDot size={12} aria-hidden="true" />,
              label:
                style === 'pick'
                  ? '择日盘'
                  : style === 'classic' && (fields.classicShape || 'square') !== 'circle'
                    ? '方盘'
                    : '圆盘',
            },
            {
              value: 'cards',
              icon: <Rows3 size={12} aria-hidden="true" />,
              label: style === 'pick' ? '动星表' : '列表',
            },
          ]}
        />
      ) : undefined
    }
    sidebarControl={{
      canPin: canPinSidebar && !zeriMode,
      pinned: isPinnedLeft,
      onTogglePin,
      drawerOpen,
      onOpenDrawer,
      settingsLabel: '参数',
      settingsAriaLabel: '七政参数设置',
      pinLabel: '固定参数栏',
      unpinLabel: '收起参数栏',
    }}
  />
);
