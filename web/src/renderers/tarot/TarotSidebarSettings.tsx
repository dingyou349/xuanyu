import { CivilDateTimeInput, CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { ChevronRight } from "lucide-react";
import { FieldSelect, RadioSegmentedControl, CheckboxField } from "../../components/shared";
import {
  STARQUE_DECK_GROUPS,
  availableSpreads,
  STARQUE_SPREADS,
  type SourceDeck,
  type StarqueSettings,
} from "./starqueNativeContract";
import { sourceDeckHasRealArt, sourceDeckArtNote, sourceDeckArtTierMeta } from "./starqueCardArt";
import { parseAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { seedDisplayText } from "../../platform/castRandom";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { TarotSidebarPhysicalPanel, type PhysicalDrawnRowInput } from "./TarotSidebarPhysicalPanel";
import { TarotSidebarReadingSystem } from "./TarotSidebarReadingSystem";

export type { PhysicalDrawnRowInput };

interface OriginalNativeSidebar {
  deck: SourceDeck;
  spreadId: string;
  settings: StarqueSettings;
  changeSetting: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
  seedMode: "birth" | "manual" | "random" | "physical";
  setSeedMode: (v: "birth" | "manual" | "random" | "physical") => void;
  manualSeed: string;
  setManualSeed: (v: string) => void;
  drawnInput: PhysicalDrawnRowInput[];
  setDrawnInput: (index: number, patch: Partial<PhysicalDrawnRowInput>) => void;
  addDrawnRow: () => void;
  removeDrawnRow: (index: number) => void;
  isPhysicalReading: boolean;
  onExecuteDraw: () => void;
  questionDraft: string;
  setQuestionDraft: (value: string) => void;
  commitQuestion: () => void;
  lockSeed: () => void;
  currentSeed?: string;
  canLockSeed: boolean;
  geo: { lat: string; lon: string };
  zone: string;
  openLocation: () => void;
  confirmTime: (value?: DivinationMoment) => void;
  onOpenVisualPicker?: (tab?: "spreads" | "decks") => void;
}

const spreadCountText = (id: string, count: number) =>
  id === "opening_of_key"
    ? "78 张 · 五操作"
    : id === "first_reversal"
      ? "翻至首张逆位"
      : `${count} 张`;

const spreadPreview = (positions: { label: string }[]) =>
  positions.length
    ? `牌位：${positions.slice(0, 3).map((position) => position.label).join(" · ")}${positions.length > 3 ? " …" : ""}`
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
  native?: OriginalNativeSidebar;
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
  const artDeckId =
    native?.deck.id ??
    ({
      RWS: "rws",
      Marseille: "tdm",
      Etteilla: "etteilla",
      Thoth: "thoth",
    } as Record<string, string>)[school] ??
    school.toLowerCase();
  const showArtStyle = deckHasRealArt ?? sourceDeckHasRealArt(artDeckId);
  const artTier = sourceDeckArtTierMeta(artDeckId);
  const artNote = sourceDeckArtNote(artDeckId);
  const selectedSpread = native ? STARQUE_SPREADS[native.spreadId] : undefined;
  const spreadGroup = native
    ? availableSpreads(native.deck).find((group) => group.items.some((item) => item.id === native.spreadId))?.group
    : undefined;
  let moment: DivinationMoment | undefined;
  if (native) {
    try {
      moment = { ...parseAstroCivilTime(castTime), zone: native.zone };
    } catch {
      /* The text field below allows the user to repair an invalid archived date. */
    }
  }

  return (
    <aside data-workbench-settings="" className="tarot-sidebar-settings" aria-label="塔罗抽牌与牌阵设置">
      <div className="tarot-setting-group tarot-setting-group-deck">
        <div className="flex items-center justify-between gap-2">
          <span className="setting-title">牌组与牌阵</span>
          {native?.onOpenVisualPicker ? (
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              onClick={() => native.onOpenVisualPicker?.("spreads")}
            >
              可视选阵库
            </ShadcnButton>
          ) : null}
        </div>
        <div className="grid gap-2">
          <FieldSelect
            label="流派 / 牌组"
            value={school}
            onChange={(s) => setSchool(s)}
            groups={
              native
                ? STARQUE_DECK_GROUPS.map((g) => ({
                    header: g.group,
                    options: g.items.map((d) => ({ value: d.id, label: `${d.title} (${d.count}张)` })),
                  }))
                : undefined
            }
            options={[
              { value: "RWS", label: "Rider-Waite-Smith (RWS) 韦特·史密斯 (78张)" },
              { value: "Marseille", label: "Classic Marseille 马赛塔罗 (78张)" },
              { value: "Etteilla", label: "Grand Etteilla 埃蒂拉（78 张完整报告）" },
              { value: "Thoth", label: "Aleister Crowley Thoth 透特塔罗 (78张)" },
            ]}
          />
          <FieldSelect
            label="牌阵模式"
            value={spreadMode}
            onChange={(m) => setSpreadMode(m)}
            searchable
            searchPlaceholder="搜索牌阵…"
            groups={
              native
                ? availableSpreads(native.deck).map((g) => ({
                    header: g.group,
                    options: g.items.map((sp) => ({
                      value: sp.id,
                      label: sp.label,
                      detail: spreadCountText(sp.id, sp.count),
                      preview: spreadPreview(sp.positions),
                    })),
                  }))
                : undefined
            }
            options={[
              { value: "past_present_future", label: "三张(过去·现在·未来)" },
              { value: "single", label: "单张神谕 (每日指引)" },
              { value: "triangle", label: "圣三角牌阵" },
              { value: "celtic", label: "凯尔特十字牌阵 (十张)" },
            ]}
          />
          {selectedSpread && (
            <div className="tarot-spread-help" aria-label="所选牌阵说明">
              <p>
                {spreadCountText(native!.spreadId, selectedSpread.count)}
                {spreadGroup ? ` · ${spreadGroup}` : ""}
              </p>
              {selectedSpread.positions.length > 0 && (
                <details className="tarot-spread-disclosure">
                  <summary className="tarot-spread-disclosure-summary">
                    <span>查看牌位说明</span>
                    <ChevronRight size={14} className="tarot-spread-disclosure-chevron" aria-hidden="true" />
                  </summary>
                  <ol>
                    {selectedSpread.positions.map((position) => (
                      <li key={position.key}>
                        <strong>{position.label}</strong>
                        {position.meaning ? `：${position.meaning}` : ""}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
          )}
        </div>
      </div>

      {native && (
        <div className="tarot-setting-group tarot-setting-group-seed">
          <span className="setting-title">种子与所问</span>
          <div className="grid gap-2">
            <label className="setting-field">
              <span>占问主题</span>
              <ShadcnInput
                unstyled
                className="tarot-input-text"
                aria-label="塔罗占问主题"
                placeholder="想问什么？"
                value={native.questionDraft}
                onChange={(e) => native.setQuestionDraft(e.target.value)}
                onBlur={native.commitQuestion}
              />
            </label>
            <FieldSelect
              label="种子来源"
              value={native.seedMode}
              onChange={(v) => native.setSeedMode(v as "birth" | "manual" | "random" | "physical")}
              options={[
                { value: "birth", label: "出生时地" },
                { value: "manual", label: "手动可复现" },
                { value: "random", label: "随机" },
                { value: "physical", label: "实体牌（逐张录入）" },
              ]}
            />
            {native.seedMode === "physical" && selectedSpread ? (
              <TarotSidebarPhysicalPanel
                deck={native.deck}
                spreadId={native.spreadId}
                selectedSpread={selectedSpread}
                settings={native.settings}
                drawnInput={native.drawnInput}
                setDrawnInput={native.setDrawnInput}
                addDrawnRow={native.addDrawnRow}
                removeDrawnRow={native.removeDrawnRow}
                onExecuteDraw={native.onExecuteDraw}
              />
            ) : null}
            {native.seedMode === "manual" && (
              <label className="setting-field">
                <span>手动种子</span>
                <ShadcnInput
                  unstyled
                  className="tarot-input-text"
                  aria-label="塔罗手动种子"
                  value={native.manualSeed}
                  onChange={(e) => native.setManualSeed(e.target.value)}
                />
              </label>
            )}
            {native.isPhysicalReading ? (
              <div className="tarot-current-seed grid min-w-0 gap-1 rounded-md p-2">
                <span className="text-xs">当前牌局</span>
                <span className="text-xs text-xy-text-muted">实体牌（按录入的牌面成阵）</span>
              </div>
            ) : native.currentSeed !== undefined ? (
              <div className="tarot-current-seed grid min-w-0 gap-1.5 rounded-md p-2">
                <span className="text-xs">当前种子</span>
                <code aria-label="当前种子" title={native.currentSeed} className="w-full text-xs whitespace-pre-wrap select-all">
                  {seedDisplayText(native.currentSeed)}
                </code>
                <ShadcnButton
                  variant="ghost"
                  size="xs"
                  type="button"
                  className="justify-self-start"
                  disabled={!native.canLockSeed}
                  onClick={native.lockSeed}
                >
                  锁定复现
                </ShadcnButton>
              </div>
            ) : null}
          </div>
        </div>
      )}

      <div className="tarot-setting-group civil-time-place">
        <span className="setting-title">时间与地点</span>
        <CivilTimeGroup
          zone={native?.zone}
          stepper={
            <CivilTimeStepper
              label="塔罗"
              step={stepSize}
              onStepChange={setStepSize}
              onShift={adjustTime}
              onNow={handleSetNow}
              backwardLabel="时间减少"
              forwardLabel="时间增加"
              onApply={native ? () => native.confirmTime() : undefined}
            />
          }
        >
          {native && moment ? (
            <DivinationTimeField
              label="塔罗"
              triggerLabel="研算时间"
              value={moment}
              step={stepSize}
              onStepChange={setStepSize}
              onShift={adjustTime}
              onNow={handleSetNow}
              onCommit={native.confirmTime}
            />
          ) : (
            <CivilDateTimeInput aria-label="研算时间" value={castTime} onChange={(e) => setCastTime(e.target.value)} />
          )}
        </CivilTimeGroup>
        <CivilPlaceField
          aria-label="塔罗选择地点"
          cityName={coords}
          latitude={native?.geo.lat}
          longitude={native?.geo.lon}
          onClick={native?.openLocation}
          disabled={!native}
        />
      </div>

      <div className="tarot-setting-group tarot-setting-group-switches">
        <span className="setting-title">牌面选项</span>
        {showArtStyle ? (
          <div className="setting-field">
            <span className="flex items-center justify-between gap-1.5">
              <span>牌面渲染模式</span>
              <span className={`tarot-art-tier-pill is-${artTier.tier}`}>{artTier.badge}</span>
            </span>
            <RadioSegmentedControl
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
        ) : artNote ? (
          <div className="setting-field">
            <span className="flex items-center justify-between gap-1.5">
              <span>牌面视觉来源</span>
              <span className={`tarot-art-tier-pill is-${artTier.tier}`}>{artTier.badge}</span>
            </span>
            <div className="tarot-art-majors-note" role="status">
              {artNote}
            </div>
          </div>
        ) : null}

        <div className="tarot-checkbox-grid gap-1.5">
          {(!native || native.deck.caps.reversals !== false) && (
            <CheckboxField checked={allowReversed} onChange={(val) => setAllowReversed(val)} label="逆位" tone="purple" />
          )}
          {native?.deck.caps.dignities === true && (
            <CheckboxField
              checked={native.settings.dignities}
              label="元素尊位"
              onChange={(v) => native.changeSetting("dignities", v)}
            />
          )}
          {(!native || native.deck.caps.variant === true) && (
            <CheckboxField checked={showAdvanced} onChange={(val) => setShowAdvanced(val)} label="显示进阶对应" tone="cyan" />
          )}
          {(!native || native.deck.caps.readingMethod === "tarot") && (
            <CheckboxField checked={hasBaseCard} onChange={(val) => setHasBaseCard(val)} label="牌底牌(基调)" tone="gold" />
          )}
          {(!native || native.deck.caps.readingMethod === "tarot") && (
            <CheckboxField checked={hasCutCard} onChange={(val) => setHasCutCard(val)} label="切牌(心态)" tone="blue" />
          )}
          {(!native || native.deck.caps.readingMethod === "tarot") && (
            <CheckboxField
              checked={majorCover}
              disabled={native ? (STARQUE_SPREADS[native.spreadId]?.count || 0) < 4 : false}
              onChange={(val) => setMajorCover(val)}
              label="大牌加盖"
              tone="gold"
            />
          )}
          {(!native || native.deck.caps.blank === true) && (
            <CheckboxField checked={hasBlankCard} onChange={(val) => setHasBlankCard(val)} label="空白牌(79张)" tone="purple" />
          )}
        </div>
      </div>

      {native && (
        <TarotSidebarReadingSystem
          deck={native.deck}
          spreadId={native.spreadId}
          settings={native.settings}
          changeSetting={native.changeSetting}
        />
      )}
      {snapshotActions}
    </aside>
  );
}
