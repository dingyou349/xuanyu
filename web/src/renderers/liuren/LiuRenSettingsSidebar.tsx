import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { TextInput, FieldSelect, SidebarSection } from "../../components/shared";
import { LIUREN_QI_METHODS } from "../../platform/liureng/compute";
import { ZiList } from "../../platform/liureng/LRConst.js";
import { ZHANGSHENG_GANS } from "../../platform/liureng/LRZhangSheng.js";
import { ZHANDUAN_CATEGORIES } from "../../platform/liureng/LRZhanDuanDoc.js";
import type { LiurenOptions } from "../../platform/liureng/workbench";
import { JinKouBirthSection, type JinKouBirth } from "../jinkou/JinKouBirthSection";
import { TimePlaceControls, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import type { LiurenZhanCategory } from "./liurenTypes";

const branches: string[] = ZiList;
const choices = (values: readonly [string, string][]) =>
  values.map(([value, label]) => ({ value, label }));

type SettingsFilter = "all" | "common" | "calibre" | "birth";

const PRO_FILTERS: ReadonlyArray<{ id: SettingsFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "common", label: "常用" },
  { id: "calibre", label: "口径" },
  { id: "birth", label: "卜卦人" },
];

export interface LiuRenSettingsSidebarProps {
  source: string;
  viewMode: "plain" | "pro";
  inDrawer: boolean;
  isPinned: boolean;
  onTogglePin?: () => void;
  onSwitchToPro?: () => void;
  place: TimePlaceValue;
  onPlaceChange: (next: TimePlaceValue, action: string) => void;
  onCast: (nextPlace?: TimePlaceValue) => void;
  gender: "male" | "female";
  onGenderChange: (next: "male" | "female") => void;
  style: "square" | "circle";
  onStyleChange: (next: "square" | "circle") => void;
  options: LiurenOptions;
  onUpdateOption: <K extends keyof LiurenOptions>(key: K, value: LiurenOptions[K]) => void;
  birth: JinKouBirth | null;
  onBirthConfirm: (next: JinKouBirth | null) => void;
  birthError?: string;
  onBirthRetry: () => void;
  dirty: boolean;
  calculating: boolean;
  canRecalculate: boolean;
  canSave: boolean;
  onSave: () => void;
  error: string;
}

