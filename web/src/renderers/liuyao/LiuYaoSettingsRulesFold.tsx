import type { RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DIZHI } from "../../platform/liuyao/LiuYaoConst.js";
import { YONG_MANUAL_OPTIONS } from "../../platform/liuyao/liuyaoYongShen.js";
import { LiuYaoSelect } from "./LiuYaoSelect";
import { RELATED_CARDS, YONGSHEN_LIST, type LiuYaoSchoolOption } from "./liuyaoBoardHelpers";
import type { LiuYaoSettings } from "./liuyaoTypes";

const DIZHI_LIST = DIZHI as string[];
const MANUAL_YONG_LIST = YONG_MANUAL_OPTIONS as string[];

export interface LiuYaoSettingsRulesFoldProps {
  settings: LiuYaoSettings;
  schoolOptions: LiuYaoSchoolOption[];
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  computedOk: boolean;
  hasSettledMoving: boolean;
  onApplyPreset: (preset: string) => void;
  onSetOption: (key: string, value: unknown) => void;
  onSetRelatedMember: (key: string, checked: boolean) => void;
  onOpenShenSha: () => void;
  onOpenReset: () => void;
  shenshaButtonRef: RefObject<HTMLButtonElement | null>;
  resetButtonRef: RefObject<HTMLButtonElement | null>;
}

