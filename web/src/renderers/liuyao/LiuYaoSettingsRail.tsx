import type { RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { TimePlaceControls } from "../../components/time/TimePlaceControls";
import { LIUYAO_CAST_MODES } from "../../platform/liuyao/castFields";
import { applyPreset } from "../../platform/liuyao/liuyaoSchools.js";
import {
  LiuYaoHexagramPicker,
  LiuYaoMovingSelect,
  LiuYaoRailSection,
  LiuYaoTrigramSelect,
  liuyaoMovingPreferences,
} from "./LiuYaoCastControls";
import { LiuYaoCoinCastPad } from "./LiuYaoCoinCastPad";
import { LiuYaoMoreCastPad } from "./LiuYaoMoreCastPad";
import { LiuYaoRandomCastPad } from "./LiuYaoRandomCastPad";
import { LiuYaoSelect } from "./LiuYaoSelect";
import { LiuYaoSettingsRulesFold } from "./LiuYaoSettingsRulesFold";
import { GENDER_OPTIONS, type LiuYaoGtStatus } from "./liuyaoBoardHelpers";
import type { LiuYaoSettings } from "./liuyaoTypes";
import type { LiuYaoWorkspaceState } from "./useLiuYaoWorkspace";

export interface LiuYaoSettingsRailProps {
  ws: LiuYaoWorkspaceState;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  hasSettledMoving: boolean;
  onOpenShenSha: () => void;
  onOpenReset: () => void;
  shenshaButtonRef: RefObject<HTMLButtonElement | null>;
  resetButtonRef: RefObject<HTMLButtonElement | null>;
  canExport: boolean;
  onExport: () => void;
  exportStatus: string;
  gtStatus: LiuYaoGtStatus;
}

export function LiuYaoSettingsRail({
  ws,
  settingsOpen,
  onSettingsOpenChange,
  hasSettledMoving,
  onOpenShenSha,
  onOpenReset,
  shenshaButtonRef,
  resetButtonRef,
  canExport,
  onExport,
  exportStatus,
  gtStatus,
}: LiuYaoSettingsRailProps) {
  const { castMode, coinFaces: coinsText, yarrowRolls: yarrowText, lines: linesText, moving: movingText } = ws.castInputs;

  return (
    <aside data-workbench-settings="" className="xy-liuyao-rail" data-testid="liuyao-rail" aria-label="六爻起卦与参数">
      <LiuYaoRailSection title="时间与地点" defaultOpen>
        <TimePlaceControls label="六爻" value={ws.current.draft} onChange={ws.changeTimePlace} heading={null} className="xy-liuyao-time-place" />
        <FieldSelect label="求测人性别" value={ws.gender} options={GENDER_OPTIONS} onChange={ws.changeGender} />
      </LiuYaoRailSection>
      <LiuYaoHexagramPicker
        index={ws.shown.ok ? ws.shown.cast?.guaIndex ?? null : null}
        moving={ws.previewMoving ?? (ws.computed.ok ? ws.computed.cast?.moving ?? [] : [])}
        rolling={ws.randomRunning}
        onPick={(lines) => ws.castManualDraft({ lines, moving: [] })}
        onToggle={ws.toggleMovingLine}
        onClear={ws.clearCast}
      />
      <LiuYaoRailSection title="快捷起卦" defaultOpen>
        <LiuYaoRandomCastPad
          ref={ws.randomCastRef}
          onPreviewChange={ws.setRandomPreview}
          key={`random:${ws.sourceKey}`}
          cast={ws.computed.ok && ws.computed.cast ? { lines: ws.computed.cast.lines, moving: ws.computed.cast.moving } : null}
          castMode={castMode}
          castSignature={ws.castSignature}
          timeSignature={JSON.stringify(ws.current.draft)}
          randomAlgo={ws.settings?.randomAlgo === "yarrow" ? "yarrow" : "coins"}
          randomConfirm={!!ws.settings?.randomConfirm}
          onCast={ws.castManualDraft}
          onTime={() => ws.quickCast("time")}
          onYarrow={() => ws.quickCast("yarrow")}
        />
      </LiuYaoRailSection>
      <LiuYaoRailSection title="数字起卦" defaultOpen={castMode === "number"}>
        <label className="pd-tool-group">
          <span className="pd-label">报数</span>
          <ShadcnInput
            aria-label="六爻报数"
            value={ws.numberDraft}
            inputMode="numeric"
            onChange={(event) => {
              const value = event.target.value;
              ws.setNumberDraft(value);
              if (castMode === "number" && ws.directNumberInput) {
                if (ws.castInputs.numberMovingLine === undefined) ws.changeCastInputs({ numberValue: value });
                else ws.castNumber(value, ws.numberMethod);
              }
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter") ws.quickCast("number");
            }}
            placeholder="如 123456"
          />
        </label>
        <LiuYaoMovingSelect
          number
          value={ws.numberMethod}
          onChange={(value) => {
            ws.setNumberMethod(value);
            ws.setDirectNumberInput(false);
            if (value < 0) liuyaoMovingPreferences.save({ number: value });
            if (ws.canCastNumber) ws.castNumber(ws.numberDraft, value);
          }}
        />
        <ShadcnButton type="button" size="sm" disabled={!ws.canCastNumber} onClick={() => ws.quickCast("number")}>
          数字起卦
        </ShadcnButton>
      </LiuYaoRailSection>
      <LiuYaoRailSection title="自定义起卦" defaultOpen={castMode === "custom"}>
        <div className="xy-liuyao-trigrams">
          <LiuYaoTrigramSelect
            label="上卦"
            value={ws.upTrigram}
            onChange={(value) => {
              ws.setUpTrigram(value);
              if (value >= 0 && ws.downTrigram >= 0) ws.castCustom(value, ws.downTrigram, ws.movingLine);
            }}
          />
          <LiuYaoTrigramSelect
            label="下卦"
            value={ws.downTrigram}
            onChange={(value) => {
              ws.setDownTrigram(value);
              if (ws.upTrigram >= 0 && value >= 0) ws.castCustom(ws.upTrigram, value, ws.movingLine);
            }}
          />
        </div>
        <LiuYaoMovingSelect
          value={ws.movingLine}
          onChange={(value) => {
            ws.setMovingLine(value);
            if (value < 0) liuyaoMovingPreferences.save({ custom: value });
            if (ws.canCastCustom) ws.castCustom(ws.upTrigram, ws.downTrigram, value);
          }}
        />
        <div className="xy-liuyao-cast-row">
          <ShadcnButton type="button" size="sm" disabled={!ws.canCastCustom} onClick={() => ws.quickCast("custom")}>
            自定义起卦
          </ShadcnButton>
          {ws.movingLine === -2 && (
            <ShadcnButton type="button" size="sm" variant="outline" disabled={!ws.canCastCustom} onClick={() => ws.quickCast("custom")}>
              重新取随机数
            </ShadcnButton>
          )}
        </div>
      </LiuYaoRailSection>
      <LiuYaoRailSection title="摇卦录入" defaultOpen={castMode === "coins"}>
        <LiuYaoCoinCastPad
          key={ws.sourceKey}
          value={coinsText}
          coinFace={ws.settings?.coinFace === "alt" ? "alt" : "standard"}
          defaultYaoState={ws.settings?.defaultYaoState === "shaoyin" ? "shaoyin" : "shaoyang"}
          onCast={({ coinFaces }) => ws.castCoinDraft(coinFaces)}
        />
      </LiuYaoRailSection>
      <LiuYaoRailSection title="更多起卦方式">
        <LiuYaoMoreCastPad
          key={`more:${ws.sourceKey}`}
          defaultYaoState={ws.settings?.defaultYaoState === "shaoyin" ? "shaoyin" : "shaoyang"}
          onCast={ws.castManualDraft}
        />
      </LiuYaoRailSection>
      <LiuYaoRailSection title="直接输入" defaultOpen={castMode === "manual" || castMode === "yarrow"}>
        <div className="pd-tool-group">
          <span className="pd-label">起卦方式</span>
          <LiuYaoSelect aria-label="六爻起卦方式" value={castMode} onChange={ws.chooseDirectCast}>
            {LIUYAO_CAST_MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
            <option value="empty" disabled>请选择起卦方式</option>
          </LiuYaoSelect>
        </div>
        {castMode === "coins" && (
          <label className="pd-tool-group">
            <span className="pd-label">铜钱序列（1 为背，0 为字，初爻在前）</span>
            <ShadcnInput aria-label="六爻铜钱背面" value={coinsText} onChange={(event) => ws.changeCastInputs({ coinFaces: event.target.value })} placeholder="111,001,100,110,100,000" />
          </label>
        )}
        {castMode === "yarrow" && (
          <label className="pd-tool-group">
            <span className="pd-label">蓍草余数（6 次，每次 0–15）</span>
            <ShadcnInput aria-label="六爻蓍草余数" value={yarrowText} onChange={(event) => ws.changeCastInputs({ yarrowRolls: event.target.value })} placeholder="1,4,8,13,2,7" />
          </label>
        )}
        {castMode === "manual" && (
          <>
            <label className="pd-tool-group">
              <span className="pd-label">六爻线值（初至上，1 阳 0 阴）</span>
              <ShadcnInput aria-label="六爻线值" value={linesText} onChange={(event) => ws.changeCastInputs({ lines: event.target.value })} placeholder="1,0,1,0,1,0" />
            </label>
            <label className="pd-tool-group">
              <span className="pd-label">动爻</span>
              <ShadcnInput aria-label="六爻动爻列表" value={movingText} onChange={(event) => ws.changeCastInputs({ moving: event.target.value })} placeholder="1,6" />
            </label>
          </>
        )}
      </LiuYaoRailSection>

      <LiuYaoSettingsRulesFold
        settings={ws.settings}
        schoolOptions={ws.schoolOptions}
        settingsOpen={settingsOpen}
        onSettingsOpenChange={onSettingsOpenChange}
        computedOk={ws.computed.ok}
        hasSettledMoving={hasSettledMoving}
        onApplyPreset={(preset) => ws.setSettingsByUser((previous) => applyPreset(preset, previous) as LiuYaoSettings)}
        onSetOption={ws.setOption}
        onSetRelatedMember={ws.setRelatedMember}
        onOpenShenSha={onOpenShenSha}
        onOpenReset={onOpenReset}
        shenshaButtonRef={shenshaButtonRef}
        resetButtonRef={resetButtonRef}
      />
      <div className="xy-liuyao-export-actions">
        <ShadcnButton
          type="button"
          variant="outline"
          size="sm"
          onClick={onExport}
          disabled={!canExport}
          aria-label="导出六爻结果（TXT）"
          title={ws.randomRunning ? "随机停止后可导出" : canExport ? "导出当前六爻结果为 TXT" : "暂无数据：当前无六爻结果可导出"}
        >
          导出结果（TXT）
        </ShadcnButton>
        <span className="xy-liuyao-export-status" data-testid="liuyao-export-status" role="status">
          {ws.randomRunning ? "随机停止后可导出" : exportStatus || (canExport ? "" : "暂无数据，暂不可导出")}
        </span>
        <span
          className="xy-liuyao-export-status min-w-0 basis-full"
          data-testid="liuyao-gt-status"
          data-tone={gtStatus.tone}
          role="status"
        >
          卦象解析：{gtStatus.text}
        </span>
      </div>
    </aside>
  );
}
