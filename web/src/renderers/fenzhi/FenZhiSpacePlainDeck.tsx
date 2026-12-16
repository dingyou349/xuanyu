import { useMemo } from "react";
import { Crosshair, Moon, RotateCcw, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZodiacIcon, zodiacSignFromLongitude } from "../../components/shared/ZodiacIcon";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench";
import type { SpacePresetMode, SpaceWorkbenchSlots } from "../../SpaceChart";
import type { SolarTermItem } from "./fenZhiEngine";
import { getSolarTermRichMeta } from "./fenzhiPlainCopy";
import { normalizeStarId } from "../astroSettings/astroSettingsConstants";
import { formatSignDms } from "../shared/angleFormat";

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function formatSignDegree(lon: number): string {
  return formatSignDms(lon);
}

const GREAT_CIRCLE_GUIDE = [
  { name: "黄道圈", desc: "太阳周年视运行轨迹，分至二十四节气皆以太阳黄经每 15° 定交节。" },
  { name: "天赤道", desc: "地球赤道在天球上的投影，与黄道交于春分、秋分两点。" },
  { name: "真地平", desc: "观测地点所见地平界线，区分太阳昼夜升落与四轴方位。" },
  { name: "二十八宿", desc: "沿赤道/黄道分布的东方星宿距星，标定日月行度与星气方位。" },
] as const;

const PRESET_BUTTONS: ReadonlyArray<{ mode: SpacePresetMode; label: string }> = [
  { mode: "vernal", label: "春分点" },
  { mode: "north", label: "北天极" },
  { mode: "top", label: "黄道极" },
  { mode: "asc", label: "出生地地平" },
  { mode: "reset", label: "复位" },
];

export interface FenZhiSpacePlainDeckProps {
  selectedTerm: string;
  termRow?: SolarTermItem;
  yearLabel: string;
  placeName: string;
  slots: SpaceWorkbenchSlots;
  onSwitchPro: () => void;
  onAskPrompt: (prompt: string) => void;
}

