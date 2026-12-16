import { Button } from '../../components/ui/button';
import { VedicSouthChart } from './VedicSouthChart';
import { VedicNorthChart } from './VedicNorthChart';
import { VedicEastChart } from './VedicEastChart';
import { INDIA_VARGA_GRID_OPTIONS } from '../../platform/india/indiaVargaSet';
import { SIGN_NAMES, VEDIC_DEFAULT_LOTS, VEDIC_DEFAULT_OBJECTS, type VedicPlanetNotation } from './vedicConstants';
import type { IndiaVargaCell } from './useVedicVargaCharts';
import { asRecord, asString, type VedicChartPoint, type VedicFields } from './vedicTypes';
import './varga-grid.css';

const QUAD_PRESETS: Array<{ label: string; fractals: number[] }> = [
  { label: '经典四盘 D1/9/10/12', fractals: [1, 9, 10, 12] },
  { label: '财富婚姻 D1/2/7/9', fractals: [1, 2, 7, 9] },
  { label: '精微业力 D1/9/30/60', fractals: [1, 9, 30, 60] },
];

export function VedicVargaGrid({
  cells,
  retry,
  chartStyle,
  fields,
  display,
  zeriMode,
  degreeDisplayMode,
  planetGlyphMode,
  planetNotationMode,
  aspectSourceId,
  selectedHouseNumber,
  onPlanetClick,
  onHouseClick,
  overlayBB,
  ayanamsaLabel,
  hsysLabel,
  vargaSet,
  onVargaSetChange,
}: {
  cells: IndiaVargaCell[];
  retry: (fractal: number) => void;
  chartStyle: string;
  fields: VedicFields;
  display: { planets: Iterable<string>; lots: Iterable<string> };
  zeriMode: boolean;
  degreeDisplayMode: 'degree' | 'full';
  planetGlyphMode: 'text' | 'glyph';
  planetNotationMode?: VedicPlanetNotation;
  aspectSourceId: string | null;
  selectedHouseNumber?: number | null;
  onPlanetClick: (id: string) => void;
  onHouseClick?: (houseNumber: number, signNumber: number) => void;
  overlayBB: boolean;
  ayanamsaLabel: string;
  hsysLabel: string;
  vargaSet?: number[];
  onVargaSetChange?: (fractals: number[]) => void;
}) {
  const activeKey = Array.isArray(vargaSet) ? vargaSet.join(',') : '';

  return (
    <div className="india-varga-comparison-wrap">
      {onVargaSetChange && (
        <div className="india-varga-preset-bar" role="group" aria-label="并列分盘快捷组合">
          {QUAD_PRESETS.map((preset) => {
            const isActive = activeKey === preset.fractals.join(',');
            return (
              <button
                key={preset.label}
                type="button"
                className={`india-varga-preset-pill${isActive ? ' is-active' : ''}`}
                aria-pressed={isActive}
                onClick={() => onVargaSetChange(preset.fractals)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
      <div role="group" aria-label="并列分盘" className={'india-varga-comparison' + (cells.length === 1 ? ' is-single' : '')}>
        {cells.map(({ fractal, result, error }) => {
          const label = INDIA_VARGA_GRID_OPTIONS.find((v) => v.fractal === fractal)?.name || '分盘';
          const referenceObjects = [...(result?.chart?.objects || []), ...(result?.lots || [])];
          const points = new Set<string>(zeriMode ? VEDIC_DEFAULT_OBJECTS : display.planets);
          const lots = new Set<string>(zeriMode ? VEDIC_DEFAULT_LOTS : display.lots);
          if (points.has('Asc')) {
            points.add('Ascendant');
            points.add('ASC');
          }
          const keep = (p: VedicChartPoint) =>
            Boolean(p.id) && (points.has(String(p.id)) || lots.has(String(p.id))) && Number.isFinite(Number(p.lon));
          const chartObj =
            result && {
              ...result,
              chart: { ...result.chart, objects: (result.chart?.objects || []).filter(keep) },
              lots: (result.lots || []).filter(keep),
            };
          const nadi = asRecord(result?.jyotish?.nadi);
          const bb = asRecord(nadi?.bhriguBindu);
          const index = typeof bb?.signIndex === 'number' ? bb.signIndex : undefined;
          const degree = Number(bb?.signlon);
          const overlayPoint =
            overlayBB && index !== undefined && Number.isInteger(index) && index >= 0 && index < 12
              ? {
                  signNumber: index + 1,
                  label: 'BB',
                  title:
                    'Bhrigu Bindu ' +
                    (asString(bb?.signLabel) || SIGN_NAMES[index + 1]) +
                    (bb?.signlon != null && Number.isFinite(degree) ? ' ' + degree.toFixed(1) + '°' : ''),
                }
              : undefined;
          const Board = chartStyle === 'south' ? VedicSouthChart : chartStyle === 'east' ? VedicEastChart : VedicNorthChart;
          const lagnaRef = asString(fields.indiaLagnaRef);
          const aspectParadigm = asString(fields.indiaAspectParadigm);
          const direction = fields.indiaDirection === 'clockwise'
            ? 'clockwise'
            : fields.indiaDirection === 'anticlockwise'
              ? 'anticlockwise'
              : undefined;
          return (
            <section
              key={fractal}
              data-varga-cell={fractal}
              role="group"
              aria-label={'D' + fractal + ' ' + label}
              className="india-varga-comparison-cell"
            >
              <header>
                <strong>D{fractal}</strong>
                <span>{label}</span>
              </header>
              {chartObj ? (
                <Board
                  {...(chartStyle !== 'south' ? { compact: true } : {})}
                  chartObj={chartObj}
                  referenceObjects={referenceObjects}
                  chartnum={fractal}
                  label={label}
                  lagnaRef={lagnaRef}
                  degreeDisplayMode={degreeDisplayMode}
                  planetGlyphMode={planetGlyphMode}
                  planetNotationMode={planetNotationMode}
                  aspectSourceId={aspectSourceId}
                  selectedHouseNumber={selectedHouseNumber}
                  aspectParadigm={aspectParadigm}
                  overlayPoint={overlayPoint}
                  onPlanetClick={onPlanetClick}
                  onHouseClick={onHouseClick}
                  ayanamsaLabel={ayanamsaLabel}
                  hsysLabel={hsysLabel}
                  direction={direction}
                />
              ) : (
                <div className="india-varga-comparison-state">
                  <p role={error ? 'alert' : 'status'}>{error || '正在计算 D' + fractal + '…'}</p>
                  {error && (
                    <Button type="button" onClick={() => retry(fractal)} aria-label={'重试 D' + fractal}>
                      重试
                    </Button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
