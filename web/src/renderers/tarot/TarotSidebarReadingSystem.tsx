import React from "react";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { CheckboxField, FieldSelect } from "../../components/shared";
import type { SourceDeck, StarqueSettings } from "./starqueNativeContract";

const REVERSED_READINGS = [
  ["stored", "预存逆位义"], ["blocked", "受阻/压抑"], ["internal", "内化/私密"],
  ["opposite", "相反/反义"], ["reduced", "减弱"], ["excess", "过度/失衡"],
  ["delayed", "延迟/时机"], ["projection", "投射"], ["misuse", "误用/错向"],
  ["negation", "不是/没有"], ["breakthrough", "突破/解脱"],
  ["re_words", "回撤/重审"], ["retreat", "回退前课"],
].map(([value, label]) => ({ value, label }));

const SIGNS = [
  ["Aries", "白羊"], ["Taurus", "金牛"], ["Gemini", "双子"], ["Cancer", "巨蟹"],
  ["Leo", "狮子"], ["Virgo", "处女"], ["Libra", "天秤"], ["Scorpio", "天蝎"],
  ["Sagittarius", "射手"], ["Capricorn", "摩羯"], ["Aquarius", "水瓶"], ["Pisces", "双鱼"],
].map(([value, label]) => ({ value, label }));

const COURTS = [["wands", "权杖"], ["cups", "圣杯"], ["swords", "宝剑"], ["pentacles", "钱币"]]
  .flatMap(([suit, suitLabel]) => [["page", "侍从"], ["knight", "骑士"], ["queen", "王后"], ["king", "国王"]]
    .map(([rank, rankLabel]) => ({ value: `${suit}_${rank}`, label: `${suitLabel}${rankLabel}` })));

export interface TarotSidebarReadingSystemProps {
  deck: SourceDeck;
  spreadId: string;
  settings: StarqueSettings;
  changeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
}

