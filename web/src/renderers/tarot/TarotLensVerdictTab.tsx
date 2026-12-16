import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { FieldSelect } from "../../components/shared";
import {
  READING_ONLY_TEXT,
  type NativeStarqueStructured,
  type StarqueSettings,
} from "./starqueNativeContract";
import {
  StarqueTimingProbe,
  StarqueVerdict,
  StarqueVerdictProbe,
  YESNO_MODE_LABEL,
} from "./StarqueNativeInsights";
import {
  supportsCore78FineGrained,
  supportsTimingFineGrained,
} from "../../platform/tarot/nativeFineGrained";
import type { TarotDraw, TarotReadingRecord } from "./tarotTypes";

export interface TarotLensVerdictTabProps {
  reading: TarotReadingRecord;
  structured: NativeStarqueStructured | null;
  draws: TarotDraw[];
  verdictSectionText: string | null;
  readingOnly: boolean;
  spreadId?: string;
  settings: StarqueSettings;
  effectiveSettings: Record<string, unknown>;
  changeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
  clarifierEnabled: boolean;
  setClarifier: (v: boolean) => void;
  busy?: boolean;
}

export function TarotLensVerdictTab({
  reading,
  structured,
  draws,
  verdictSectionText,
  readingOnly,
  spreadId,
  settings,
  effectiveSettings,
  changeSetting,
  clarifierEnabled,
  setClarifier,
  busy,
}: TarotLensVerdictTabProps) {
  const structuredVerdict = reading.verdict || structured?.verdict || null;
  const verdictLines = verdictSectionText?.split("\n") ?? [];
  const clarifierText = verdictLines
    .find((line) => /^澄清牌[:：]/.test(line))
    ?.replace(/^澄清牌[:：]\s*/, "");
  const timingLine = verdictLines.find((line) => /^计时(?:\(|[:：])/.test(line));
  const clarifier = structured?.clarifier;
  const verdictBundle = structuredVerdict
    ? {
        verdict: structuredVerdict,
        quint: reading.quint || structured?.quint || structuredVerdict.quint || null,
        timing: reading.timing || structured?.timing || null,
        comboHints: reading.comboHints || structured?.comboHints || null,
      }
    : null;
  const timing = reading.timing || structured?.timing;
  const timingEntries: string[] =
    Array.isArray(timing?.lines) && timing.lines.length
      ? timing.lines
      : timingLine?.replace(/^计时(?:\([^)]*\))?[:：]\s*/, "").split(" ｜ ") ?? [];
  const deckIdStr = reading.deckId || "";

  return (
    <div className="tarot-native-fields tarot-verdict-fields">
      <div className="tarot-report-settings grid grid-cols-2 gap-2">
        <FieldSelect
          label="定局法"
          value={settings.verdictMode}
          onChange={(v) => changeSetting("verdictMode", v)}
          groups={[
            {
              header: "通行五法",
              options: ["majority", "orientation", "single", "numeric", "polarity"].map((value) => ({
                value,
                label: YESNO_MODE_LABEL[value],
              })),
            },
            {
              header: "进阶三法",
              options: ["weighted_center", "anchor", "single3"].map((value) => ({
                value,
                label: YESNO_MODE_LABEL[value],
              })),
            },
          ]}
        />
        <FieldSelect
          label="精华牌口径"
          value={settings.quintMode}
          onChange={(v) => changeSetting("quintMode", v)}
          options={[
            { value: "standard", label: "通行" },
            { value: "fool22", label: "愚人二十二" },
          ]}
        />
        <FieldSelect
          label="计时法"
          value={settings.timingMethod}
          onChange={(v) => changeSetting("timingMethod", v)}
          options={[
            { value: "suit_unit", label: "花色单位" },
            { value: "major_number", label: "大牌数字" },
            { value: "major_zodiac", label: "大牌星座" },
            { value: "decan_full", label: "旬星全谱" },
            { value: "ace_hunt", label: "翻至王牌" },
          ]}
        />
        {settings.timingMethod === "major_number" && (
          <FieldSelect
            label="计时单位"
            value={settings.timingUnit}
            onChange={(v) => changeSetting("timingUnit", v)}
            options={["天", "周", "月"].map((v) => ({ value: v, label: v }))}
          />
        )}
      </div>

      <div className="tarot-integrated-report-card tarot-verdict-result">
        <div className="tarot-integrated-header">定局推演</div>
        <div className="tarot-integrated-body">
          {verdictLines.length ? (
            <>
              {verdictLines
                .filter((line) => !/^澄清牌[:：]/.test(line) && line !== timingLine)
                .map((line, idx) => (
                  <React.Fragment key={idx}>
                    <p className="tarot-integrated-line">{line}</p>
                    {idx === 0 && structuredVerdict?.note && (
                      <p className="tarot-integrated-line">{structuredVerdict.note}</p>
                    )}
                  </React.Fragment>
                ))}
            </>
          ) : verdictBundle ? (
            <StarqueVerdict structured={verdictBundle} />
          ) : (
            <p className="tarot-integrated-line">
              {readingOnly ? READING_ONLY_TEXT : "当前牌组暂未提供定局解读。"}
            </p>
          )}
        </div>
      </div>

      {verdictLines.length > 0 && timingEntries.length > 0 && (
        <section className="tarot-integrated-report-card" aria-label="计时结果">
          <h4 className="tarot-integrated-header">
            计时结果{timing?.label ? ` · ${timing.label}` : ""}
          </h4>
          <div className="tarot-integrated-body">
            {timingEntries.map((line, idx) => (
              <p className="tarot-integrated-line" key={idx}>{line}</p>
            ))}
          </div>
          <small>传统计时法以一年内的问题为限。</small>
        </section>
      )}

      <section className="tarot-clarifier tarot-integrated-report-card" aria-label="澄清牌">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="tarot-integrated-header">澄清牌</h4>
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            aria-expanded={clarifierEnabled}
            disabled={busy || draws.length === 0}
            onClick={() => setClarifier(!clarifierEnabled)}
          >
            {clarifierEnabled ? "收起澄清牌" : "抽一张澄清牌"}
          </ShadcnButton>
        </div>
        {clarifierEnabled && (
          <div className="tarot-integrated-body" aria-live="polite">
            {clarifier ? (
              <>
                <strong>{clarifier.name}</strong>
                <p className="tarot-integrated-line">{clarifier.meaning}</p>
              </>
            ) : (
              <p className="tarot-integrated-line">
                {clarifierText || (busy ? "正在补抽…" : "当前牌阵暂无澄清牌。")}
              </p>
            )}
          </div>
        )}
      </section>

      {supportsCore78FineGrained(deckIdStr) && (
        <StarqueVerdictProbe
          key={`verdict-${reading.seed}-${reading.spreadType}`}
          draws={draws}
          settings={effectiveSettings}
        />
      )}
      {supportsTimingFineGrained(deckIdStr) && typeof reading.seed === "string" && (
        <StarqueTimingProbe
          key={`timing-${reading.seed}-${reading.spreadType}`}
          seed={reading.seed}
          deckId={deckIdStr}
          spreadType={reading.spreadType || spreadId || "three"}
          settings={effectiveSettings}
        />
      )}
    </div>
  );
}
