import React from 'react';
import { LayoutGrid, List } from 'lucide-react';
import {
  StudioCommandBar,
  StudioCommandDivider,
  StudioModeSwitch,
  StudioSegmentedControl,
  TechniqueQuickFunctions,
} from '../../components/workbench';
import type { VedicPlanetNotation } from './vedicConstants';
import type { VedicViewMode } from './vedicPlainGuide';
import { VedicMobileViewPopover } from './VedicMobileViewPopover';

export interface VedicStudioCommandBarProps {
  phone: boolean;
  viewMode: VedicViewMode;
  onChangeViewMode: (next: VedicViewMode) => void;
  chartStyle: string;
  onChartStyleChange: (style: string) => void;
  notationMode: VedicPlanetNotation;
  onNotationChange: (next: VedicPlanetNotation) => void;
  activeStageChoice: 'single' | 'quad' | 'sbc' | 'tripataki';
  onStageViewSelect: (next: 'single' | 'quad' | 'sbc' | 'tripataki') => void;
  mobileStageView: 'chart' | 'list';
  onMobileStageViewChange: (next: 'chart' | 'list') => void;
  canPinSidebar: boolean;
  zeriMode: boolean;
  showPinnedDesktopSidebar: boolean;
  onTogglePinnedSidebar: () => void;
  showSettingsDrawer: boolean;
  onOpenSettingsDrawer: (trigger?: Element | null) => void;
}

export const VedicStudioCommandBar: React.FC<VedicStudioCommandBarProps> = ({
  phone,
  viewMode,
  onChangeViewMode,
  chartStyle,
  onChartStyleChange,
  notationMode,
  onNotationChange,
  activeStageChoice,
  onStageViewSelect,
  mobileStageView,
  onMobileStageViewChange,
  canPinSidebar,
  zeriMode,
  showPinnedDesktopSidebar,
  onTogglePinnedSidebar,
  showSettingsDrawer,
  onOpenSettingsDrawer,
}) => (
  <StudioCommandBar
    ariaLabel={phone ? '印占移动端控制栏' : '印占快捷控制栏'}
    left={
      <>
        <StudioModeSwitch
          ariaLabel="印占视图模式"
          value={viewMode}
          onChange={onChangeViewMode}
          compact={phone}
          plainLabel="简明解读"
          proLabel="专业研盘"
          compactPlainLabel="简明"
          compactProLabel="专业"
        />

        {!phone && (
          <>
            <StudioCommandDivider />
            <StudioSegmentedControl<string>
              ariaLabel="盘式快捷切换"
              value={chartStyle}
              onValueChange={onChartStyleChange}
              options={[
                { value: 'south', label: '南印' },
                { value: 'north', label: '北印' },
                { value: 'east', label: '东印' },
              ]}
            />
            <StudioSegmentedControl<VedicPlanetNotation>
              ariaLabel="星曜标注"
              value={notationMode}
              onValueChange={onNotationChange}
              options={[
                { value: 'cn', label: '中', title: '中文简称 (日/月/木)' },
                { value: 'abbr', label: 'Su', title: '国际简写 (Su/Mo/Ju)' },
                { value: 'glyph', label: '符', title: '天文符号' },
              ]}
            />
          </>
        )}

        {!phone && viewMode === 'pro' && (
          <>
            <StudioCommandDivider />
            <StudioSegmentedControl<'single' | 'quad' | 'sbc' | 'tripataki'>
              ariaLabel="盘面视图"
              value={activeStageChoice}
              onValueChange={onStageViewSelect}
              options={[
                { value: 'single', label: '单盘' },
                { value: 'quad', label: '2×2' },
                { value: 'sbc', label: '全吉' },
                { value: 'tripataki', label: '三旗' },
              ]}
            />
          </>
        )}
      </>
    }
    center={
      phone ? (
        <>
          <StudioSegmentedControl<'chart' | 'list'>
            ariaLabel="移动端主视图"
            value={mobileStageView}
            onValueChange={onMobileStageViewChange}
            options={[
              { value: 'chart', label: '盘面', icon: <LayoutGrid size={12} aria-hidden="true" /> },
              { value: 'list', label: '星表', icon: <List size={12} aria-hidden="true" /> },
            ]}
          />
          <VedicMobileViewPopover
            chartStyle={chartStyle}
            onChartStyleChange={onChartStyleChange}
            notationMode={notationMode}
            onNotationChange={onNotationChange}
            viewMode={viewMode}
            mobileStageView={mobileStageView}
            activeStageChoice={activeStageChoice}
            onStageViewSelect={onStageViewSelect}
          />
        </>
      ) : undefined
    }
    quickFunctions={
      <TechniqueQuickFunctions
        variant="inline"
        kind={['india', 'vedic', 'jyotish']}
        label="印度占星"
      />
    }
    sidebarControl={{
      canPin: canPinSidebar && !zeriMode,
      pinned: showPinnedDesktopSidebar,
      onTogglePin: onTogglePinnedSidebar,
      drawerOpen: showSettingsDrawer,
      onOpenDrawer: onOpenSettingsDrawer,
      settingsLabel: '参数',
      settingsAriaLabel: phone ? undefined : '印占参数设置',
      pinLabel: '固定参数栏',
      unpinLabel: '收起参数栏',
    }}
  />
);
