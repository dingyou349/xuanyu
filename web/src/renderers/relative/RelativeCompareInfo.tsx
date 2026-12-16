import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useId } from "react";
import { appendPlanetHouseInfoById, splitPlanetHouseInfoText } from "../../ai/original/astro/planetHouseInfo";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { aspectMeaning, bodyMeaning, useAstroMeaningTooltip } from "../astro/AstroMeaningTooltip";
import { usePlanetHouseInfo } from "../astroSettings/planetHouseInfoStore";
import { pointLabel } from "./relativePanelCommon";
import type { CompareAspectRow, CompareContact, CompareMidpointRow } from "./RelativeComparePanel";

export const REFERENCE_MIDPOINT_SUBJECTS = [
  "Asc", "MC", "Desc", "IC", "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "Uranus", "Neptune", "Pluto", "Chiron", "North Node", "South Node", "Dark Moon", "Purple Clouds", "Syzygy", "Pars Fortuna",
];

type InfoTab = "aspect" | "antiscia" | "midpoint";
type Props = {
  name: string;
  innerName: string;
  directChart: unknown;
  natalChart: unknown;
  aspects?: CompareAspectRow[];
  antiscia?: CompareContact[];
  contraAntiscia?: CompareContact[];
  midpoints?: Record<string, CompareMidpointRow[]>;
  visibleSubjects: readonly string[];
  active: InfoTab;
  onChange: (tab: InfoTab) => void;
};

const ASPECT_NAMES: Record<number, string> = { 0: "合", 60: "六合", 90: "刑", 120: "拱", 180: "冲" };
const round3 = (value: unknown) => `${Math.round(Number(value) * 1000) / 1000}`;

/** The reference displays the outer person's contacts with the inner person's chart. */
export function RelativeCompareInfo({ name, innerName, directChart, natalChart, aspects, antiscia, contraAntiscia, midpoints, visibleSubjects, active, onChange }: Props) {
  const showHouse = usePlanetHouseInfo();
  const meaning = useAstroMeaningTooltip();
  const panelId = useId();
  const hasAntiscia = Array.isArray(antiscia);
  const hasMidpoints = !!midpoints && typeof midpoints === "object";
  const selected: InfoTab = (active === "antiscia" && !hasAntiscia) || (active === "midpoint" && !hasMidpoints) ? "aspect" : active;
  useEffect(() => {
    if (selected !== active) onChange(selected);
  }, [active, onChange, selected]);

  const point = (id: string, chart: unknown) => {
    const label = pointLabel(id);
    const { info } = splitPlanetHouseInfoText(appendPlanetHouseInfoById(label, chart, id, showHouse));
    return <span role="img" aria-label={label} {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id), label)}>
      {astroSymbol(id)}{info ? <span className="relative-compare-house-info">({info})</span> : null}
    </span>;
  };
  const aspect = (value: number, from: string, to: string) => {
    const label = ASPECT_NAMES[value] || `${value}度`;
    return <span role="img" aria-label={label} {...meaning.trigger<HTMLSpanElement>(aspectMeaning(value, from, to), label)}>{astroSymbol(`Asp${value}`)}</span>;
  };
  const contacts = (items: CompareContact[] | undefined, contra: boolean) => <section className="relative-compare-antiscia-section" aria-label={contra ? "反映点" : "映点"}>
    <div className="relative-compare-divider">{contra ? "反映点" : "映点"}</div>
    {!Array.isArray(items) ? <p role="status">当前方向暂无映点数据。</p> : items.map((item, index) =>
      <div className="relative-compare-antiscia-row" key={`${item.idA}-${item.idB}-${index}`}>
        {name}&nbsp;{point(item.idA, directChart)}&nbsp;与&nbsp;{innerName}&nbsp;{point(item.idB, natalChart)}&nbsp;成{contra ? "反映点" : "映点"}&nbsp;<span className="xy-telemetry-num">误差{round3(item.delta)}</span>
      </div>)}
  </section>;

  return <Tabs unstyled value={selected} onValueChange={value => {
    if (value === "aspect" || value === "antiscia" || value === "midpoint") onChange(value);
  }} className="relative-compare-info">
    <TabsList unstyled variant="segmented" shape="rounded" fill activateOnFocus aria-label="比较盘信息" className="relative-compare-info-tabs">
      {([["aspect", "相位"], ...(hasAntiscia ? [["antiscia", "映点"]] : []), ...(hasMidpoints ? [["midpoint", "中点"]] : [])] as Array<[InfoTab, string]>).map(([id, title]) =>
        <TabsTrigger unstyled key={id} value={id} id={`${panelId}-${id}`} aria-controls={panelId}>{title}</TabsTrigger>)}
    </TabsList>
    <div role="tabpanel" id={panelId} aria-labelledby={`${panelId}-${selected}`} tabIndex={0}>
    <div className="relative-compare-info-body" role="region" aria-label="比较盘信息内容">
      {selected === "aspect" && (!Array.isArray(aspects) ? <p role="status">当前方向暂无相位数据。</p> :
        <div className="relative-compare-aspect-grid">
          {aspects.filter(row => row.objects.length > 0).map(row => <div className="relative-compare-aspect-group" role="group" aria-label={`${name} ${pointLabel(row.id)}的相位`} key={row.id}>
            <div className="relative-compare-group-head">{name}&nbsp;{point(row.id, directChart)}</div>
            {row.objects.map((obj, index) => <div className="relative-compare-contact" key={`${obj.id}-${index}`}>
              {aspect(obj.aspect, row.id, obj.id)}&nbsp;{point(obj.id, natalChart)}&nbsp;<span className="relative-compare-orb xy-telemetry-num">误差{round3(obj.delta)}</span>
            </div>)}
          </div>)}
        </div>)}
      {selected === "antiscia" && <>{contacts(antiscia, false)}{contacts(contraAntiscia, true)}</>}
      {selected === "midpoint" && midpoints && REFERENCE_MIDPOINT_SUBJECTS.filter(key => visibleSubjects.includes(key) && Array.isArray(midpoints[key])).map(key =>
        <div className="relative-compare-midpoint-group" role="group" aria-label={`${name} ${pointLabel(key)}的中点`} key={key}>
          <div className="relative-compare-group-head">{name}&nbsp;{point(key, directChart)}</div>
          {midpoints[key].map((row, index) => <div className="relative-compare-contact" key={`${row.midpoint.idA}-${row.midpoint.idB}-${index}`}>
            {aspect(row.aspect, key, row.midpoint.idA)}&nbsp;({point(row.midpoint.idA, natalChart)}&nbsp;|&nbsp;{point(row.midpoint.idB, natalChart)})&nbsp;<span className="relative-compare-orb xy-telemetry-num">误差{round3(row.delta)}</span>
          </div>)}
        </div>)}
    </div>
    </div>
    {meaning.tooltip}
  </Tabs>;
}
