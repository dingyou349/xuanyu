import { X } from "lucide-react";
import { LunarMansionIcon } from "@/components/shared/EasternSymbolIcon";
import { MoonPhaseIcon } from "@/components/shared/MoonPhaseIcon";
import { ZodiacIcon } from "@/components/shared/ZodiacIcon";
import type { AlmanacGlossaryEntry } from "./lidianAlmanacGlossary";
import type { HuangliDayData } from "./lidianHuangliTypes";

export interface LidianCosmicSnap {
  elongation: number;
  phaseName: string;
  sunSign: string;
  moonSign: string;
}

export interface LidianTelemetryStripProps {
  day: HuangliDayData;
  cosmic: LidianCosmicSnap | null;
  activeGloss: AlmanacGlossaryEntry | null;
  onInspectTerm: (termKey: string, categoryHint?: string) => void;
  onCloseGloss: () => void;
}

export function LidianTelemetryStrip({
  day,
  cosmic,
  activeGloss,
  onInspectTerm,
  onCloseGloss,
}: LidianTelemetryStripProps) {
  const isYellowDay = day.tianshen?.type === "黄道" || day.huanghei?.dao === "黄道";
  const tianshenName = day.tianshen?.name || day.huanghei?.shen || "";
  const xiuFullName = [day.xiu?.name, day.xiu?.zheng, day.xiu?.animal].filter(Boolean).join("");

  return (
    <>
      <div className="xy-lidian-telemetry-chips" role="group" aria-label="历注速览，点选查看白话释义">
        {day.jianchu?.name && (
          <button
            type="button"
            className={`xy-lidian-telemetry-chip${activeGloss?.term === `建除 · ${day.jianchu.name}日` ? " is-selected" : ""}`}
            onClick={() => onInspectTerm(day.jianchu!.name, "建除")}
          >
            <span className="xy-lidian-chip-k">建除</span>
            <strong className={day.jianchu.jx === "good" ? "is-good" : day.jianchu.jx === "bad" ? "is-bad" : ""}>
              {day.jianchu.name}（{day.jianchu.jx === "good" ? "吉" : "凶"}）
            </strong>
          </button>
        )}
        {tianshenName && (
          <button
            type="button"
            className={`xy-lidian-telemetry-chip${activeGloss?.term.endsWith(tianshenName) ? " is-selected" : ""}`}
            onClick={() => onInspectTerm(tianshenName)}
          >
            <span className="xy-lidian-chip-k">值神</span>
            <strong className={isYellowDay ? "is-good" : "is-bad"}>
              {day.tianshen?.type || day.huanghei?.dao} · {tianshenName}
            </strong>
          </button>
        )}
        {day.xiu?.name && (
          <button
            type="button"
            className={`xy-lidian-telemetry-chip${activeGloss?.term === `${day.xiu.name}宿` ? " is-selected" : ""}`}
            onClick={() => onInspectTerm(day.xiu!.name)}
          >
            <span className="xy-lidian-chip-k">星宿</span>
            <strong className="inline-flex items-center gap-1">
              <LunarMansionIcon mansion={day.xiu.name} size={13} tone="wuxing" />
              <span>{xiuFullName || `${day.xiu.name}宿`}（{day.xiu.luck}）</span>
            </strong>
          </button>
        )}
        {day.liuyao && (
          <button
            type="button"
            className={`xy-lidian-telemetry-chip${activeGloss?.term === `六曜 · ${day.liuyao}` ? " is-selected" : ""}`}
            onClick={() => onInspectTerm(day.liuyao)}
          >
            <span className="xy-lidian-chip-k">六曜</span>
            <strong>{day.liuyao}</strong>
          </button>
        )}
        {day.nineStar?.name && (
          <button
            type="button"
            className={`xy-lidian-telemetry-chip${activeGloss?.term === "日九星" ? " is-selected" : ""}`}
            onClick={() => onInspectTerm("日九星")}
          >
            <span className="xy-lidian-chip-k">九星</span>
            <strong>{day.nineStar.name}</strong>
          </button>
        )}
        {cosmic ? (
          <span className="xy-lidian-telemetry-chip is-static">
            <span className="xy-lidian-chip-k">天象</span>
            <strong className="inline-flex items-center gap-1">
              <MoonPhaseIcon elongation={cosmic.elongation} size={12} />
              <span>{cosmic.phaseName} · 日</span>
              <ZodiacIcon sign={cosmic.sunSign} size={11} />
              <span>{cosmic.sunSign}</span>
            </strong>
          </span>
        ) : day.yuexiang ? (
          <span className="xy-lidian-telemetry-chip is-static">
            <span className="xy-lidian-chip-k">月相</span>
            <strong className="inline-flex items-center gap-1">
              <MoonPhaseIcon phase={day.yuexiang} size={12} />
              <span>{day.yuexiang}</span>
            </strong>
          </span>
        ) : null}
      </div>

      {activeGloss && (
        <div className="xy-lidian-gloss-banner" role="region" aria-label="历注白话注解">
          <div className="xy-lidian-gloss-body">
            <div className="xy-lidian-gloss-head">
              <span className="xy-lidian-gloss-cat">{activeGloss.category}</span>
              <strong>{activeGloss.term}</strong>
            </div>
            <p className="xy-lidian-gloss-brief">{activeGloss.brief}</p>
            <p className="xy-lidian-gloss-tip">{activeGloss.tip}</p>
          </div>
          <button
            type="button"
            className="xy-lidian-gloss-close"
            aria-label="关闭白话注解"
            onClick={onCloseGloss}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