export function FenZhiSpacePlainDeck({
  selectedTerm,
  termRow,
  yearLabel,
  placeName,
  slots,
  onSwitchPro,
  onAskPrompt,
}: FenZhiSpacePlainDeckProps) {
  const rich = getSolarTermRichMeta(selectedTerm);

  const sunBody = useMemo(
    () => slots.bodies.find((item) => item.id === "Sun" || normalizeStarId(item.id) === "Sun") ?? null,
    [slots.bodies],
  );
  const moonBody = useMemo(
    () => slots.bodies.find((item) => item.id === "Moon" || normalizeStarId(item.id) === "Moon") ?? null,
    [slots.bodies],
  );

  const sunDeclText = sunBody && fin(sunBody.decl)
    ? `${sunBody.decl >= 0 ? "北纬 +" : "南纬 "}${sunBody.decl.toFixed(2)}°`
    : "暂无数据";
  const sunDistText = sunBody && fin(sunBody.dist) && sunBody.dist > 0
    ? `${sunBody.dist.toFixed(5)} AU`
    : "暂无数据";

  const aiPrompts = useMemo(() => {
    const sunSummary = sunBody ? `太阳黄经 ${sunBody.lon.toFixed(2)}°（${formatSignDegree(sunBody.lon)}）` : "太阳空间坐标待实算";
    const stamp = termRow?.time ? `${yearLabel} ${selectedTerm}（${termRow.time}，${placeName}）` : `${yearLabel} ${selectedTerm}（${placeName}）`;
    return [
      {
        id: "3d-sun-posture",
        label: `解读${selectedTerm}太阳空间态势`,
        prompt: `请结合${stamp}三维天球的真实星历坐标（${sunSummary}），从天文黄赤交角、昼夜节律与世运视角解读本节气的空间天象特点。`,
      },
      {
        id: "3d-focus-body",
        label: slots.selectedBody
          ? `解读已聚焦天体：${slots.bodyName(slots.selectedBody.id ?? "")}`
          : "解读天球核心星体格局",
        prompt: slots.selectedBody
          ? `请结合${stamp}三维天球，重点解读已选天体「${slots.bodyName(slots.selectedBody.id ?? "")}」在当前节气空间位置与相关相位的启示。`
          : `请结合${stamp}三维天球的真实行星分布与主要相位，提炼本节气最醒目的三大空间天象亮点。`,
      },
    ];
  }, [sunBody, termRow?.time, yearLabel, selectedTerm, placeName, slots]);

  return (
    <StudioReadingDeck
      testId="fenzhi-plain-space-deck"
      ariaLabel={`${selectedTerm}3D 节气天象简明导览舱`}
      proSwitchPrompt={{
        text: "查看完整 5 页签（信息 / 相位 / 行星 / 希腊点 / 显示设置）与天体空间坐标表？",
        buttonLabel: "切换专业分至",
        onSwitch: onSwitchPro,
      }}
    >
      <StudioReadingCard
        eyebrow={`三维浑天仪 · ${selectedTerm} · ${slots.centerLabel}`}
        title={sunBody ? `太阳驻 ${formatSignDegree(sunBody.lon)}` : `${selectedTerm}三维天球态势`}
        extra={
          <Button
            type="button"
            size="sm"
            variant={slots.appearance.canvasTone === "dark" ? "secondary" : "outline"}
            onClick={() =>
              slots.updateAppearance({
                canvasTone: slots.appearance.canvasTone === "dark" ? "theme" : "dark",
              })
            }
          >
            {slots.appearance.canvasTone === "dark" ? (
              <Moon size={13} aria-hidden="true" />
            ) : (
              <Sun size={13} aria-hidden="true" />
            )}
            <span>{slots.appearance.canvasTone === "dark" ? "深空夜幕" : "随主题"}</span>
          </Button>
        }
      >
        {rich.cardinal && <p className="fenzhi-plain-callout">{rich.cardinal.mundaneRole}</p>}
        <div className="fenzhi-anchor-grid">
          <div className="fenzhi-anchor-box">
            <span className="fenzhi-anchor-k">太阳黄经 ☉</span>
            <strong className="fenzhi-anchor-v xy-telemetry-num">
              {sunBody ? (
                <>
                  <ZodiacIcon sign={zodiacSignFromLongitude(sunBody.lon).id} variant="medallion" tone="element" size={22} />
                  <span>{sunBody.lon.toFixed(2)}°</span>
                </>
              ) : "暂无数据"}
            </strong>
            <small>{sunBody ? formatSignDegree(sunBody.lon) : "等待实算"}</small>
          </div>
          <div className="fenzhi-anchor-box">
            <span className="fenzhi-anchor-k">日地距 / 赤纬</span>
            <strong className="fenzhi-anchor-v xy-telemetry-num">{sunDistText}</strong>
            <small className="xy-telemetry-num">赤纬 {sunDeclText}</small>
          </div>
          <div className="fenzhi-anchor-box">
            <span className="fenzhi-anchor-k">月亮方位 ☽</span>
            <strong className="fenzhi-anchor-v">
              {moonBody ? (
                <>
                  <ZodiacIcon sign={zodiacSignFromLongitude(moonBody.lon).id} variant="medallion" tone="element" size={22} />
                  <span>{formatSignDegree(moonBody.lon)}</span>
                </>
              ) : "暂无数据"}
            </strong>
            <small className="xy-telemetry-num">
              {moonBody ? `黄纬 ${moonBody.lat.toFixed(2)}°` : "本盘未提供"}
            </small>
          </div>
          <div className="fenzhi-anchor-box">
            <span className="fenzhi-anchor-k">实算星体 / 相位</span>
            <strong className="fenzhi-anchor-v xy-telemetry-num">{slots.bodies.length} 项</strong>
            <small className="xy-telemetry-num">
              {slots.aspects.length ? `${slots.aspects.length} 条真实相位` : "拖拽左侧天球可自由观测"}
            </small>
          </div>
        </div>

        <div className="fenzhi-space-preset-strip" role="group" aria-label="快捷切换 3D 观测视角">
          {PRESET_BUTTONS.map((preset) => (
            <Button
              key={preset.mode}
              type="button"
              size="sm"
              variant={slots.activePreset === preset.mode ? "secondary" : "outline"}
              disabled={!slots.webglReady}
              onClick={() => slots.setCameraPreset(preset.mode)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </StudioReadingCard>

      <StudioReadingCard
        eyebrow="点选天体 · 一键飞镜聚焦"
        title="点击星体行，3D 镜头平滑对准目标"
        extra={
          slots.selectedBody ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                slots.clearSelectedBody();
                slots.setCameraPreset("reset");
              }}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>取消聚焦</span>
            </Button>
          ) : null
        }
      >
        {slots.bodies.length ? (
          <div className="fenzhi-space-body-list" role="list" aria-label="3D 可聚焦天体列表">
            {slots.bodies.map((body) => {
              const zh = slots.bodyName(body.id);
              const isSelected = Boolean(
                slots.selectedBody?.id &&
                  (slots.selectedBody.id === body.id ||
                    normalizeStarId(slots.selectedBody.id) === normalizeStarId(body.id)),
              );
              const speed = fin(body.speed) ? body.speed : fin(body.lonspeed) ? body.lonspeed : null;
              const isRetro = speed !== null && speed < 0;
              return (
                <div key={body.id} role="listitem">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    className={`fenzhi-space-body-row${isSelected ? " is-selected" : ""}`}
                    onClick={() => slots.focusBodyById(body.id)}
                  >
                    <span className="fenzhi-space-body-name">
                      <Crosshair size={12} aria-hidden="true" />
                      <strong>{zh}</strong>
                      {isRetro && <span className="fenzhi-space-retro-tag">逆行</span>}
                    </span>
                    <span className="fenzhi-space-body-meta xy-telemetry-num">
                      {formatSignDegree(body.lon)} · 纬 {body.lat.toFixed(1)}°
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="fenzhi-plain-paragraph">当前未收到有效三维天体列表。</p>
        )}
      </StudioReadingCard>

      <StudioReadingCard eyebrow="浑天仪观测指南" title="四大天球基准圈层说明">
        <dl className="fenzhi-space-circle-guide">
          {GREAT_CIRCLE_GUIDE.map((item) => (
            <div key={item.name} className="fenzhi-space-circle-item">
              <dt>{item.name}</dt>
              <dd>{item.desc}</dd>
            </div>
          ))}
        </dl>
      </StudioReadingCard>

      <StudioReadingCard eyebrow="灵枢 AI · 三维天象速问" title="一键结合实时天球提问">
        <div className="fenzhi-ai-prompt-list">
          {aiPrompts.map((chip) => (
            <Button
              key={chip.id}
              type="button"
              size="sm"
              variant="outline"
              className="fenzhi-ai-prompt-btn"
              onClick={() => onAskPrompt(chip.prompt)}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>{chip.label}</span>
            </Button>
          ))}
        </div>
      </StudioReadingCard>
    </StudioReadingDeck>
  );
}
