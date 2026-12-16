import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Grid2X2 } from 'lucide-react';
import React from 'react';
import { StudioSegmentedControl } from '../../components/workbench';
import type { VedicPlanetNotation } from './vedicConstants';
import type { VedicViewMode } from './vedicPlainGuide';

const CHART_STYLE_SHORT: Record<string, string> = {
  south: '南印',
  north: '北印',
  east: '东印',
};

export interface VedicMobileViewPopoverProps {
  chartStyle: string;
  onChartStyleChange: (style: string) => void;
  notationMode: VedicPlanetNotation;
  onNotationChange: (mode: VedicPlanetNotation) => void;
  viewMode: VedicViewMode;
  mobileStageView: 'chart' | 'list';
  activeStageChoice: 'single' | 'quad' | 'sbc' | 'tripataki';
  onStageViewSelect: (choice: 'single' | 'quad' | 'sbc' | 'tripataki') => void;
}

export const VedicMobileViewPopover: React.FC<VedicMobileViewPopoverProps> = ({
  chartStyle,
  onChartStyleChange,
  notationMode,
  onNotationChange,
  viewMode,
  mobileStageView,
  activeStageChoice,
  onStageViewSelect,
}) => {
  const styleLabel = CHART_STYLE_SHORT[chartStyle] || '南印';
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="vedic-mobile-view-trigger"
            aria-label="盘式与视图"
          />
        }
      >
        <span>{styleLabel} · 视图</span>
        <ChevronDown size={13} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="center" sideOffset={6} className="vedic-mobile-view-sheet" aria-label="盘式与视图">
        <div className="vedic-mobile-view-group">
          <span className="vedic-mobile-view-label">盘式选择</span>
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
        </div>
        <div className="vedic-mobile-view-group">
          <span className="vedic-mobile-view-label">星曜标注</span>
          <StudioSegmentedControl<VedicPlanetNotation>
            ariaLabel="星曜标注"
            value={notationMode}
            onValueChange={onNotationChange}
            options={[
              { value: 'cn', label: '中' },
              { value: 'abbr', label: 'Su' },
              { value: 'glyph', label: '符' },
            ]}
          />
        </div>
        {viewMode === 'pro' && mobileStageView === 'chart' && (
          <div className="vedic-mobile-view-group">
            <span className="vedic-mobile-view-label">盘面视图</span>
            <StudioSegmentedControl<'single' | 'quad' | 'sbc' | 'tripataki'>
              ariaLabel="盘面视图"
              value={activeStageChoice}
              onValueChange={onStageViewSelect}
              options={[
                { value: 'single', label: '单盘' },
                { value: 'quad', label: '2×2', icon: <Grid2X2 size={12} aria-hidden="true" /> },
                { value: 'sbc', label: '全吉' },
                { value: 'tripataki', label: '三旗' },
              ]}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
