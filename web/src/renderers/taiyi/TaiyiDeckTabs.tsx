import type { RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { StudioProTable } from "../../components/workbench/StudioProTable";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import { LAYER3_BRANCH_GUA, taiyiPalaceDetails } from "./TaiyiBoardSvg";
import { resolveTaiyiDayConstLabel, resolveTaiyiYearBoundLabel } from "./taiyiDerived";
import { CalcRow, Kv, PalaceOccupants, SectionCard } from "./taiyiDeckPrimitives";
import { TaiyiDeckSecondaryTabs } from "./TaiyiDeckSecondaryTabs";
import {
  displayText,
  isRecord,
  panSectionRows,
  panSectionValue,
  windText,
  type TaiyiBranchRow,
  type TaiyiDerivedState,
  type TaiyiDerivedSuccess,
  type TaiyiGejuItem,
  type TaiyiHeShenInfo,
  type TaiyiPalaceRow,
  type TaiyiPanData,
  type TaiyiShenSuanItem,
  type TaiyiShiJingItem,
  type TaiyiShuliInfo,
  type TaiyiTabKey,
  type TaiyiVictoryInfo,
} from "./taiyiTypes";

type PalaceTableRow = TaiyiPalaceRow & { _index: number };

export interface TaiyiDeckTabsProps {
  deckRef: RefObject<HTMLElement | null>;
  phone: boolean;
  pan: TaiyiPanData;
  style: number;
  yearBound: "pillar" | "lunar";
  dayConst: "sync" | "literal";
  isLifeStyle: boolean;
  timeBasis: "direct" | "trueSolar";
  after23: number;
  timePlace: TimePlaceValue;
  latitude?: number;
  longitude?: number;
  juText: string | null;
  dun: string | null;
  gameLabel: string;
  schoolBasis: string | null | undefined;
  backendPending: boolean;
  derived: TaiyiDerivedState;
  derivedSuccess: TaiyiDerivedSuccess | null;
  shuli: TaiyiShuliInfo | null;
  geju: TaiyiGejuItem[];
  victory: TaiyiVictoryInfo | null;
  shiJing: TaiyiShiJingItem[] | null;
  heShen: TaiyiHeShenInfo | null;
  shenSuanEntries: Array<[string, TaiyiShenSuanItem]>;
  branch12: TaiyiBranchRow[];
  palace16: TaiyiPalaceRow[];
  visibleTabs: ReadonlyArray<{ key: TaiyiTabKey; label: string }>;
  activeTab: TaiyiTabKey;
  onActiveTabChange: (tab: TaiyiTabKey) => void;
  palaceDetail: ReturnType<typeof taiyiPalaceDetails> | null;
  onSelectPalace: (index: number | null) => void;
  onClearPalace: () => void;
}

export function TaiyiDeckTabs({
  deckRef,
  phone,
  pan,
  style,
  yearBound,
  dayConst,
  isLifeStyle,
  timeBasis,
  after23,
  timePlace,
  latitude,
  longitude,
  juText,
  dun,
  gameLabel,
  schoolBasis,
  backendPending,
  derived,
  derivedSuccess: d,
  shuli,
  geju,
  victory,
  shiJing,
  heShen,
  shenSuanEntries,
  branch12,
  palace16,
  visibleTabs,
  activeTab,
  onActiveTabChange,
  palaceDetail,
  onSelectPalace,
  onClearPalace,
}: TaiyiDeckTabsProps) {
  const pickRows = (title: string) => panSectionRows(pan, title);
  const lifeRows = pickRows("命法");
  const lifeLimitRows = pickRows("命宫行限");
  const lifeSectionPresent = lifeRows.length > 0 || lifeLimitRows.length > 0;

  const conclusionSource = isRecord(pan.raw) ? pan : null;
  const conclusionRaw = conclusionSource && isRecord(conclusionSource.raw) ? conclusionSource.raw : null;
  const conclusionJu = conclusionRaw && isRecord(conclusionRaw["局式"]) ? conclusionRaw["局式"]["文"] : undefined;
  const conclusionHome = conclusionRaw && Array.isArray(conclusionRaw["主算"]) ? conclusionRaw["主算"][0] : undefined;
  const conclusionAway = conclusionRaw && Array.isArray(conclusionRaw["客算"]) ? conclusionRaw["客算"][0] : undefined;
  const conclusionTaiyiText = (() => {
    const god = displayText(conclusionRaw?.["太乙"]);
    const palace = displayText(conclusionSource?.taiyiPalace);
    if (!palace || palace === god) return god;
    return `${god} · ${palace}`;
  })();

  return (
    <aside className="taiyi-native-deck" data-testid="taiyi-deck" aria-label="太乙信息甲板" ref={deckRef}>
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (visibleTabs.some((tab) => tab.key === value)) onActiveTabChange(value as TaiyiTabKey);
        }}
        className="min-w-0 flex-col gap-0"
      >
        <div className="taiyi-native-tabbar">
          {!phone && <h3 data-inspector-title="">太乙判读</h3>}
          <TabsList
            variant={visibleTabs.length <= 5 ? "segmented" : "line"}
            shape="rounded"
            fill
            activateOnFocus
            aria-label="太乙面板页签"
            className="taiyi-native-tablist"
          >
            {visibleTabs.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="overview" keepMounted aria-label="太乙概览" className="taiyi-native-tabpanel">
          {isLifeStyle && lifeSectionPresent && (
            <SectionCard title="命身速览" lead compact rows={lifeRows.filter((row) => ["命宫", "身宫"].includes(String(row.label)))} />
          )}
          <InspectorSection title="三算摘要" className="taiyi-native-lead">
            <div className="taiyi-native-calculations">
              <CalcRow metric label="主算" value={pan.homeCal} tags={shuli?.home} />
              <CalcRow metric label="客算" value={pan.awayCal} tags={shuli?.away} />
              <CalcRow metric label="定算" value={pan.setCal} tags={shuli?.set} />
            </div>
            <div className="taiyi-native-fields">
              <Kv label="太乙宫阴阳" value={shuli?.yinYang} />
              <Kv label="胜负" value={victory ? `${displayText(victory.side)} — ${displayText(victory.verdict)}` : null} />
            </div>
          </InspectorSection>
          <InspectorSection title="盘面要素摘要">
            <div className="taiyi-native-field-grid">
              <KeyValueRow layout="stacked" label="太乙数" value={displayText(pan.taiyiNum)} />
              <KeyValueRow layout="stacked" label="太乙落宫" value={displayText(pan.taiyiPalace)} />
              <KeyValueRow layout="stacked" label="文昌" value={displayText(pan.skyeyes)} />
              <KeyValueRow layout="stacked" label="始击" value={displayText(pan.sf)} />
              <KeyValueRow layout="stacked" label="定目" value={displayText(pan.se)} />
              <KeyValueRow layout="stacked" label="计神" value={displayText(pan.jigod)} />
              <KeyValueRow
                layout="stacked"
                label="合神"
                value={displayText(heShen ? `${displayText(heShen.hegod)}（六合${displayText(heShen.he)}）` : pan.hegod)}
              />
              <KeyValueRow layout="stacked" label="太岁" value={displayText(pan.taishui)} />
              <KeyValueRow layout="stacked" label="飞鸟" value={displayText(pan.flybird)} />
            </div>
          </InspectorSection>
          <InspectorSection title="时空基准">
            <KeyValueRow
              label="当地时间"
              value={
                <>
                  {displayText(pan.clockTime)}
                  {timePlace.zone && <span className="block font-normal text-xy-text-muted">UTC{timePlace.zone}</span>}
                </>
              }
            />
            <Kv label="真太阳时" value={pan.realSunTime} />
            {pan.calculationTime && timeBasis === "trueSolar" && <Kv label="用于起盘" value={pan.calculationTime} />}
            <Kv label="地点" value={timePlace.cityName || (latitude !== undefined && longitude !== undefined ? `${longitude} / ${latitude}` : null)} />
            <Kv label="农历" value={pan.lunarText} />
            <Kv label="四柱" value={pan.ganzhi && [pan.ganzhi.year, pan.ganzhi.month, pan.ganzhi.day, pan.ganzhi.time].filter(Boolean).join(" ")} />
            <Kv label="节气" value={pan.jiedelta} />
            <Kv label="时间基准" value={timeBasis === "trueSolar" ? "真太阳时" : "当地时间"} />
            <Kv label="换日" value={after23 ? "23点算第二天" : "24点算第二天"} />
          </InspectorSection>
          <InspectorSection title="起局">
            <Kv label="起盘方式" value={pan.options?.styleLabel || (style === 5 ? "太乙命法" : null)} />
            <Kv label="历史年号" value={pan.reignYear || panSectionValue(pan, ["年號", "年号"])} />
            <Kv label="太乙纪元" value={pan.calendarEra || pan.jiyuan || panSectionValue(pan, ["紀元"])} />
            <Kv label="五子元" value={d?.wuziyuan} />
            {!isLifeStyle && (
              <>
                <Kv label="阴阳遁" value={dun ? `${dun}遁` : null} />
                <Kv label="古法公式" value={pan.options?.methodLabel || pan.options?.accumLabel} />
                <Kv label="古法出处" value={pan.options?.methodSource} />
                <Kv label="年月计交界" value={pan.options?.yearBoundLabel || resolveTaiyiYearBoundLabel(yearBound)} />
                {style === 2 && <Kv label="日计积日" value={pan.options?.dayConstLabel || resolveTaiyiDayConstLabel(dayConst)} />}
                <Kv label="博弈" value={gameLabel} />
                <Kv label="流派" value={pan._schoolNote || "沿用底盘"} />
                {schoolBasis && (
                  <p className="taiyi-native-meta" data-testid="taiyi-school-basis">
                    {schoolBasis}
                  </p>
                )}
              </>
            )}
            <Kv label="积数" value={pan.accNum} />
            {pan.zhao && <Kv label="命式" value={pan.zhao} />}
            <Kv label="局式" value={juText} />
          </InspectorSection>

          <div className="taiyi-native-card-grid">
            {conclusionRaw && (
              <InspectorSection title={schoolBasis ? "底盘原结论" : "盘面结论"}>
                <div className="taiyi-native-fields" data-testid="taiyi-backend-conclusion">
                  <Kv label="局式" value={conclusionJu} />
                  <Kv label="太乙 / 落宫" value={conclusionTaiyiText} />
                  <Kv label="主算 / 客算" value={`${displayText(conclusionHome)} / ${displayText(conclusionAway)}`} />
                </div>
              </InspectorSection>
            )}
            <InspectorSection title="将参与诸神">
              <Kv label="主大将 / 客大将 / 定大将" value={`${displayText(pan.homeGeneral)} / ${displayText(pan.awayGeneral)} / ${displayText(pan.setGeneral)}`} />
              <Kv label="主参将 / 客参将 / 定参将" value={`${displayText(pan.homeVGen)} / ${displayText(pan.awayVGen)} / ${displayText(pan.setVGen)}`} />
              <Kv label="五福 / 大游 / 小游" value={`${displayText(pan.wufuNum)} / ${displayText(pan.bigyoNum)} / ${displayText(pan.smyoNum)}`} />
              <Kv label="君基 / 臣基 / 民基" value={`${displayText(pan.kingbase)} / ${displayText(pan.officerbase)} / ${displayText(pan.pplbase)}`} />
              <Kv label="四神 / 天乙 / 地乙" value={`${displayText(pan.fgd)} / ${displayText(pan.skyyi)} / ${displayText(pan.earthyi)}`} />
              <Kv label="直符 / 飞符" value={`${displayText(pan.zhifu)} / ${displayText(pan.flyfu)}`} />
              <Kv label="三风 / 五风 / 八风" value={`${displayText(pan.threewindNum)} / ${displayText(pan.fivewindNum)} / ${displayText(pan.eightwindNum)}`} />
            </InspectorSection>
          </div>
        </TabsContent>

        <TabsContent value="palaces" keepMounted aria-label="太乙十六宫页" className="taiyi-native-tabpanel">
          {palaceDetail && (
            <InspectorSection
              title={palaceDetail.title}
              description={palaceDetail.kind}
              className="taiyi-native-lead"
              action={
                <ShadcnButton type="button" size="sm" variant="ghost" className="max-[767px]:min-h-(--xy-touch)" onClick={onClearPalace}>
                  清除
                </ShadcnButton>
              }
            >
              {palaceDetail.meaning && <p className="taiyi-native-meta">{palaceDetail.meaning}</p>}
              <div className="taiyi-native-fields">
                {palaceDetail.fenye && <Kv stacked label="分野" value={palaceDetail.fenye} />}
                <Kv stacked label="驻神" value={palaceDetail.occupants?.length ? palaceDetail.occupants : "无临宫星曜"} />
                {palaceDetail.roles.length > 0 && <Kv stacked label="落点" value={palaceDetail.roles} />}
                {palaceDetail.patterns.length > 0 && <Kv stacked label="格局" value={palaceDetail.patterns} />}
              </div>
            </InspectorSection>
          )}
          <StudioProTable<PalaceTableRow>
            title="太乙十六宫"
            wrap
            note="点击任意宫位行即可联动左侧太乙圆盘高亮并查看该宫分野与格局。"
            rows={palace16.map((row, idx) => ({ ...row, _index: idx }))}
            getRowKey={(row) => String(row.palace)}
            getHighlightKey={(row) => String(row.palace)}
            selectedKey={palaceDetail?.palace ?? null}
            onSelectRow={(row) => {
              const svgIdx = LAYER3_BRANCH_GUA.indexOf(String(row.palace));
              if (svgIdx >= 0) onSelectPalace(svgIdx);
            }}
            searchable
            searchPlaceholder="筛选宫位或临宫星曜…"
            filters={[{ key: "occupied", label: "仅看有星曜", predicate: (row) => Array.isArray(row.items) && row.items.length > 0 }]}
            interactionHint="点击宫位行与太乙十六宫圆盘双向联动"
            columns={[
              {
                key: "palace",
                header: "宫位",
                rowHeader: true,
                nowrap: true,
                searchValue: (row) => String(row.palace ?? ""),
                render: (row) => String(row.palace ?? ""),
              },
              {
                key: "items",
                header: "临宫星曜",
                searchValue: (row) => (Array.isArray(row.items) ? row.items.join(" ") : ""),
                render: (row) => <PalaceOccupants items={row.items} empty="无临宫星曜" />,
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="spirits" keepMounted aria-label="太乙神煞" className="taiyi-native-tabpanel">
          <InspectorSection title="十精（二目·八将）" label="太乙十精" className="taiyi-native-lead">
            {shiJing && shiJing.length > 0 ? (
              <ul className="taiyi-native-spirit-grid" role="list">
                {shiJing.map((item, index) => (
                  <li key={`${String(item?.name)}-${index}`}>
                    <strong>
                      {displayText(item?.name)}·{displayText(item?.at)}
                    </strong>
                    <span className="taiyi-native-tag" data-role={typeof item?.role === "string" ? item.role : undefined}>
                      {displayText(item?.role)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <ResultFeedback compact empty="本盘暂未生成十精。" />
            )}
          </InspectorSection>

          <InspectorSection title="十二支落神" label="太乙十二支落神">
            {branch12.length > 0 ? (
              <div className="taiyi-native-field-grid">
                {branch12.map((row) => (
                  <KeyValueRow key={row.branch} layout="stacked" label={displayText(row.branch)} value={<PalaceOccupants items={row.items} empty="无落神" />} />
                ))}
              </div>
            ) : (
              <ResultFeedback compact empty="本盘暂未返回十二支落神。" />
            )}
          </InspectorSection>

          <div className="taiyi-native-card-grid">
            <InspectorSection title="将神与基" label="太乙将神与基">
              <Kv label="主大将 / 主参将" value={`${displayText(pan.homeGeneralPalace)}(${displayText(pan.homeGeneral)}) / ${displayText(pan.homeVGenPalace)}(${displayText(pan.homeVGen)})`} />
              <Kv label="客大将 / 客参将" value={`${displayText(pan.awayGeneralPalace)}(${displayText(pan.awayGeneral)}) / ${displayText(pan.awayVGenPalace)}(${displayText(pan.awayVGen)})`} />
              <Kv label="定大将 / 定参将" value={`${displayText(pan.setGeneralPalace)}(${displayText(pan.setGeneral)}) / ${displayText(pan.setVGenPalace)}(${displayText(pan.setVGen)})`} />
              <Kv label="君基 / 臣基 / 民基" value={`${displayText(pan.kingbase)} / ${displayText(pan.officerbase)} / ${displayText(pan.pplbase)}`} />
              <Kv label="四神 / 天乙 / 地乙" value={`${displayText(pan.fgd)} / ${displayText(pan.skyyi)} / ${displayText(pan.earthyi)}`} />
              <Kv label="直符 / 飞符" value={`${displayText(pan.zhifu)} / ${displayText(pan.flyfu)}`} />
              <Kv label="五福 / 帝符 / 太尊" value={`${displayText(pan.wufuPalace)}(${displayText(pan.wufuNum)}) / ${displayText(pan.kingfu)} / ${displayText(pan.taijun)}`} />
              <Kv label="飞鸟" value={pan.flybird} />
              <Kv label="合神六合" value={heShen ? `${displayText(heShen.hegod)}·六合${displayText(heShen.he)}` : null} />
              <Kv label="太岁古名" value={d?.taisuiAlias} />
              <div className="taiyi-native-subhead">诸神之算</div>
              {shenSuanEntries.length > 0 ? (
                shenSuanEntries.map(([name, item]) => <CalcRow key={name} label={name} value={item?.value} tags={item?.tags} />)
              ) : (
                <Kv label="诸神之算" value={null} />
              )}
            </InspectorSection>

            <InspectorSection title="风游" label="太乙风游">
              <Kv label="三风 / 五风 / 八风" value={`${windText(pan, "threewind")} / ${windText(pan, "fivewind")} / ${windText(pan, "eightwind")}`} />
              <Kv label="大游 / 小游" value={`${windText(pan, "bigyo")} / ${windText(pan, "smyo")}`} />
            </InspectorSection>

            <SectionCard title="太乙诸神" rows={pickRows("太乙诸神")} compact />
            <SectionCard title="原盘风游" rows={pickRows("风游")} compact />
            <SectionCard title="十二神" rows={pickRows("十二神")} />
          </div>
        </TabsContent>

        <TaiyiDeckSecondaryTabs
          pan={pan}
          isLifeStyle={isLifeStyle}
          backendPending={backendPending}
          activeTab={activeTab}
          derived={derived}
          derivedSuccess={d}
          shuli={shuli}
          geju={geju}
          victory={victory}
          shiJing={shiJing}
          heShen={heShen}
          shenSuanEntries={shenSuanEntries}
        />
      </Tabs>
    </aside>
  );
}
