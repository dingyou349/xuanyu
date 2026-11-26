import { CivilDateTimeInput, CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { XQSelect, XQSegmentedControl, XQCheckbox } from "../../components/xq-ui";
import { STARQUE_DECK_GROUPS, availableSpreads, STARQUE_SPREADS,
  type SourceDeck, type StarqueSettings } from "./starqueNativeContract";
import { sourceDeckHasRealArt, sourceDeckArtNote } from "./starqueCardArt";
import { parseAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { seedDisplayText } from "../../platform/castRandom";
import { DivinationTimeField, type DivinationMoment } from "../horary/DivinationTimeField";

interface OriginalNativeSidebar {
  deck:SourceDeck;
  spreadId:string;
  settings:StarqueSettings;
  changeSetting:<K extends keyof StarqueSettings>(key:K,value:StarqueSettings[K])=>void;
  seedMode:"birth"|"manual"|"random";
  setSeedMode:(v:"birth"|"manual"|"random")=>void;
  manualSeed:string;
  setManualSeed:(v:string)=>void;
  questionDraft:string;
  setQuestionDraft:(value:string)=>void;
  commitQuestion:()=>void;
  lockSeed:()=>void;
  currentSeed?:string;
  canLockSeed:boolean;
  geo:{lat:string;lon:string};
  zone:string;
  openLocation:()=>void;
  confirmTime:(value?: DivinationMoment)=>void;
}
const REVERSED_READINGS = [
  ["stored","预存逆位义"],["blocked","受阻/压抑"],["internal","内化/私密"],
  ["opposite","相反/反义"],["reduced","减弱"],["excess","过度/失衡"],
  ["delayed","延迟/时机"],["projection","投射"],["misuse","误用/错向"],
  ["negation","不是/没有"],["breakthrough","突破/解脱"],
  ["re_words","回撤/重审"],["retreat","回退前课"],
].map(([value,label])=>({value,label}));
const SIGNS = [
  ["Aries", "白羊"], ["Taurus", "金牛"], ["Gemini", "双子"], ["Cancer", "巨蟹"],
  ["Leo", "狮子"], ["Virgo", "处女"], ["Libra", "天秤"], ["Scorpio", "天蝎"],
  ["Sagittarius", "射手"], ["Capricorn", "摩羯"], ["Aquarius", "水瓶"], ["Pisces", "双鱼"],
].map(([value, label]) => ({ value, label }));
const COURTS = [["wands", "权杖"], ["cups", "圣杯"], ["swords", "宝剑"], ["pentacles", "钱币"]]
  .flatMap(([suit, suitLabel]) => [["page", "侍从"], ["knight", "骑士"], ["queen", "王后"], ["king", "国王"]]
    .map(([rank, rankLabel]) => ({ value: `${suit}_${rank}`, label: `${suitLabel}${rankLabel}` })));
const spreadCountText = (id: string, count: number) => id === "opening_of_key"
  ? "78 张 · 五操作" : id === "first_reversal" ? "翻至首张逆位" : `${count} 张`;
const spreadPreview = (positions: { label: string }[]) => positions.length
  ? `牌位：${positions.slice(0, 3).map(position => position.label).join(" · ")}${positions.length > 3 ? " …" : ""}`
  : undefined;
export interface TarotSidebarSettingsProps {
  castTime: string;
  setCastTime: (v: string) => void;
  stepSize: AstroCivilStep;
  setStepSize: (v: AstroCivilStep) => void;
  coords: string;
  adjustTime: (dir: number) => void;
  handleSetNow: () => void;
  school: string;
  setSchool: (v: string) => void;
  spreadMode: string;
  setSpreadMode: (v: string) => void;
  cardStyle: "symbol" | "real";
  setCardStyle: (v: "symbol" | "real") => void;
  allowReversed: boolean;
  setAllowReversed: (v: boolean) => void;
  showAdvanced: boolean;
  setShowAdvanced: (v: boolean) => void;
  hasBaseCard: boolean;
  setHasBaseCard: (v: boolean) => void;
  hasCutCard: boolean;
  setHasCutCard: (v: boolean) => void;
  majorCover: boolean;
  setMajorCover: (v: boolean) => void;
  hasBlankCard: boolean;
  native?:OriginalNativeSidebar;
  setHasBlankCard: (v: boolean) => void;
  /** Host-computed gate: only decks with bundled public-domain artwork expose 牌面样式. */
  deckHasRealArt?: boolean;
  snapshotActions?: React.ReactNode;
}

export function TarotSidebarSettings({
  castTime,
  setCastTime,
  stepSize,
  setStepSize,
  coords,
  adjustTime,
  handleSetNow,
  school,
  setSchool,
  spreadMode,
  setSpreadMode,
  cardStyle,
  setCardStyle,
  allowReversed,
  setAllowReversed,
  showAdvanced,
  setShowAdvanced,
  hasBaseCard,
  setHasBaseCard,
  hasCutCard,
  setHasCutCard,
  majorCover,
  setMajorCover,
  hasBlankCard,
  setHasBlankCard,
  native,
  deckHasRealArt,
  snapshotActions,
}: TarotSidebarSettingsProps) {
  const [isReadingSystemOpen, setIsReadingSystemOpen] = React.useState(true);
  const readingSystemId = React.useId();
  const artDeckId = native?.deck.id ?? ({
    RWS: "rws", Marseille: "tdm", Etteilla: "etteilla", Thoth: "thoth",
  } as Record<string, string>)[school] ?? school.toLowerCase();
  const showArtStyle = deckHasRealArt ?? sourceDeckHasRealArt(artDeckId);
  const artNote = sourceDeckArtNote(artDeckId);
  const selectedSpread = native ? STARQUE_SPREADS[native.spreadId] : undefined;
  const spreadGroup = native ? availableSpreads(native.deck).find(group => group.items.some(item => item.id === native.spreadId))?.group : undefined;
  let moment: DivinationMoment | undefined;
  if (native) {
    try { moment = { ...parseAstroCivilTime(castTime), zone: native.zone }; }
    catch { /* The text field below allows the user to repair an invalid archived date. */ }
  }
  return (
    <aside data-workbench-settings="" className="tarot-sidebar-settings" aria-label="塔罗起卦与盘面设置">
      <div className="tarot-setting-group tarot-setting-group-deck">
        <span className="setting-title">牌组与牌阵</span>
        <div className="grid gap-2">
          <XQSelect
            label="流派 / 牌组"
            value={school}
            onChange={(s) => setSchool(s)}
            groups={native ? STARQUE_DECK_GROUPS.map(g=>({header:g.group,
              options:g.items.map(d=>({value:d.id,label:d.title+" ("+d.count+"张)"}))})) : undefined}
            options={[
              { value: "RWS", label: "Rider-Waite-Smith (RWS) 韦特·史密斯 (78张)" },
              { value: "Marseille", label: "Classic Marseille 马赛塔罗 (78张)" },
              { value: "Etteilla", label: "Grand Etteilla 埃蒂拉（原生 78 张完整报告）" },
              { value: "Thoth", label: "Aleister Crowley Thoth 透特塔罗 (78张)" },
            ]}
          />
          <XQSelect
            label="牌阵模式"
            value={spreadMode}
            onChange={(m) => setSpreadMode(m)}
            searchable
            searchPlaceholder="搜索牌阵…"
            groups={native ? availableSpreads(native.deck).map(g=>({header:g.group,
              options:g.items.map(sp=>({value:sp.id,label:sp.label,detail:spreadCountText(sp.id, sp.count),preview:spreadPreview(sp.positions)}))})) : undefined}
            options={[
              { value: "past_present_future", label: "三张(过去·现在·未来)" },
              { value: "single", label: "单张神谕 (每日指引)" },
              { value: "triangle", label: "圣三角牌阵" },
              { value: "celtic", label: "凯尔特十字牌阵 (十张)" },
            ]}
          />
          {selectedSpread && <div className="tarot-spread-help" aria-label="所选牌阵说明">
            <p>{spreadCountText(native!.spreadId, selectedSpread.count)}{spreadGroup ? ` · ${spreadGroup}` : ""}</p>
            {selectedSpread.positions.length > 0 && <details>
              <summary>查看牌位说明</summary>
              <ol>{selectedSpread.positions.map(position => <li key={position.key}>
                <strong>{position.label}</strong>{position.meaning ? `：${position.meaning}` : ""}
              </li>)}</ol>
            </details>}
          </div>}
        </div>
      </div>

      {native && <div className="tarot-setting-group tarot-setting-group-seed">
        <span className="setting-title">种子与所问</span>
        <div className="grid gap-2">
          <label className="setting-field"><span>占问主题</span>
            <ShadcnInput unstyled className="tarot-input-text" aria-label="塔罗占问主题"
              placeholder="想问什么？" value={native.questionDraft}
              onChange={e=>native.setQuestionDraft(e.target.value)} onBlur={native.commitQuestion}/>
          </label>
          <XQSelect label="种子来源" value={native.seedMode}
            onChange={v=>native.setSeedMode(v as "birth"|"manual"|"random")}
            options={[{value:"birth",label:"出生时地"},
              {value:"manual",label:"手动可复现"},{value:"random",label:"随机"}]}/>
          {native.seedMode==="manual" && <label className="setting-field">
            <span>手动种子</span><ShadcnInput unstyled className="tarot-input-text"
              aria-label="塔罗手动种子" value={native.manualSeed}
              onChange={e=>native.setManualSeed(e.target.value)}/>
          </label>}
          {native.currentSeed !== undefined && <div className="tarot-current-seed grid min-w-0 gap-1.5 rounded-md p-2">
            <span className="text-xs">当前种子</span>
            <code aria-label="当前种子" title={native.currentSeed} className="w-full text-xs whitespace-pre-wrap select-all">{seedDisplayText(native.currentSeed)}</code>
            <ShadcnButton variant="ghost" size="xs" type="button" className="justify-self-start"
              disabled={!native.canLockSeed} onClick={native.lockSeed}>锁定复现</ShadcnButton>
          </div>}
        </div>
      </div>}

      <div className="tarot-setting-group civil-time-place">
        <span className="setting-title">时间与地点</span>
        <CivilTimeGroup zone={native?.zone} stepper={<CivilTimeStepper label="塔罗" step={stepSize}
          onStepChange={setStepSize} onShift={adjustTime} onNow={handleSetNow}
          backwardLabel="时间减少" forwardLabel="时间增加" onApply={native ? () => native.confirmTime() : undefined} />}>
          {native && moment ? <DivinationTimeField label="塔罗" triggerLabel="研算时间" value={moment}
            step={stepSize} onStepChange={setStepSize} onShift={adjustTime} onNow={handleSetNow} onCommit={native.confirmTime} />
            : <CivilDateTimeInput aria-label="研算时间" value={castTime} onChange={e => setCastTime(e.target.value)} />}
        </CivilTimeGroup>
        <CivilPlaceField aria-label="塔罗选择地点" cityName={coords} latitude={native?.geo.lat} longitude={native?.geo.lon}
          onClick={native?.openLocation} disabled={!native} />
      </div>

      <div className="tarot-setting-group tarot-setting-group-switches">
        <span className="setting-title">牌面选项</span>
        {showArtStyle && (
          <div className="setting-field">
            <span>牌面渲染模式</span>
            <XQSegmentedControl
              ariaLabel="牌面渲染模式"
              size="sm"
              value={cardStyle}
              onChange={(val) => setCardStyle(val as "symbol" | "real")}
              options={[
                { value: "symbol", label: "简约符号" },
                { value: "real", label: "真实牌面" },
              ]}
            />
            {cardStyle === "real" && artNote && (
              <div className="tarot-art-majors-note" role="status">
                {artNote}
              </div>
            )}
          </div>
        )}

        <div className="tarot-checkbox-grid gap-1.5">
          {(!native || native.deck.caps.reversals !== false) && <XQCheckbox
            checked={allowReversed}
            onChange={(val) => setAllowReversed(val)}
            label="逆位"
            tone="purple"
          />}
          {native?.deck.caps.dignities === true && <XQCheckbox
            checked={native.settings.dignities}
            label="元素尊位"
            onChange={(v) => native.changeSetting("dignities", v)}
          />}
          {(!native || native.deck.caps.variant === true) && <XQCheckbox
            checked={showAdvanced}
            onChange={(val) => setShowAdvanced(val)}
            label="显示进阶对应"
            tone="cyan"
          />}
          {(!native || native.deck.caps.readingMethod === "tarot") && <XQCheckbox
            checked={hasBaseCard}
            onChange={(val) => setHasBaseCard(val)}
            label="牌底牌(基调)"
            tone="gold"
          />}
          {(!native || native.deck.caps.readingMethod === "tarot") && <XQCheckbox
            checked={hasCutCard}
            onChange={(val) => setHasCutCard(val)}
            label="切牌(心态)"
            tone="blue"
          />}
          {(!native || native.deck.caps.readingMethod === "tarot") && <XQCheckbox
            checked={majorCover}
            disabled={native ? (STARQUE_SPREADS[native.spreadId]?.count||0)<4 : false}
            onChange={(val) => setMajorCover(val)}
            label="大牌加盖"
            tone="gold"
          />}
          {(!native || native.deck.caps.blank === true) && <XQCheckbox
            checked={hasBlankCard}
            onChange={(val) => setHasBlankCard(val)}
            label="空白牌(79张)"
            tone="purple"
          />}
        </div>
      </div>
      {native && <>
        <div className="tarot-setting-group tarot-reading-system-group">
          <ShadcnButton unstyled type="button"
            className="setting-title-collapsible"
            aria-expanded={isReadingSystemOpen}
            aria-controls={isReadingSystemOpen ? readingSystemId : undefined}
            onClick={() => setIsReadingSystemOpen(open => !open)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              padding: 0,
              border: 0,
              background: "none",
              color: "inherit",
              textAlign: "left",
              cursor: "pointer",
              userSelect: "none",
            }}
          >
            <span className="setting-title" style={{ borderBottom: "none", paddingBottom: 0 }}>
              读法体系
            </span>
            <span
              className="tarot-collapse-arrow"
              style={{
                fontSize: 12,
                color: "var(--xq-text-secondary)",
                transform: isReadingSystemOpen ? "rotate(0deg)" : "rotate(-90deg)",
                transition: "transform 0.2s ease",
              }}
            >
              ⌵
            </span>
          </ShadcnButton>

          {isReadingSystemOpen && (
            <div id={readingSystemId} className="tarot-reading-system-body" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
              <div
                className="tarot-reading-grid-2col"
                style={{ gap: "8px 10px" }}
              >
                {native.deck.caps.readingMethod === "tarot" && (
                  <XQSelect
                    label="牌义体系"
                    value={native.settings.meaningSystem}
                    onChange={(v) => native.changeSetting("meaningSystem", v)}
                    options={[
                      { value: "manual", label: "逐牌义" },
                      { value: "waite", label: "Waite 1911" },
                      { value: "degrees", label: "数字度" },
                    ]}
                  />
                )}

                {native.deck.caps.readingMethod === "tarot" && native.deck.caps.reversals !== false && native.settings.reversals && (
                  <XQSelect
                    label="逆位读法"
                    value={native.settings.reversalMode}
                    onChange={(v) => native.changeSetting("reversalMode", v)}
                    options={REVERSED_READINGS}
                  />
                )}

                {native.deck.caps.readingMethod === "tarot" && native.deck.caps.reversals !== false && native.settings.reversals && (
                  <XQSelect
                    label="逆位产生"
                    value={native.settings.reversalGen}
                    onChange={(v) => native.changeSetting("reversalGen", v)}
                    options={[
                      { value: "shuffle", label: "洗牌" },
                      { value: "fingers3", label: "三指定牌" },
                      { value: "all", label: "全逆" },
                    ]}
                  />
                )}

                {native.deck.caps.variant === true && native.settings.showCorrespondences && (
                  <XQSelect
                    label="字母/路径变体"
                    value={native.settings.variant}
                    onChange={(v) => native.changeSetting("variant", v)}
                    options={[
                      { value: "A", label: "A 金色黎明" },
                      { value: "B", label: "B 托特" },
                      { value: "C", label: "C 大陆" },
                    ]}
                  />
                )}

                {native.deck.caps.readingMethod === "tarot" && native.settings.showCorrespondences && (
                  <>
                    <XQSelect
                      label="宫廷元素体系"
                      value={native.settings.courtElementSystem}
                      onChange={(v) => native.changeSetting("courtElementSystem", v)}
                      options={[
                        { value: "gd", label: "元素中元素" },
                        { value: "alt", label: "位阶制" },
                      ]}
                    />
                    <XQSelect
                      label="宫廷星座体系"
                      value={native.settings.courtZodiacSystem}
                      onChange={(v) => native.changeSetting("courtZodiacSystem", v)}
                      options={[
                        { value: "gd_span", label: "跨段" },
                        { value: "simple", label: "单座制" },
                      ]}
                    />
                  </>
                )}

                {native.deck.caps.dignities === true && native.settings.dignities && (
                  <XQSelect
                    label="尊位版本"
                    value={native.settings.edVersion}
                    onChange={(v) => native.changeSetting("edVersion", v)}
                    options={[
                      { value: "modern", label: "现行三档" },
                      { value: "mathers", label: "原典四档" },
                    ]}
                  />
                )}
              </div>

              {native.deck.caps.readingMethod === "tarot" && (
                <div
                  className="tarot-boxed-checkbox-wrap"
                  style={{
                    padding: "7px 10px",
                    background: "var(--xy-surface-sunken)",
                    border: "1px solid var(--xy-border-strong)",
                    borderRadius: 8,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <XQCheckbox
                    label="火/风互换(少数派)"
                    checked={native.settings.suitElementSwap}
                    onChange={(v) => native.changeSetting("suitElementSwap", v)}
                  />
                </div>
              )}

              {native.deck.caps.variant === true && native.settings.showCorrespondences && (
                <XQCheckbox
                  label="三元素大牌现代行星注"
                  checked={native.settings.astroModern}
                  onChange={(v) => native.changeSetting("astroModern", v)}
                />
              )}

              {native.deck.caps.readingMethod !== "lenormand" && <div
                className="tarot-system-footer-note"
                style={{
                  fontSize: 11,
                  lineHeight: 1.45,
                  color: "var(--xq-text-secondary)",
                  marginTop: 2,
                }}
              >
                定局法 · 精华牌口径 · 计时法在右栏「定局」页内调。
              </div>}
            </div>
          )}
        </div>
        {(native.deck.caps.ook===true && native.spreadId==="opening_of_key" ||
          ["celtic","celtic6","celtic11"].includes(native.spreadId) && native.deck.caps.reversals!==false ||
          native.deck.caps.dummett===true) && <div className="tarot-setting-group">
          <span className="setting-title">牌阵细则</span>
          {["celtic","celtic6","celtic11"].includes(native.spreadId) &&
            native.deck.caps.reversals!==false &&
            <XQCheckbox label="交叉牌横置(恒正读)" checked={native.settings.crossingUpright}
              onChange={v=>native.changeSetting("crossingUpright",v)}/>}
          {native.deck.caps.ook===true && native.spreadId==="opening_of_key" &&
            <XQSelect label="开钥计数表" value={native.settings.ookTable}
              onChange={v=>native.changeSetting("ookTable",v)}
              options={[{value:"standard",label:"通行"},{value:"sephira",label:"质点"}]}/>}
          {native.deck.caps.dummett===true && <XQSelect label="Dummett 大牌区域序"
            value={native.settings.dummettOrder}
            onChange={v=>native.changeSetting("dummettOrder",v)}
            options={[{value:"A",label:"A 南"},{value:"B",label:"B 东"},{value:"C",label:"C 西"}]}/>}
        </div>}
        {native.deck.caps.significator===true && <div className="tarot-setting-group">
          <span className="setting-title">指示牌</span>
          <div className="tarot-native-fields">
            <XQSelect label="选取方式" value={native.settings.sig.mode}
              onChange={v=>native.changeSetting("sig",{...native.settings.sig,mode:v})}
              options={[{value:"none",label:"不使用"},{value:"auto",label:"自动"},
                {value:"manual",label:"手动"},
                ...(native.deck.caps.etteillaDual ? [{value:"etteilla",label:"埃蒂拉双指示牌"}] : [])]}/>
            {["auto","etteilla"].includes(native.settings.sig.mode) && <XQSelect
              label="问卜者性别" value={native.settings.sig.gender}
              onChange={v=>native.changeSetting("sig",{...native.settings.sig,gender:v})}
              options={native.settings.sig.mode==="etteilla"
                ? [{value:"male",label:"男（牌一）"},{value:"female",label:"女（牌八）"}]
                : [{value:"male",label:"男"},{value:"female",label:"女"}]}/>}
            {native.settings.sig.mode==="auto" && <>
              <label className="setting-field">年龄<ShadcnInput unstyled className="tarot-input-text"
                type="number" min={0} max={120} value={native.settings.sig.age ?? ""}
                aria-label="指示牌年龄"
                onChange={e=>native.changeSetting("sig",{...native.settings.sig,
                  age:e.target.value === "" ? null : Number(e.target.value)})}/></label>
              <XQSelect label="星座" value={native.settings.sig.sign}
                onChange={v=>native.changeSetting("sig",{...native.settings.sig,sign:v})}
                options={[{value:"",label:"未选"},...SIGNS]}/>
              {!native.settings.sig.sign && <p className="tarot-system-footer-note">
                未选星座时自动方式无法定指示牌，等同不使用；请选择星座或改为手动指定。
              </p>}
            </>}
            {native.settings.sig.mode==="manual" &&
              <XQSelect label="手动宫廷牌" value={native.settings.sig.manualId}
                onChange={v=>native.changeSetting("sig",{...native.settings.sig,manualId:v})}
                options={COURTS}/>}
          </div>
        </div>}
      </>}
      {snapshotActions}
    </aside>
  );
}