export function LiuRenSettingsSidebar({
  source,
  viewMode,
  inDrawer,
  isPinned,
  onTogglePin,
  onSwitchToPro,
  place,
  onPlaceChange,
  onCast,
  gender,
  onGenderChange,
  style,
  onStyleChange,
  options,
  onUpdateOption,
  birth,
  onBirthConfirm,
  birthError,
  onBirthRetry,
  dirty,
  calculating,
  canRecalculate,
  canSave,
  onSave,
  error,
}: LiuRenSettingsSidebarProps) {
  const [filter, setFilter] = useState<SettingsFilter>("all");

  const showCommon = viewMode === "plain" || filter === "all" || filter === "common";
  const showCalibre = viewMode === "pro" && (filter === "all" || filter === "calibre");
  const showBirth = viewMode === "pro" && (filter === "all" || filter === "birth");

  return (
    <aside data-workbench-settings="" className={`liuren-settings-pane${inDrawer ? " is-in-drawer" : ""}`}>
      {/* PC 抽屉内引导一键固定到左侧（与全站统一术语） */}
      {inDrawer && viewMode === "pro" && onTogglePin && (
        <div className="liuren-drawer-pin-row">
          <span>将参数栏固定在左侧？</span>
          <ShadcnButton type="button" variant="outline" size="xs" onClick={onTogglePin}>
            {isPinned ? (
              <>
                <PinOff size={13} aria-hidden="true" /> 收为抽屉
              </>
            ) : (
              <>
                <Pin size={13} aria-hidden="true" /> 固定参数栏
              </>
            )}
          </ShadcnButton>
        </div>
      )}

      {/* 固定侧栏头部（非抽屉态显示标题 + 收为抽屉） */}
      {!inDrawer && (
        <div className="liuren-pinned-head">
          <h2>六壬参数</h2>
          {onTogglePin && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              aria-label="收起参数栏"
              onClick={onTogglePin}
            >
              <PinOff size={13} aria-hidden="true" />
              <span>收为抽屉</span>
            </ShadcnButton>
          )}
        </div>
      )}

      {/* 专业模式分类快筛 */}
      {viewMode === "pro" && (
        <div className="liuren-settings-filter-bar" role="group" aria-label="六壬参数分类">
          {PRO_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              className={`liuren-settings-filter-pill${filter === item.id ? " is-active" : ""}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {showCommon && (
        <SidebarSection title="时间与起课" collapsible={false}>
          <TimePlaceControls
            label="六壬"
            value={place}
            referenceView
            heading={null}
            onApply={(next) => onCast(next)}
            onChange={(next, action) => onPlaceChange(next, action)}
          />
          <div className="liuren-side-pair">
            <FieldSelect
              ariaLabel="起课性别"
              value={gender}
              onChange={(v) => onGenderChange(v as "male" | "female")}
              options={choices([["male", "男"], ["female", "女"]])}
            />
            <FieldSelect
              ariaLabel="盘式"
              value={style}
              onChange={(v) => onStyleChange(v as "square" | "circle")}
              options={choices([["square", "方盘"], ["circle", "圆盘"]])}
            />
          </div>
          <div className="liuren-options-stack">
            <FieldSelect
              label="占事类型"
              value={options.zhanCategory}
              onChange={(v) => onUpdateOption("zhanCategory", v)}
              options={(ZHANDUAN_CATEGORIES as LiurenZhanCategory[]).map((item) => ({ value: item.key, label: item.name }))}
            />
            <FieldSelect
              label="起课法"
              value={options.castMethod}
              onChange={(v) => onUpdateOption("castMethod", v)}
              options={LIUREN_QI_METHODS.map((item) => ({ value: item.key, label: item.name }))}
            />
            {options.castMethod === "xuanshi" && (
              <FieldSelect
                label="选时·时辰"
                value={options.xuanShiZhi}
                onChange={(v) => onUpdateOption("xuanShiZhi", v)}
                options={[{ value: "", label: "用正时" }, ...branches.map((v) => ({ value: v, label: `${v}时` }))]}
              />
            )}
            {["yanshu", "baoshu"].includes(options.castMethod) && (
              <label className="liuren-number-field">
                {options.castMethod === "baoshu" ? "报数/字数/笔画" : "演数·随感之数"}
                <TextInput
                  aria-label="演数或报数"
                  value={options.yanShuNum}
                  onChange={(e) => onUpdateOption("yanShuNum", e.target.value)}
                  inputMode="numeric"
                />
              </label>
            )}
            {viewMode === "pro" && (
              <FieldSelect
                label="十二长生"
                value={options.zhangshengElem}
                onChange={(v) => onUpdateOption("zhangshengElem", v)}
                options={[
                  { value: "", label: "自动（随日干五行）" },
                  { value: "木", label: "木 · 甲乙寅卯" },
                  { value: "火", label: "火 · 丙丁巳午" },
                  { value: "土", label: "土 · 戊己辰戌丑未" },
                  { value: "金", label: "金 · 庚辛申酉" },
                  { value: "水", label: "水 · 壬癸亥子" },
                  { value: "auto_gan", label: "自动（随日干·十干长生）" },
                  ...(ZHANGSHENG_GANS as string[]).map((g, i) => ({
                    value: g,
                    label: `十干·${g}（${i % 2 === 0 ? "阳顺" : "阴逆"}）`,
                  })),
                ]}
              />
            )}
          </div>
        </SidebarSection>
      )}

      {viewMode === "plain" && onSwitchToPro && (
        <div className="liuren-plain-pro-nudge">
          <p>需要调整贵人体系、换将口径、涉害取舍或填写卜卦人生辰（本命/行年）？</p>
          <ShadcnButton type="button" size="xs" variant="outline" onClick={onSwitchToPro}>
            切换到专业研课
          </ShadcnButton>
        </div>
      )}

      {showBirth && (
        <>
          <JinKouBirthSection
            key={source}
            title="卜卦人出生时间"
            label="卜卦人出生"
            value={birth}
            defaultPlace={place}
            defaultBoundary={{
              after23NewDay: options.after23NewDay,
              lateZiHourUseNextDay: options.lateZiHourUseNextDay,
            }}
            onConfirm={onBirthConfirm}
          />
          {birthError && (
            <div className="liuren-error-banner" role="alert">
              卜卦人生年未取到：{birthError}{" "}
              <ShadcnButton size="xs" onClick={onBirthRetry} variant="outline" type="button">
                重试出生资料
              </ShadcnButton>
            </div>
          )}
        </>
      )}

      {showCalibre && (
        <SidebarSection title="流派与口径设置" collapsible={false}>
          <div className="liuren-options-stack">
            <NumericTimeBasisSelect
              label="时间算法"
              value={options.timeAlg}
              onChange={(v) => onUpdateOption("timeAlg", v)}
              meanSolar={false}
              legacy={false}
            />
            <FieldSelect
              label="贵人体系"
              value={options.guirengType}
              onChange={(v) => onUpdateOption("guirengType", v)}
              options={["六壬法贵人", "遁甲法贵人", "星占法贵人", "甲戊兼牛羊", "干合阳阴贵"].map(
                (label, value) => ({ value, label }),
              )}
            />
            <FieldSelect
              label="换将"
              value={options.yueMode}
              onChange={(v) => onUpdateOption("yueMode", v)}
              options={choices([
                ["zhongqi", "中气过宫（默认）"],
                ["jieqi", "节气换将"],
                ["richan", "太阳过宫·日躔（含岁差）"],
                ["manual", "手动指定月将"],
              ])}
            />
            {options.yueMode === "manual" && (
              <FieldSelect
                label="月将"
                value={options.manualYue}
                onChange={(v) => onUpdateOption("manualYue", v)}
                options={branches.map((v) => ({ value: v, label: v }))}
              />
            )}
            <FieldSelect
              label="分昼夜"
              value={options.fenZhouYe}
              onChange={(v) => onUpdateOption("fenZhouYe", v)}
              options={choices([
                ["chenhun", "晨昏分昼夜（默认）"],
                ["maoyou", "卯酉分昼夜"],
                ["yinshen", "寅申分昼夜"],
                ["day", "手动昼占"],
                ["night", "手动夜占"],
              ])}
            />
            <FieldSelect
              label="涉害取舍"
              value={options.seHaiMethod}
              onChange={(v) => onUpdateOption("seHaiMethod", v)}
              options={choices([
                ["app", "仅下贼上（默认）"],
                ["standard", "标准深浅两向"],
                ["mengzhongji", "直取孟仲季"],
              ])}
            />
            <FieldSelect
              label="涉害起讫"
              value={options.seHaiBoundary}
              onChange={(v) => onUpdateOption("seHaiBoundary", v)}
              options={choices([
                ["app", "计起点不计本家（默认）"],
                ["both", "两端皆计"],
                ["neither", "皆不计"],
              ])}
            />
            <FieldSelect
              label="始入课"
              value={options.shiRuKe ? 1 : 0}
              onChange={(v) => onUpdateOption("shiRuKe", v === 1)}
              options={[
                { value: 0, label: "并入重审（默认）" },
                { value: 1, label: "单列·九法变十法" },
              ]}
            />
            <FieldSelect
              label="年神排序"
              value={options.yearShenShaSort}
              onChange={(v) => onUpdateOption("yearShenShaSort", v)}
              options={choices([
                ["sanyuan", "四利三元序（默认）"],
                ["suigui", "太岁排轮"],
              ])}
            />
            <FieldSelect
              label="昼夜阳阴归属"
              value={options.yinyangSystem === "default" ? "danmu" : options.yinyangSystem}
              disabled={options.guirengType !== 0}
              onChange={(v) => onUpdateOption("yinyangSystem", v)}
              options={choices([
                ["danmu", "旦暮系（默认）"],
                ["yinyang", "星历阳阴系"],
              ])}
            />
            <FieldSelect
              label="土旺衰"
              value={options.tuWangShuai}
              onChange={(v) => onUpdateOption("tuWangShuai", v)}
              options={choices([
                ["siji", "四季月土旺（默认）"],
                ["huotu", "火土同宫"],
              ])}
            />
            <FieldSelect
              label="取象"
              value={options.xiangOn ? 1 : 0}
              onChange={(v) => onUpdateOption("xiangOn", v === 1)}
              options={[
                { value: 0, label: "默认精判（兼容关）" },
                { value: 1, label: "开启（同步存档）" },
              ]}
            />
          </div>
        </SidebarSection>
      )}

      <div className="liuren-sidebar-actions">
        <ShadcnButton
          variant="default"
          disabled={calculating || !canRecalculate}
          onClick={() => onCast()}
          type="button"
        >
          起课
        </ShadcnButton>
        <ShadcnButton
          disabled={!canSave}
          onClick={onSave}
          variant="outline"
          type="button"
        >
          保存
        </ShadcnButton>
      </div>
      {dirty && <p className="liuren-status-note">时间、地点或性别已修改，请点「起课」生效后保存。</p>}
      {error && (
        <p role="alert" className="liuren-error-banner">
          {error}
        </p>
      )}
    </aside>
  );
}
