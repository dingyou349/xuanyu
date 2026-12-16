import { ChevronLeft, ChevronRight, Compass, Globe, Orbit, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SolarTermIcon } from "@/components/shared/EasternSymbolIcon";
import { HexagramIcon } from "@/components/shared/HexagramIcon";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { StudioInspectorCard, type InspectorBadgeItem, type InspectorMetricItem } from "../../components/workbench";
import type { SolarTermItem } from "./fenZhiEngine";
import { getSolarTermRichMeta } from "./fenzhiPlainCopy";

export interface FenZhiTermInspectorCardProps {
  termName: string;
  termRow?: SolarTermItem;
  yearLabel: string;
  zoneLabel: string;
  activeView: "二十四节气" | "星盘" | "宿盘" | "3D盘";
  compact?: boolean;
  onStepTerm: (delta: -1 | 1) => void;
  onOpenView: (term: string, view: "星盘" | "宿盘" | "3D盘") => void;
  onAskAi: () => void;
}

function MiniHexagramLines({ lines, name }: { lines: readonly number[]; name: string }) {
  return (
    <div className="fenzhi-mini-hexagram" aria-label={`十二消息卦：${name}卦`} title={`十二消息卦 · ${name}卦`}>
      <HexagramIcon bits={lines.map((bit) => (bit ? 1 : 0))} size={18} />
      <span className="fenzhi-mini-hex-name">{name}</span>
    </div>
  );
}

