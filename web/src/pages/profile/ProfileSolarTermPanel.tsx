import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { Icon } from "../../design/icons";
import {
  SEASONS,
  SOLAR_TERMS,
  readSolarTermPref,
  saveSolarTermPref,
  type SolarTermMode,
  type SolarTermPreference,
} from "../../design/solarTerms";
import { useSolarTerm } from "../../design/useSolarTerm";

/**
 * 时令外观：宣纸/墨夜之外的第三组外观选择——节气怎么参与界面。
 *
 * 三档语义（不是三套皮肤）：
 *   auto   随实算交节流转（默认），界面自己走到下一个节气；
 *   pinned 驻留品鉴：用户选定某一节气，界面停在那里直到改回；
 *   quiet  静默素雅：保留节气文字，但不铺宣彩晕染，适合长时读盘与投影。
 *
 * 写入统一走 saveSolarTermPref：它会规范化非法值并广播偏好事件，
 * 由 App 的监听器重算 --xy-term-* 与 data-term-mode。直接写 localStorage
 * 会让根元素属性滞留到下一次分钟级刷新。
 */

const MODES: { value: SolarTermMode; label: string; hint: string }[] = [
  { value: "auto", label: "随节气流转", hint: "交节时刻实算，界面自己走到下一个节气" },
  { value: "pinned", label: "驻留品鉴", hint: "停在你选的节气，直到改回自动" },
  { value: "quiet", label: "静默素雅", hint: "保留节气文字，不铺宣彩晕染" },
];

export function ProfileSolarTermPanel() {
  const solarTerm = useSolarTerm();
  const [preference, setPreference] = useState<SolarTermPreference>(readSolarTermPref);

  const apply = (next: SolarTermPreference) => {
    setPreference(next);
    saveSolarTermPref(next);
  };

  const chooseMode = (mode: SolarTermMode) => {
    apply({
      mode,
      pinnedTermName: mode === "pinned"
        ? preference.pinnedTermName ?? solarTerm.current.name
        : null,
    });
  };

  return (
    <section aria-label="时令外观" className="xy-season-pref">
      <div className="xy-profile-section-title">
        <h2>时令</h2>
        <span className="xy-muted">节气如何参与界面</span>
      </div>

      <div className="xy-season-pref-current" aria-live="polite">
        <span className="xy-season-pref-glyph" aria-hidden="true">
          {SEASONS[solarTerm.current.season].glyph}
        </span>
        <div>
          <strong>{solarTerm.current.name} · {solarTerm.current.month}</strong>
          <small>
            {solarTerm.pentad.label}{solarTerm.pentad.name} · {solarTerm.current.traditionalColor}
            {solarTerm.isPinned ? " · 驻留中" : ""}
          </small>
        </div>
      </div>

      <div className="xy-season-pref-modes" role="radiogroup" aria-label="节气外观模式">
        {MODES.map((mode) => {
          const active = preference.mode === mode.value;
          return (
            <ShadcnButton
              key={mode.value}
              variant="ghost"
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={mode.label}
              className={`xy-season-pref-mode ${active ? "is-active" : ""}`.trim()}
              onClick={() => chooseMode(mode.value)}
            >
              <span className="xy-season-pref-mode-head">
                <strong>{mode.label}</strong>
                {active ? <Icon name="check" size={16} /> : null}
              </span>
              <small>{mode.hint}</small>
            </ShadcnButton>
          );
        })}
      </div>

      {preference.mode === "pinned" ? (
        <div className="xy-season-pref-grid" role="radiogroup" aria-label="选择驻留节气">
          {SOLAR_TERMS.map((term) => {
            const active = preference.pinnedTermName === term.name;
            return (
              <ShadcnButton
                key={term.name}
                variant="ghost"
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={term.name}
                className={`xy-season-pref-term ${active ? "is-active" : ""}`.trim()}
                onClick={() => apply({ mode: "pinned", pinnedTermName: term.name })}
              >
                <span>{term.name}</span>
                <small>{term.traditionalColor}</small>
              </ShadcnButton>
            );
          })}
        </div>
      ) : null}

      <p className="xy-season-pref-note">
        排盘工作台与天文馆始终使用纯净画布，无论这里选哪一档；时令只影响观象、万象、历典与问策的页眉与卷首。
      </p>
    </section>
  );
}