export function LiuYaoSettingsRulesFold({
  settings,
  schoolOptions,
  settingsOpen,
  onSettingsOpenChange,
  computedOk,
  hasSettledMoving,
  onApplyPreset,
  onSetOption,
  onSetRelatedMember,
  onOpenShenSha,
  onOpenReset,
  shenshaButtonRef,
  resetButtonRef,
}: LiuYaoSettingsRulesFoldProps) {
  return (
    <details
      className="xy-liuyao-card xy-liuyao-settings xy-workbench-section"
      data-testid="liuyao-settings-fold"
      open={settingsOpen}
      onToggle={(event) => onSettingsOpenChange(event.currentTarget.open)}
    >
      <summary className="xy-liuyao-settings-summary">
        <span>流派与设置</span>
        <span className="xy-liuyao-settings-hint">神煞 · 用神 · 口径</span>
      </summary>
      <div className="xy-liuyao-rule-content">
        <fieldset className="xy-liuyao-rule-grid">
          <legend>流派与用神</legend>
          <div className="pd-tool-group xy-liuyao-rule-wide">
            <span className="pd-label">流派预设</span>
            <LiuYaoSelect
              aria-label="六爻流派预设"
              value={settings?.school || "default"}
              onChange={onApplyPreset}
            >
              {schoolOptions.map((o) => (
                <option key={o.value} value={o.value} disabled={o.value === "custom"}>
                  {o.label}
                </option>
              ))}
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">占测事项</span>
            <LiuYaoSelect aria-label="六爻占测事项" searchable searchPlaceholder="搜索占测事项" value={settings?.askType || "self"} onChange={(nextValue) => onSetOption("askType", nextValue)}>
              {YONGSHEN_LIST.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">用神（手选）</span>
            <LiuYaoSelect aria-label="六爻用神手选" value={settings?.yongOverride || ""} onChange={(nextValue) => onSetOption("yongOverride", nextValue)}>
              <option value="">自动（跟占测事项）</option>
              {MANUAL_YONG_LIST.map((name) => <option key={name} value={name}>{name}</option>)}
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">本命（年支）</span>
            <LiuYaoSelect aria-label="六爻本命年支" value={settings?.benming || ""} onChange={(nextValue) => onSetOption("benming", nextValue)}>
              <option value="">不用</option>
              {DIZHI_LIST.map((zhi) => <option key={zhi} value={zhi}>{zhi}</option>)}
            </LiuYaoSelect>
          </div>
        </fieldset>
        <fieldset className="xy-liuyao-rule-grid">
          <legend>判读规则</legend>
          <div className="pd-tool-group">
            <span className="pd-label">变爻范围</span>
            <LiuYaoSelect aria-label="六爻变爻范围" value={settings?.bianyaoScope || "traditional"} onChange={(nextValue) => onSetOption("bianyaoScope", nextValue)}>
              <option value="traditional">传统（回头本位）</option>
              <option value="blind">盲派（作用他爻）</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">土长生</span>
            <LiuYaoSelect aria-label="六爻土长生口径" value={settings?.tuChangsheng || "water"} onChange={(nextValue) => onSetOption("tuChangsheng", nextValue)}>
              <option value="water">水土同宫（申）</option>
              <option value="fire">火土同宫（寅）</option>
              <option value="off">不标</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">长生用法</span>
            <LiuYaoSelect aria-label="六爻长生用法" value={settings?.changshengUse || "full12"} disabled={settings?.tuChangsheng === "off"} title={settings?.tuChangsheng === "off" ? "不标长生时，此项无可作用对象" : undefined} onChange={(nextValue) => onSetOption("changshengUse", nextValue)}>
              <option value="full12">十二宫全用</option>
              <option value="four">只取生旺墓绝</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">天时占法</span>
            <LiuYaoSelect aria-label="六爻天时占法" value={settings?.tianshiSchool || "fumu"} onChange={(nextValue) => onSetOption("tianshiSchool", nextValue)}>
              <option value="fumu">通行（父母雨子孙晴）</option>
              <option value="ancient">古法多套（五家分列）</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">生旺墓阴阳</span>
            <LiuYaoSelect aria-label="六爻生旺墓阴阳" value={settings?.changshengYinYang || "ziping"} disabled={settings?.tuChangsheng === "off"} title={settings?.tuChangsheng === "off" ? "不标长生时，此项无可作用对象" : undefined} onChange={(nextValue) => onSetOption("changshengYinYang", nextValue)}>
              <option value="ziping">分阴阳</option>
              <option value="classic">古法不分</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">飞伏</span>
            <LiuYaoSelect aria-label="六爻飞伏口径" value={settings?.fushen || "missing"} onChange={(nextValue) => onSetOption("fushen", nextValue)}>
              <option value="missing">仅缺用神取</option>
              <option value="all">逐爻全标</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">月破</span>
            <LiuYaoSelect aria-label="六爻月破口径" value={settings?.yuepoMode || "inMonth"} onChange={(nextValue) => onSetOption("yuepoMode", nextValue)}>
              <option value="inMonth">当月有效</option>
              <option value="always">不论出月</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">世身</span>
            <LiuYaoSelect aria-label="六爻世身口径" value={settings?.shishen || "off"} onChange={(nextValue) => onSetOption("shishen", nextValue)}>
              <option value="off">不用</option>
              <option value="standard">子午持世身居初</option>
              <option value="lichunfeng">亥子持世身居初</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">贵人歌诀</span>
            <LiuYaoSelect aria-label="六爻贵人歌诀" value={settings?.guirenFa || "standard"} onChange={(nextValue) => onSetOption("guirenFa", nextValue)}>
              <option value="standard">甲戊庚牛羊（庚丑未）</option>
              <option value="geng_ma_hu">庚辛逢马虎（庚寅午）</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group xy-liuyao-rule-wide">
            <span className="pd-label">进退神土路</span>
            <LiuYaoSelect aria-label="六爻进退神土路" value={settings?.jinTuiTu || "chain"} disabled
              title="纳甲动变无戌与丑互变，两种取法在实卦中的结果相同。">
              <option value="chain">丑辰未戌连环</option>
              <option value="break">戌丑断开</option>
            </LiuYaoSelect>
          </div>
        </fieldset>
        <fieldset className="xy-liuyao-rule-grid">
          <legend>起卦与盘面</legend>
          <div className="pd-tool-group">
            <span className="pd-label">字背口径</span>
            <LiuYaoSelect aria-label="六爻字背口径" value={settings?.coinFace || "standard"} onChange={(nextValue) => onSetOption("coinFace", nextValue)}>
              <option value="standard">背为阳（火珠林系）</option>
              <option value="alt">字为阳（卜筮正宗系）</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">随机概率源</span>
            <LiuYaoSelect aria-label="六爻随机概率源" value={settings?.randomAlgo || "coins"} onChange={(nextValue) => onSetOption("randomAlgo", nextValue)}>
              <option value="coins">三钱（动爻各 1/8）</option>
              <option value="yarrow">大衍蓍草（老阳 3/16、老阴 1/16）</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">录入默认爻</span>
            <LiuYaoSelect aria-label="六爻录入默认爻" value={settings?.defaultYaoState || "shaoyang"} onChange={(nextValue) => onSetOption("defaultYaoState", nextValue)}>
              <option value="shaoyang">少阳</option>
              <option value="shaoyin">少阴</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">变卦装法</span>
            <LiuYaoSelect aria-label="六爻变卦装法" value={settings?.biangua || "full"} onChange={(nextValue) => onSetOption("biangua", nextValue)}>
              <option value="full">完整之卦</option><option value="movingOnly">仅显变爻</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">书写方向</span>
            <LiuYaoSelect aria-label="六爻书写方向" value={settings?.writeDir || "bottomUp"} onChange={(nextValue) => onSetOption("writeDir", nextValue)}>
              <option value="bottomUp">上爻在上</option>
              <option value="topDown">初爻在上</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">盘顶信息对齐</span>
            <LiuYaoSelect aria-label="六爻盘顶信息对齐" value={settings?.titleAlign || "center"} onChange={(nextValue) => onSetOption("titleAlign", nextValue)}>
              <option value="center">居中</option>
              <option value="right">靠右</option>
            </LiuYaoSelect>
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">定年界线</span>
            <LiuYaoSelect aria-label="六爻定年界线" value={settings?.yearBoundary || "lichun"} onChange={(nextValue) => onSetOption("yearBoundary", nextValue)}>
              <option value="lichun">立春</option>
              <option value="lunar">正月初一</option>
            </LiuYaoSelect>
          </div>
        </fieldset>
        <fieldset className="xy-liuyao-checks">
          <legend>显示项目</legend>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻之卦简显" checked={!!settings?.bianguaSimplify} disabled={!computedOk || !hasSettledMoving || settings?.biangua === "movingOnly"} onCheckedChange={(checked) => onSetOption("bianguaSimplify", checked)} /> 之卦简显</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻显示六神" checked={!!settings?.sixGods} onCheckedChange={(checked) => onSetOption("sixGods", checked)} /> 六神</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻月建六神" checked={!!settings?.yueLiushen} onCheckedChange={(checked) => onSetOption("yueLiushen", checked)} /> 月建六神</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻启用神煞" checked={!!settings?.shensha?.on} onCheckedChange={(checked) => onSetOption("shensha", { on: checked })} /> 神煞</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻卦身" checked={!!settings?.guashen} onCheckedChange={(checked) => onSetOption("guashen", checked)} /> 卦身</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻旺衰列" checked={settings?.wangShuaiCol !== false} onCheckedChange={(checked) => onSetOption("wangShuaiCol", checked)} /> 旺衰列</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻悬停提示" checked={settings?.showTips !== false} onCheckedChange={(checked) => onSetOption("showTips", checked)} /> 悬停提示</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻余气" checked={!!settings?.yuqi} onCheckedChange={(checked) => onSetOption("yuqi", checked)} /> 余气</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻断诀" checked={!!settings?.doctrine} onCheckedChange={(checked) => onSetOption("doctrine", checked)} /> 断诀</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻应期" checked={!!settings?.yingqi} onCheckedChange={(checked) => onSetOption("yingqi", checked)} /> 应期</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻改爻快捷键" checked={!!settings?.yaoHotkeys} onCheckedChange={(checked) => onSetOption("yaoHotkeys", checked)} /> 改爻快捷键（1–6）</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻古法进阶" checked={!!settings?.gufa} onCheckedChange={(checked) => onSetOption("gufa", checked)} /> 古法进阶</label>
          <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻随机前确认" checked={!!settings?.randomConfirm} onCheckedChange={(checked) => onSetOption("randomConfirm", checked)} /> 随机前确认</label>
        </fieldset>
        <fieldset className="xy-liuyao-checks" aria-label="六爻关联卦">
          <legend>关联卦</legend>
          {RELATED_CARDS.map(({ key, label }) => <label key={key} className="pd-checkbox-wrap">
            <Checkbox aria-label={`六爻关联${label}`} checked={!Array.isArray(settings?.relatedCards) || settings.relatedCards.includes(key)}
              disabled={key === "bian" && (!computedOk || !hasSettledMoving || settings?.biangua === "movingOnly")}
              onCheckedChange={(checked) => onSetRelatedMember(key, checked)} /> {label}
          </label>)}
        </fieldset>
        <div className="xy-liuyao-shensha-entry">
          <ShadcnButton ref={shenshaButtonRef} type="button" variant="outline" size="sm" onClick={onOpenShenSha}>神煞选项…</ShadcnButton>
          <span>基础 · {settings.shensha?.on ? `已选 ${settings.shensha.set?.length ?? 0}` : "关"} / 扩展 · {settings.shenshaEx?.on ? "开" : "关"}</span>
        </div>
        <ShadcnButton ref={resetButtonRef} type="button" variant="outline" size="sm" className="justify-self-start"
          onClick={onOpenReset}>恢复默认设置</ShadcnButton>
      </div>
    </details>
  );
}