export function FenZhiTermInspectorCard({
  termName,
  termRow,
  yearLabel,
  zoneLabel,
  activeView,
  compact = false,
  onStepTerm,
  onOpenView,
  onAskAi,
}: FenZhiTermInspectorCardProps) {
  const rich = getSolarTermRichMeta(termName);
  const longitude = termRow?.solarLongitude ?? ((315 + (rich.def?.index ?? 3) * 15) % 360);

  if (compact) {
    return (
      <section
        className="fenzhi-mobile-term-strip"
        data-testid="fenzhi-mobile-term-strip"
        aria-label={`当前选中节气速览：${termName}`}
      >
        <div className="fenzhi-mobile-strip-head">
          <div className="fenzhi-mobile-strip-title-wrap">
            <SolarTermIcon term={termName} size={16} tone="season" />
            <strong className="fenzhi-mobile-strip-title">{termName}</strong>
            <span className="fenzhi-telemetry-pill xy-telemetry-num inline-flex items-center gap-1"><PlanetIcon planet="Sun" size={11} />{longitude}°</span>
            {rich.def && <span className="fenzhi-meta-pill">{rich.def.month} · {rich.def.hexagram}卦</span>}
          </div>
          <div className="fenzhi-mobile-strip-step">
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              className="fenzhi-step-icon-btn"
              aria-label="上一节气"
              onClick={() => onStepTerm(-1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              className="fenzhi-step-icon-btn"
              aria-label="下一节气"
              onClick={() => onStepTerm(1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="fenzhi-mobile-strip-facts">
          <span className="xy-telemetry-num">{termRow?.time ?? "交节时刻待实算"}</span>
          {termRow && (
            <span className="fenzhi-mobile-strip-pillars">
              {termRow.yearGanZhi} {termRow.monthGanZhi} {termRow.dayGanZhi} {termRow.hourGanZhi}
            </span>
          )}
        </div>

        {rich.def && (
          <p className="fenzhi-mobile-strip-copy">
            三候：{rich.def.pentads.join(" · ")} — {rich.def.motto}
          </p>
        )}

        <div className="fenzhi-mobile-strip-actions">
          <Button
            type="button"
            size="xs"
            variant="default"
            onClick={() => onOpenView(termName, "星盘")}
          >
            <Compass size={13} aria-hidden="true" />
            <span>排{termName}星盘</span>
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onOpenView(termName, "宿盘")}
          >
            <Orbit size={13} aria-hidden="true" />
            <span>宿盘</span>
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onOpenView(termName, "3D盘")}
          >
            <Globe size={13} aria-hidden="true" />
            <span>3D盘</span>
          </Button>
          <Button type="button" size="xs" variant="secondary" onClick={onAskAi}>
            <Sparkles size={13} aria-hidden="true" />
            <span>问 AI</span>
          </Button>
        </div>
      </section>
    );
  }

  const badges: InspectorBadgeItem[] = [];
  if (rich.cardinal) {
    badges.push({ key: "cardinal", label: rich.cardinal.roleTitle, tone: "cinnabar" });
  }
  if (rich.season) {
    badges.push({ key: "season", label: `${rich.season.name} · ${rich.season.direction}方`, tone: "accent" });
  }
  if (rich.def) {
    badges.push({ key: "month", label: `${rich.def.month} · ${rich.def.hexagram}卦`, tone: "bronze" });
    badges.push({ key: "color", label: `传统色 · ${rich.def.traditionalColor}`, tone: "neutral" });
  }

  const metrics: InspectorMetricItem[] = [
    {
      key: "time",
      label: `精确交节 (${zoneLabel})`,
      value: <span className="xy-telemetry-num">{termRow?.time ?? "等待年表"}</span>,
    },
    {
      key: "lon",
      label: "太阳视黄经",
      value: <span className="xy-telemetry-num">{longitude}°</span>,
    },
    {
      key: "ym",
      label: "年柱 / 月柱",
      value: termRow ? `${termRow.yearGanZhi} · ${termRow.monthGanZhi}` : "暂无数据",
    },
    {
      key: "dh",
      label: "日柱 / 时柱",
      value: termRow ? `${termRow.dayGanZhi} · ${termRow.hourGanZhi}` : "暂无数据",
    },
  ];

  return (
    <StudioInspectorCard
      testId="fenzhi-term-inspector"
      ariaLabel={`${termName}节气精览卡`}
      eyebrow={`${yearLabel} · 二十四节气精览`}
      leading={
        rich.def ? (
          <div className="inline-flex items-center gap-2">
            <SolarTermIcon term={termName} variant="medallion" size={28} tone="season" />
            <MiniHexagramLines lines={rich.def.lines} name={rich.def.hexagram} />
          </div>
        ) : undefined
      }
      title={`${termName}交节详览`}
      subtitle={`黄经 ${longitude}°`}
      badges={badges}
      metrics={metrics}
      className="fenzhi-term-inspector-card"
      actions={
        <div className="fenzhi-inspector-nav-actions">
          <div className="fenzhi-inspector-step-group">
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => onStepTerm(-1)}
            >
              <ChevronLeft size={13} aria-hidden="true" />
              <span>上一节气</span>
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => onStepTerm(1)}
            >
              <span>下一节气</span>
              <ChevronRight size={13} aria-hidden="true" />
            </Button>
          </div>
          {activeView === "二十四节气" && (
            <div className="fenzhi-inspector-launch-group">
              <Button
                type="button"
                size="xs"
                variant="default"
                onClick={() => onOpenView(termName, "星盘")}
              >
                <Compass size={13} aria-hidden="true" />
                <span>星盘</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onOpenView(termName, "宿盘")}
              >
                <Orbit size={13} aria-hidden="true" />
                <span>宿盘</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onOpenView(termName, "3D盘")}
              >
                <Globe size={13} aria-hidden="true" />
                <span>3D盘</span>
              </Button>
            </div>
          )}
        </div>
      }
      askAi={{ label: `问 AI 此节气`, onClick: onAskAi }}
    >
      {termRow && (
        <div className="fenzhi-inspector-nayin">
          <span>四柱纳音</span>
          <strong>
            {termRow.yearNaYin} · {termRow.monthNaYin} · {termRow.dayNaYin} · {termRow.hourNaYin}
          </strong>
        </div>
      )}

      {rich.def && (
        <div className="fenzhi-inspector-lore">
          <div className="fenzhi-pentad-strip">
            {rich.def.pentads.map((pentad, idx) => (
              <span key={pentad} className="fenzhi-pentad-chip">
                <small>{idx === 0 ? "初候" : idx === 1 ? "二候" : "三候"}</small>
                <span>{pentad}</span>
              </span>
            ))}
          </div>
          <p className="fenzhi-inspector-motto">
            {rich.cardinal ? rich.cardinal.plainFocus : rich.def.motto}
          </p>
        </div>
      )}
    </StudioInspectorCard>
  );
}
