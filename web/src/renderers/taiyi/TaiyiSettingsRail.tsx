import type { ReactNode } from "react";
import { DIRECT_TRUE_TIME_OPTIONS, NUMERIC_GENDER_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TAIYI_ACCUM_OPTIONS, TAIYI_DAY_CONST_OPTIONS, TAIYI_SCHOOL_OPTIONS, TAIYI_STYLE_OPTIONS, TAIYI_YEAR_BOUND_OPTIONS } from "../../platform/taiyi/compute";
import { TAIYI_PAGE_SETTINGS } from "../../platform/taiyi/pageSettings";
import { AppModal, FieldSelect, SidebarSection, TextAreaField, TextInput } from "../../components/shared";
import { TimePlaceControls, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { SCHOOL_AXES, type TaiyiOptionItem, type TaiyiSearchContext } from "./taiyiTypes";

export interface TaiyiSettingsRailProps {
  sourceKey: string;
  zeriMode: boolean;
  renderZeriSearch?: (readContext: () => TaiyiSearchContext) => ReactNode;
  timePlace: TimePlaceValue;
  activeCastPlace: TimePlaceValue | null;
  onCastPlaceChange: (value: TimePlaceValue | null) => void;
  onApplyCastPlace: (value: TimePlaceValue) => void;
  sex: number;
  onSexChange: (value: number) => void;
  style: number;
  isLifeStyle: boolean;
  onStyleChange: (value: number) => void;
  timeBasis: "direct" | "trueSolar";
  onTimeBasisChange: (value: "direct" | "trueSolar") => void;
  after23: number;
  lateZi: number;
  onAfter23Change: (value: number) => void;
  gameTheory: number;
  onGameTheoryChange: (value: number) => void;
  showBoardMark: boolean;
  onShowBoardMarkChange: (value: boolean) => void;
  tn: number;
  onTnChange: (value: number) => void;
  yearBound: "pillar" | "lunar";
  onYearBoundChange: (value: "pillar" | "lunar") => void;
  dayConst: "sync" | "literal";
  onDayConstChange: (value: "sync" | "literal") => void;
  school: Record<string, string>;
  onSchoolAxisChange: (axisKey: string, value: string) => void;
  canSaveCase: boolean;
  onRecalculate: () => void;
  onOpenCase: () => void;
}

export function TaiyiSettingsRail({
  sourceKey,
  zeriMode,
  renderZeriSearch,
  timePlace,
  activeCastPlace,
  onCastPlaceChange,
  onApplyCastPlace,
  sex,
  onSexChange,
  style,
  isLifeStyle,
  onStyleChange,
  timeBasis,
  onTimeBasisChange,
  after23,
  lateZi,
  onAfter23Change,
  gameTheory,
  onGameTheoryChange,
  showBoardMark,
  onShowBoardMarkChange,
  tn,
  onTnChange,
  yearBound,
  onYearBoundChange,
  dayConst,
  onDayConstChange,
  school,
  onSchoolAxisChange,
  canSaveCase,
  onRecalculate,
  onOpenCase,
}: TaiyiSettingsRailProps) {
  const styleOptions = (TAIYI_STYLE_OPTIONS as readonly TaiyiOptionItem[]).map((o) => ({
    value: Number(o.value),
    label: String(o.label).replace("時", "时").replace("計", "计"),
  }));
  const accumOptions = (TAIYI_ACCUM_OPTIONS as readonly TaiyiOptionItem[]).map((o) => ({
    value: Number(o.value),
    label: String(o.label).replace("統", "统").replace("鏡", "镜"),
  }));
  const yearBoundOptions = (TAIYI_YEAR_BOUND_OPTIONS as readonly { value: "pillar" | "lunar"; label: string }[]).map((o) => ({
    value: o.value,
    label: o.label,
  }));
  const dayConstOptions = (TAIYI_DAY_CONST_OPTIONS as readonly { value: "sync" | "literal"; label: string }[]).map((o) => ({
    value: o.value,
    label: o.label,
  }));
  const schoolOptionMap = TAIYI_SCHOOL_OPTIONS as Record<string, Array<{ value: string; label: string }> | undefined>;

  return (
    <aside data-workbench-settings="" className="taiyi-native-rail" data-testid="taiyi-rail" aria-label="太乙参数设置">
      {zeriMode && renderZeriSearch && (
        <div className="qimen-zeri-sidebar-extra">
          <strong>太乙择日</strong>
          {renderZeriSearch(() => ({
            timePlace: { ...timePlace },
            options: {
              tn,
              school: { ...school },
              after23NewDay: after23,
              lateZiHourUseNextDay: lateZi,
              sex,
              showBoardMark,
            },
          }))}
        </div>
      )}
      <SidebarSection title="时间与地点" collapsible={false}>
        <TimePlaceControls
          key={sourceKey}
          label="太乙"
          className="xy-workbench-settings-stack"
          value={timePlace}
          heading={null}
          onApply={onApplyCastPlace}
          onChange={onCastPlaceChange}
        />
        {activeCastPlace && (
          <ShadcnButton variant="ghost" size="sm" onClick={() => onCastPlaceChange(null)} title="恢复为命盘记录的出生时间" type="button">
            恢复本盘
          </ShadcnButton>
        )}
      </SidebarSection>

      <SidebarSection title="盘式选项" storageKey="taiyi.options">
        <div className="xy-workbench-settings-grid">
          <FieldSelect
            key={isLifeStyle ? "life-sex" : "standard-sex"}
            label={isLifeStyle ? "命法性别" : "性别"}
            density="compact"
            ariaLabel="太乙命法性别"
            value={sex}
            onChange={onSexChange}
            options={isLifeStyle ? NUMERIC_GENDER_OPTIONS : [{ value: -1, label: "未知" }, ...NUMERIC_GENDER_OPTIONS]}
          />
          <FieldSelect
            label="盘式"
            density="compact"
            ariaLabel="太乙计类"
            value={style}
            disabled={zeriMode}
            onChange={(value) => {
              onStyleChange(value);
              TAIYI_PAGE_SETTINGS.save({ style: value });
            }}
            options={[...styleOptions, { value: 5, label: "太乙命法" }]}
          />
          <FieldSelect
            label="时间基准"
            density="compact"
            ariaLabel="太乙时间基准"
            value={timeBasis}
            disabled={zeriMode}
            onChange={(value) => {
              onTimeBasisChange(value);
              TAIYI_PAGE_SETTINGS.save({ timeBasis: value });
            }}
            options={DIRECT_TRUE_TIME_OPTIONS}
          />
          <FieldSelect
            label="换日"
            density="compact"
            ariaLabel="太乙换日"
            value={after23}
            onChange={onAfter23Change}
            options={[
              { value: 1, label: "23点算第二天", shortLabel: "23点换日" },
              { value: 0, label: "24点算第二天", shortLabel: "24点换日" },
            ]}
          />
          {style !== 5 && (
            <>
              <FieldSelect
                label="博弈"
                density="compact"
                ariaLabel="太乙博弈"
                value={gameTheory}
                disabled={zeriMode}
                onChange={(value) => {
                  onGameTheoryChange(value);
                  TAIYI_PAGE_SETTINGS.save({ gameTheory: value });
                }}
                options={[
                  { value: 0, label: "关闭" },
                  { value: 1, label: "开启" },
                ]}
              />
              <FieldSelect
                label="盘面标注"
                density="compact"
                ariaLabel="太乙盘面标注"
                value={showBoardMark ? 1 : 0}
                onChange={(value) => {
                  onShowBoardMarkChange(value === 1);
                  TAIYI_PAGE_SETTINGS.save({ showBoardMark: value === 1 });
                }}
                options={[
                  { value: 0, label: "关(简洁)" },
                  { value: 1, label: "开(分野/高亮/连线/点击)", shortLabel: "开(增强)" },
                ]}
              />
            </>
          )}
        </div>
      </SidebarSection>

      {style !== 5 && (
        <SidebarSection title="流派设置" storageKey="taiyi.school">
          <div className="xy-workbench-settings-grid">
            <div data-settings-span="full">
              <FieldSelect
                label="古法公式"
                density="compact"
                ariaLabel="太乙积年法"
                value={tn}
                onChange={(value) => {
                  onTnChange(value);
                  TAIYI_PAGE_SETTINGS.save({ tn: value });
                }}
                options={accumOptions}
              />
            </div>
            <FieldSelect
              label="年月计交界"
              density="compact"
              ariaLabel="太乙年月计交界"
              value={yearBound}
              onChange={(value) => {
                onYearBoundChange(value);
                TAIYI_PAGE_SETTINGS.save({ yearBound: value });
              }}
              options={yearBoundOptions}
            />
            <FieldSelect
              label="日计积日"
              density="compact"
              ariaLabel="太乙日计积日"
              value={dayConst}
              onChange={(value) => {
                onDayConstChange(value);
                TAIYI_PAGE_SETTINGS.save({ dayConst: value });
              }}
              options={dayConstOptions}
            />
            {SCHOOL_AXES.map((axis) => {
              const opts = schoolOptionMap[axis.key] || [];
              return (
                <FieldSelect
                  key={axis.key}
                  label={axis.label}
                  density="compact"
                  ariaLabel={`太乙流派 ${axis.label}`}
                  value={school[axis.key] ?? "default"}
                  onChange={(value) => {
                    onSchoolAxisChange(axis.key, value);
                    TAIYI_PAGE_SETTINGS.saveMapEntry("school", axis.key, value);
                  }}
                  options={Array.isArray(opts) && opts.length ? opts : [{ value: "default", label: "默认" }]}
                />
              );
            })}
          </div>
        </SidebarSection>
      )}

      <div className="taiyi-native-main-actions">
        <ShadcnButton size="sm" onClick={onRecalculate} type="button">
          起盘
        </ShadcnButton>
        <ShadcnButton size="sm" disabled={!canSaveCase} onClick={onOpenCase} variant="outline" type="button">
          保存事盘
        </ShadcnButton>
      </div>
    </aside>
  );
}

export function TaiyiCaseSaveModal({
  open,
  busy,
  canSaveCase,
  caseName,
  caseNotes,
  caseError,
  timePlace,
  latitude,
  longitude,
  onCaseNameChange,
  onCaseNotesChange,
  onClose,
  onSave,
}: {
  open: boolean;
  busy: boolean;
  canSaveCase: boolean;
  caseName: string;
  caseNotes: string;
  caseError: string;
  timePlace: TimePlaceValue;
  latitude?: number;
  longitude?: number;
  onCaseNameChange: (value: string) => void;
  onCaseNotesChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <AppModal
      open={open}
      title="保存太乙事盘"
      width={420}
      closable={!busy}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <ShadcnButton disabled={busy} onClick={onClose} variant="outline" type="button">
            取消
          </ShadcnButton>
          <ShadcnButton variant="default" loading={busy} disabled={!canSaveCase} onClick={onSave} type="button">
            保存
          </ShadcnButton>
        </>
      }
    >
      <div className="taiyi-native-case-form">
        <label>
          事盘名称
          <TextInput aria-label="事盘名称" maxLength={80} value={caseName} onChange={(e) => onCaseNameChange(e.target.value)} />
        </label>
        <label>
          备注
          <TextAreaField aria-label="事盘备注" maxLength={20000} value={caseNotes} onChange={(e) => onCaseNotesChange(e.target.value)} />
        </label>
        <p>
          {timePlace.date} {timePlace.time} · {timePlace.cityName || `${longitude} / ${latitude}`} · {timePlace.zone}
        </p>
        {caseError && <p role="alert">{caseError}</p>}
      </div>
    </AppModal>
  );
}
