import { ResultFeedback } from "@/components/ui/feedback";
import { TabsContent } from "@/components/ui/tabs";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { TaiYiSourceDerivedPanel } from "./TaiYiSourceDerivedPanel";
import { CalcRow, Kv, SectionCard } from "./taiyiDeckPrimitives";
import {
  DOOR_FIELDS,
  DOOR_LIST_FIELDS,
  LIFE_HEXAGRAM_FIELDS,
  displayText,
  fenyeText,
  limitYunText,
  nayinText,
  panSectionRows,
  panSectionValue,
  type TaiyiDerivedState,
  type TaiyiDerivedSuccess,
  type TaiyiGejuItem,
  type TaiyiHeShenInfo,
  type TaiyiPanData,
  type TaiyiShenSuanItem,
  type TaiyiShiJingItem,
  type TaiyiShuliInfo,
  type TaiyiTabKey,
  type TaiyiVictoryInfo,
} from "./taiyiTypes";

export interface TaiyiDeckSecondaryTabsProps {
  pan: TaiyiPanData;
  isLifeStyle: boolean;
  backendPending: boolean;
  activeTab: TaiyiTabKey;
  derived: TaiyiDerivedState;
  derivedSuccess: TaiyiDerivedSuccess | null;
  shuli: TaiyiShuliInfo | null;
  geju: TaiyiGejuItem[];
  victory: TaiyiVictoryInfo | null;
  shiJing: TaiyiShiJingItem[] | null;
  heShen: TaiyiHeShenInfo | null;
  shenSuanEntries: Array<[string, TaiyiShenSuanItem]>;
}