export function TarotSidebarReadingSystem({
  deck,
  spreadId,
  settings,
  changeSetting,
}: TarotSidebarReadingSystemProps) {
  const [isReadingSystemOpen, setIsReadingSystemOpen] = React.useState(true);
  const readingSystemId = React.useId();

  return (
    <>
      <div className="tarot-setting-group tarot-reading-system-group">
        <ShadcnButton
          unstyled
          type="button"
          className="setting-title-collapsible"
          aria-expanded={isReadingSystemOpen}
          aria-controls={isReadingSystemOpen ? readingSystemId : undefined}
          onClick={() => setIsReadingSystemOpen((open) => !open)}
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
              color: "var(--xy-text-secondary)",
              transform: isReadingSystemOpen ? "rotate(0deg)" : "rotate(-90deg)",
              transition: "transform 0.2s ease",
            }}
          >
            ⌵
          </span>
        </ShadcnButton>

        {isReadingSystemOpen && (
          <div id={readingSystemId} className="tarot-reading-system-body" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <div className="tarot-reading-grid-2col" style={{ gap: "8px 10px" }}>
              {deck.caps.readingMethod === "tarot" && (
                <FieldSelect
                  label="牌义体系"
                  value={settings.meaningSystem}
                  onChange={(v) => changeSetting("meaningSystem", v)}
                  options={[
                    { value: "manual", label: "逐牌义" },
                    { value: "waite", label: "Waite 1911" },
                    { value: "degrees", label: "数字度" },
                  ]}
                />
              )}

              {deck.caps.readingMethod === "tarot" && deck.caps.reversals !== false && settings.reversals && (
                <FieldSelect
                  label="逆位读法"
                  value={settings.reversalMode}
                  onChange={(v) => changeSetting("reversalMode", v)}
                  options={REVERSED_READINGS}
                />
              )}

              {deck.caps.readingMethod === "tarot" && deck.caps.reversals !== false && settings.reversals && (
                <FieldSelect
                  label="逆位产生"
                  value={settings.reversalGen}
                  onChange={(v) => changeSetting("reversalGen", v)}
                  options={[
                    { value: "shuffle", label: "洗牌" },
                    { value: "fingers3", label: "三指定牌" },
                    { value: "all", label: "全逆" },
                  ]}
                />
              )}

              {deck.caps.variant === true && settings.showCorrespondences && (
                <FieldSelect
                  label="字母/路径变体"
                  value={settings.variant}
                  onChange={(v) => changeSetting("variant", v)}
                  options={[
                    { value: "A", label: "A 金色黎明" },
                    { value: "B", label: "B 托特" },
                    { value: "C", label: "C 大陆" },
                  ]}
                />
              )}

              {deck.caps.readingMethod === "tarot" && settings.showCorrespondences && (
                <>
                  <FieldSelect
                    label="宫廷元素体系"
                    value={settings.courtElementSystem}
                    onChange={(v) => changeSetting("courtElementSystem", v)}
                    options={[
                      { value: "gd", label: "元素中元素" },
                      { value: "alt", label: "位阶制" },
                    ]}
                  />
                  <FieldSelect
                    label="宫廷星座体系"
                    value={settings.courtZodiacSystem}
                    onChange={(v) => changeSetting("courtZodiacSystem", v)}
                    options={[
                      { value: "gd_span", label: "跨段" },
                      { value: "simple", label: "单座制" },
                    ]}
                  />
                </>
              )}

              {deck.caps.dignities === true && settings.dignities && (
                <FieldSelect
                  label="尊位版本"
                  value={settings.edVersion}
                  onChange={(v) => changeSetting("edVersion", v)}
                  options={[
                    { value: "modern", label: "现行三档" },
                    { value: "mathers", label: "原典四档" },
                  ]}
                />
              )}
            </div>

            {deck.caps.readingMethod === "tarot" && (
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
                <CheckboxField
                  label="火/风互换(少数派)"
                  checked={settings.suitElementSwap}
                  onChange={(v) => changeSetting("suitElementSwap", v)}
                />
              </div>
            )}

            {deck.caps.variant === true && settings.showCorrespondences && (
              <CheckboxField
                label="三元素大牌现代行星注"
                checked={settings.astroModern}
                onChange={(v) => changeSetting("astroModern", v)}
              />
            )}

            {deck.caps.readingMethod !== "lenormand" && (
              <div
                className="tarot-system-footer-note"
                style={{
                  fontSize: 11,
                  lineHeight: 1.45,
                  color: "var(--xy-text-secondary)",
                  marginTop: 2,
                }}
              >
                定局法 · 精华牌口径 · 计时法在右栏「定局」页内调。
              </div>
            )}
          </div>
        )}
      </div>

      {((deck.caps.ook === true && spreadId === "opening_of_key") ||
        (["celtic", "celtic6", "celtic11"].includes(spreadId) && deck.caps.reversals !== false) ||
        deck.caps.dummett === true) && (
        <div className="tarot-setting-group">
          <span className="setting-title">牌阵细则</span>
          {["celtic", "celtic6", "celtic11"].includes(spreadId) &&
            deck.caps.reversals !== false && (
              <CheckboxField
                label="交叉牌横置(恒正读)"
                checked={settings.crossingUpright}
                onChange={(v) => changeSetting("crossingUpright", v)}
              />
            )}
          {deck.caps.ook === true && spreadId === "opening_of_key" && (
            <FieldSelect
              label="开钥计数表"
              value={settings.ookTable}
              onChange={(v) => changeSetting("ookTable", v)}
              options={[{ value: "standard", label: "通行" }, { value: "sephira", label: "质点" }]}
            />
          )}
          {deck.caps.dummett === true && (
            <FieldSelect
              label="Dummett 大牌区域序"
              value={settings.dummettOrder}
              onChange={(v) => changeSetting("dummettOrder", v)}
              options={[{ value: "A", label: "A 南" }, { value: "B", label: "B 东" }, { value: "C", label: "C 西" }]}
            />
          )}
        </div>
      )}

      {deck.caps.significator === true && (
        <div className="tarot-setting-group">
          <span className="setting-title">指示牌</span>
          <div className="tarot-native-fields">
            <FieldSelect
              label="选取方式"
              value={settings.sig.mode}
              onChange={(v) => changeSetting("sig", { ...settings.sig, mode: v })}
              options={[
                { value: "none", label: "不使用" },
                { value: "auto", label: "自动" },
                { value: "manual", label: "手动" },
                ...(deck.caps.etteillaDual ? [{ value: "etteilla", label: "埃蒂拉双指示牌" }] : []),
              ]}
            />
            {["auto", "etteilla"].includes(settings.sig.mode) && (
              <FieldSelect
                label="问卜者性别"
                value={settings.sig.gender}
                onChange={(v) => changeSetting("sig", { ...settings.sig, gender: v })}
                options={
                  settings.sig.mode === "etteilla"
                    ? [{ value: "male", label: "男（牌一）" }, { value: "female", label: "女（牌八）" }]
                    : [{ value: "male", label: "男" }, { value: "female", label: "女" }]
                }
              />
            )}
            {settings.sig.mode === "auto" && (
              <>
                <label className="setting-field">
                  年龄
                  <ShadcnInput
                    unstyled
                    className="tarot-input-text"
                    type="number"
                    min={0}
                    max={120}
                    value={settings.sig.age ?? ""}
                    aria-label="指示牌年龄"
                    onChange={(e) =>
                      changeSetting("sig", {
                        ...settings.sig,
                        age: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                  />
                </label>
                <FieldSelect
                  label="星座"
                  value={settings.sig.sign}
                  onChange={(v) => changeSetting("sig", { ...settings.sig, sign: v })}
                  options={[{ value: "", label: "未选" }, ...SIGNS]}
                />
                {!settings.sig.sign && (
                  <p className="tarot-system-footer-note">
                    未选星座时自动方式无法定指示牌，等同不使用；请选择星座或改为手动指定。
                  </p>
                )}
              </>
            )}
            {settings.sig.mode === "manual" && (
              <FieldSelect
                label="手动宫廷牌"
                value={settings.sig.manualId}
                onChange={(v) => changeSetting("sig", { ...settings.sig, manualId: v })}
                options={COURTS}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