export function TaiyiDeckSecondaryTabs({
  pan,
  isLifeStyle,
  backendPending,
  activeTab,
  derived,
  derivedSuccess: d,
  shuli,
  geju,
  victory,
  shiJing,
  heShen,
  shenSuanEntries,
}: TaiyiDeckSecondaryTabsProps) {
  const pickRows = (title: string) => panSectionRows(pan, title);
  const doorRows = pickRows("八门与宿曜");
  const rulingRows = pickRows("断法");
  const lifeRows = pickRows("命法");
  const lifeLimitRows = pickRows("命宫行限");
  const lifeSectionPresent = lifeRows.length > 0 || lifeLimitRows.length > 0;

  return (
    <>
      <TabsContent value="doors" keepMounted aria-label="太乙八门" className="taiyi-native-tabpanel">
        {doorRows.length ? (
          <>
            <SectionCard title="八门与八宫" lead rows={doorRows.filter((row) => DOOR_FIELDS.includes(String(row.label)))} listFields={DOOR_LIST_FIELDS} />
            <SectionCard title="宿曜与金函玉镜" rows={doorRows.filter((row) => !DOOR_FIELDS.includes(String(row.label)))} />
          </>
        ) : (
          <InspectorSection title="八门与宿曜">
            <ResultFeedback compact empty="本盘暂未提供「八门与宿曜」数据。请检查计算服务后重新起盘。" />
          </InspectorSection>
        )}
      </TabsContent>

      <TabsContent value="rulings" keepMounted aria-label="太乙断法页" className="taiyi-native-tabpanel">
        <SectionCard
          title="断法"
          lead
          rows={[...rulingRows.filter((row) => row.label === "胜负"), ...rulingRows.filter((row) => row.label !== "胜负")]}
        />
        <SectionCard title="七大兵法" rows={pickRows("七大兵法")} compact />
        <SectionCard title="博弈" rows={pickRows("博弈")} />
        {d ? (
          <>
            <div className="taiyi-native-card-grid">
              <InspectorSection title="数理 / 格局 / 纳音" label="太乙数理格局">
                <div className="taiyi-native-fields">
                  <Kv label="胜负" value={victory?.side} />
                  <Kv stacked label="断语" value={victory?.verdict} />
                </div>
                {Array.isArray(victory?.reasons) && victory.reasons.length > 0 && (
                  <ul className="taiyi-native-reasons">
                    {victory.reasons.map((reason, index) => (
                      <li key={`${String(reason)}-${index}`}>{displayText(reason)}</li>
                    ))}
                  </ul>
                )}
                <div className="taiyi-native-subhead">数理</div>
                <div className="taiyi-native-calculations">
                  <CalcRow metric label="主算" value={pan.homeCal} tags={shuli?.home} />
                  <CalcRow metric label="客算" value={pan.awayCal} tags={shuli?.away} />
                  <CalcRow metric label="定算" value={pan.setCal} tags={shuli?.set} />
                </div>
                <Kv label="太乙宫阴阳" value={shuli?.yinYang} />
                <div className="taiyi-native-subhead">格局</div>
                {geju.length > 0 ? (
                  <div className="taiyi-native-tag-list">
                    {geju.map((item, index) => (
                      <span key={`${String(item?.name)}-${index}`} className="taiyi-native-tag" data-tone="bad" title={item?.text}>
                        {displayText(item?.name)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <Kv label="格局" value="无显著掩迫囚格对" />
                )}
                <Kv label="纳音" value={nayinText(d.nayin)} />
              </InspectorSection>

              <InspectorSection title="断法推演" label="太乙断法">
                <Kv label="三垣" value={d.sanyuan} />
                <Kv label="太岁古名" value={d.taisuiAlias} />
                <Kv label="参将之算" value={shenSuanEntries.length > 0 ? `${shenSuanEntries.length}项` : null} />
                {shenSuanEntries.map(([name, item]) => (
                  <CalcRow key={name} label={name} value={item?.value} tags={item?.tags} />
                ))}
                <Kv stacked label="分野" value={fenyeText(d.fenye)} />
                <Kv label="八门吉凶" value={d.door ? `${displayText(d.door.door)}门·${displayText(d.door.jixiong)}` : null} />
                <Kv label="厄会" value={Array.isArray(d.ehui) ? (d.ehui.length ? d.ehui.join("、") : "无厄会") : null} />
                <Kv stacked label="限运" value={limitYunText(d.limitYun)} />
                <Kv
                  stacked
                  label="十精"
                  value={shiJing ? shiJing.map((item) => `${displayText(item?.name)}(${displayText(item?.role)})·${displayText(item?.at)}`).join("；") : null}
                />
                <Kv label="五子元" value={d.wuziyuan} />
                <Kv label="合神六合" value={heShen ? `${displayText(heShen.hegod)}·六合${displayText(heShen.he)}` : null} />
              </InspectorSection>
            </div>

            {Array.isArray(d.snapshot) && d.snapshot.length > 0 && (
              <details className="taiyi-native-details">
                <summary>完整盘文字快照</summary>
                <pre className="taiyi-native-pre">{d.snapshot.join("\n")}</pre>
              </details>
            )}
          </>
        ) : derived && "error" in derived ? (
          <ResultFeedback compact error={`派生失败：${derived.error}`} />
        ) : (
          <ResultFeedback compact empty="本盘暂未生成断法派生结果。" />
        )}

        {activeTab === "rulings" && <TaiYiSourceDerivedPanel result={pan as Record<string, unknown>} />}
      </TabsContent>

      <TabsContent value="life" keepMounted aria-label="太乙命法" className="taiyi-native-tabpanel">
        {lifeSectionPresent ? (
          <>
            <SectionCard title="命身与星曜" lead compact rows={lifeRows.filter((row) => !LIFE_HEXAGRAM_FIELDS.includes(String(row.label)))} />
            <SectionCard title="命卦" compact rows={lifeRows.filter((row) => LIFE_HEXAGRAM_FIELDS.includes(String(row.label)))} />
            <SectionCard title="命宫行限" rows={lifeLimitRows} listFields={["天盘", "十二命宫", "阳九行限", "百六行限"]} />
          </>
        ) : (
          isLifeStyle && (
            <>
              <ResultFeedback compact loading={backendPending} loadingText="正在读取命法数据…" empty={!backendPending && "本盘暂未提供命法数据。请检查计算服务后重新起盘。"} />
              <div className="taiyi-native-card-grid">
                <InspectorSection title="命局" label="太乙命法命局">
                  <Kv label="起盘方式" value={isLifeStyle ? "太乙命法" : pan?.options?.styleLabel} />
                  <Kv label="历史年号" value={panSectionValue(pan, ["年號", "历史年号"])} />
                  <Kv label="太乙纪元" value={`${displayText(pan.jiyuan || pan.jiyuanByYear)}${d?.sanyuan ? `·${displayText(d.sanyuan)}` : ""}`} />
                  <Kv label="性别" value={pan?.options?.sexLabel ?? pan?.sex} />
                  <Kv label="命局" value={panSectionValue(pan, ["命局"])} />
                  <Kv label="命宫" value={panSectionValue(pan, ["命宫", "安命宮"])} />
                  <Kv label="身宫" value={panSectionValue(pan, ["身宫", "安身宮"])} />
                  <Kv label="飞禄" value={panSectionValue(pan, ["飞禄", "飛祿"])} />
                  <Kv label="飞马" value={panSectionValue(pan, ["飞马", "飛馬"])} />
                  <Kv label="黑符" value={panSectionValue(pan, ["黑符"])} />
                  <Kv label="年卦 / 月卦" value={`${displayText(panSectionValue(pan, ["年卦"]))} / ${displayText(panSectionValue(pan, ["月卦"]))}`} />
                  <Kv label="十二命宫排列" value={panSectionValue(pan, ["十二命宫", "十二命宮排列"])} />
                  <Kv label="本盘局式（时计基盘）" value={pan?.kook?.text} />
                </InspectorSection>

                <InspectorSection title="行限" label="太乙命法行限">
                  <Kv label="阳九 / 百六" value={`${displayText(panSectionValue(pan, ["陽九", "阳九"]))} / ${displayText(panSectionValue(pan, ["百六"]))}`} />
                  <Kv label="阳九行限" value={panSectionValue(pan, ["陽九行限", "阳九行限"])} />
                  <Kv label="百六行限" value={panSectionValue(pan, ["百六行限"])} />
                </InspectorSection>
              </div>
            </>
          )
        )}
      </TabsContent>
    </>
  );
}
