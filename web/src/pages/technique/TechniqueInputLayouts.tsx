import { Button } from "@/components/ui/button";
import { lazy, Suspense, type ReactNode } from "react";
import type { ModuleDefinition } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { StudioTechniqueSwitcherButton } from "../../components/workbench/StudioCommandBar";
import { Icon } from "../../design/icons";
import type { TechniqueTimeLabels, TechniqueUiCapabilities } from "../../design/techniqueCapabilities";
import type { RelativePeople } from "../../platform/relative/pairPeople";
import { SynastryQuickPartnerChips } from "./SynastryQuickPartnerChips";
import { CoordinateFieldRow } from "./TechniqueInputFields";

const RelativePairFields = lazy(() =>
  import("../../renderers/relative/RelativePairFields").then((m) => ({ default: m.RelativePairFields })),
);

export interface TechniqueInputLayoutProps {
  activeProfile: UserProfile;
  module: ModuleDefinition;
  selectableModules: ModuleDefinition[];
  resolvedLabel: string;
  hasSubtabRail: boolean;
  caps: TechniqueUiCapabilities;
  timeLabels: TechniqueTimeLabels;
  pairInput: boolean;
  hasQuickPartners: boolean;
  source: "profile" | "temporary";
  showsActiveProfile: boolean;
  modified: boolean;
  name: string;
  gender: string;
  date: string;
  time: string;
  city: string;
  draft?: Record<string, string>;
  hasDraftChangeHandler: boolean;
  people: RelativePeople | null;
  secondName: string;
  calculating: boolean;
  sourceSegmented: ReactNode;
  genderField: ReactNode;
  temporaryNameRow: ReactNode;
  coordinateSummary: ReactNode;
  manualCoordinatesCollapsible: ReactNode;
  secondSummary: ReactNode;
  moduleOptionsCollapsible: ReactNode;
  onKindChange: (kind: string) => void;
  onOpenProfile: () => void;
  onOpenDate: () => void;
  onOpenCity: () => void;
  onChoosePeople: (people: RelativePeople) => void;
  onQuickLaunchPartner?: (partner: UserProfile) => void;
}

export function TechniqueInputPhoneSections(props: TechniqueInputLayoutProps) {
  const {
    activeProfile, resolvedLabel, caps, timeLabels, source, showsActiveProfile, modified,
    name, date, time, city, draft, hasDraftChangeHandler, people, secondName, calculating,
    sourceSegmented, genderField, temporaryNameRow, coordinateSummary,
    manualCoordinatesCollapsible, moduleOptionsCollapsible,
    onOpenProfile, onOpenDate, onOpenCity, onChoosePeople, onQuickLaunchPartner,
  } = props;

  return (
    <>
      {caps.supportsProfileSwitch || people ? (
        <section className="xy-input-mobile-card" aria-label="命主与来源">
          <h2 className="xy-input-title">命主与来源</h2>
          {sourceSegmented}
          {showsActiveProfile && (
            source === "profile" ? (
              <Button variant="ghost" type="button" className="xy-input-row xy-input-row-tappable" onClick={onOpenProfile} aria-label="切换当前档案">
                <span className="xy-menu-item-icon"><Icon name="user" size={18} /></span>
                <span className="xy-input-row-copy">
                  <small>{modified ? "基于档案 · 已修改" : "当前档案"}</small>
                  <strong>{name}</strong>
                </span>
                <span className="xy-input-row-action">切换 <Icon name="chevron" size={14} /></span>
              </Button>
            ) : temporaryNameRow
          )}
          {genderField}
          {people && hasDraftChangeHandler && (
            <div className="xy-input-pair-block" aria-label="合盘选档">
              <Suspense fallback={null}><RelativePairFields people={people} onChoose={onChoosePeople} /></Suspense>
              {onQuickLaunchPartner ? (
                <SynastryQuickPartnerChips
                  activeProfileId={activeProfile.id}
                  selectedSecondName={secondName}
                  calculating={calculating}
                  onSelectPartner={onQuickLaunchPartner}
                />
              ) : null}
              <input type="hidden" name="option.secondName" value={draft?.["option.secondName"] ?? ""} />
              <input type="hidden" name="option.secondCityName" value={draft?.["option.secondCityName"] ?? ""} />
            </div>
          )}
        </section>
      ) : null}

      <section className="xy-input-mobile-card" aria-label={caps.requiresLocation ? "时空坐标" : timeLabels.sectionTitle}>
        <h2 className="xy-input-title">{caps.requiresLocation ? "时空坐标" : timeLabels.sectionTitle}</h2>
        {!(caps.supportsProfileSwitch || people) ? genderField : null}
        <CoordinateFieldRow phone icon="calendar" label={timeLabels.dateTimeLabel} value={`${date} ${time}`} action="修改时间" onClick={onOpenDate} />
        {caps.requiresLocation ? <CoordinateFieldRow phone icon="location" label={timeLabels.locationLabel} value={city || "未命名地点"} action="修改地点" onClick={onOpenCity} /> : null}
        {caps.requiresLocation && source === "profile" && activeProfile.isDst && showsActiveProfile && (
          <p className="xy-field-hint">
            档案标记夏令时，计算直接使用时区 {draft?.zone ?? activeProfile.zone}。请确认所填时区已计入当时的夏令时调整。
          </p>
        )}
        {coordinateSummary}
        {manualCoordinatesCollapsible}
      </section>

      <section className="xy-input-mobile-card" aria-label="模块参数">
        <div className="xy-input-card-head">
          <h2 className="xy-input-title">模块参数</h2>
          <span className="xy-input-module-badge">{resolvedLabel}</span>
        </div>
        {moduleOptionsCollapsible ?? (
          <p className="xy-input-module-empty">当前技法采用标准默认参数，直接点击下方「{caps.submitLabel}」即可。</p>
        )}
      </section>
    </>
  );
}

export function TechniqueInputDesktopSections(props: TechniqueInputLayoutProps) {
  const {
    activeProfile, module, selectableModules, resolvedLabel, hasSubtabRail, caps, timeLabels,
    pairInput, hasQuickPartners, source, showsActiveProfile, modified, name, gender, date, time,
    city, draft, hasDraftChangeHandler, people, secondName, calculating,
    sourceSegmented, genderField, temporaryNameRow, coordinateSummary,
    manualCoordinatesCollapsible, secondSummary, moduleOptionsCollapsible,
    onKindChange, onOpenProfile, onOpenDate, onOpenCity, onChoosePeople, onQuickLaunchPartner,
  } = props;

  return (
    <>
      <header className="xy-input-masthead">
        <div className="xy-input-masthead-head">
          <div className="xy-input-masthead-title">
            <span className="xy-input-masthead-label">{resolvedLabel}</span>
          </div>
          <div className="xy-input-masthead-meta xy-telemetry-num">
            <span>{module.group}</span>
            <span className="xy-input-masthead-sep" aria-hidden="true">·</span>
            <span>{caps.supportsProfileSwitch && source === "temporary" ? "临时推演" : caps.supportsProfileSwitch && modified ? "档案微调" : timeLabels.mastheadBadge}</span>
            {caps.timeKind === "natal" && caps.requiresGender && !caps.usesAstroHouseZodiac ? (<>
              <span className="xy-input-masthead-sep" aria-hidden="true">·</span>
              <span>{gender === "female" ? "坤造" : "乾造"}</span>
            </>) : null}
          </div>
        </div>

        <section className="xy-input-setup" aria-label="排盘方式">
          {sourceSegmented}
          {!hasSubtabRail ? (
            <div className="xy-input-module-switch">
              <FieldSelect
                selectClassName="xy-input xy-input-module-select"
                ariaLabel="排盘模块"
                value={module.kind}
                onChange={onKindChange}
                groups={Array.from(new Set(selectableModules.map((item) => item.group))).map((group) => ({
                  header: group,
                  options: selectableModules.filter((item) => item.group === group).map((item) => ({ value: item.kind, label: item.label })),
                }))}
              />
            </div>
          ) : (
            <StudioTechniqueSwitcherButton className="xy-input-technique-switcher" />
          )}
        </section>
      </header>

      {people && hasDraftChangeHandler && (
        <section className="xy-input-pair-desktop" aria-label="合盘选档">
          <div className="xy-input-pair-head">
            <h2 className="xy-input-title">合盘双方</h2>
            <span className="xy-input-pair-hint">点选任一席位可从档案库快速载入</span>
          </div>
          <Suspense fallback={null}><RelativePairFields people={people} onChoose={onChoosePeople} /></Suspense>
          <input type="hidden" name="option.secondName" value={draft?.["option.secondName"] ?? ""} />
          <input type="hidden" name="option.secondCityName" value={draft?.["option.secondCityName"] ?? ""} />
        </section>
      )}

      <div className={`xy-input-columns${pairInput ? " is-pair" : ""}`}>
        <section aria-label={pairInput ? "出生资料" : timeLabels.sectionTitle} className="xy-input-group">
          <h2 className="xy-input-title">{pairInput ? "星盘A · 出生资料" : timeLabels.sectionTitle}</h2>
          {showsActiveProfile && (
            source === "temporary"
              ? temporaryNameRow
              : <CoordinateFieldRow phone={false} icon="user" label={modified ? "基于档案 · 已修改" : "当前档案"} value={name} action="切换" ariaLabel="切换当前档案" onClick={onOpenProfile} />
          )}
          {genderField}

          <CoordinateFieldRow phone={false} icon="calendar" label={timeLabels.dateTimeLabel} value={`${date} ${time}`} action="修改时间" onClick={onOpenDate} />
          {caps.requiresLocation ? <CoordinateFieldRow phone={false} icon="location" label={timeLabels.locationLabel} value={city || "未命名地点"} action="修改地点" onClick={onOpenCity} /> : null}
          {caps.requiresLocation && source === "profile" && activeProfile.isDst && showsActiveProfile && (
            <p className="xy-field-hint">
              档案标记夏令时，计算直接使用时区 {draft?.zone ?? activeProfile.zone}。请确认所填时区已计入当时的夏令时调整。
            </p>
          )}
          {pairInput ? (
            <div className="xy-input-subblock">
              {coordinateSummary}
              {manualCoordinatesCollapsible}
            </div>
          ) : null}
        </section>

        {(pairInput || coordinateSummary || manualCoordinatesCollapsible || moduleOptionsCollapsible) ? (
          <section className="xy-input-parameters" aria-label="计算参数">
            <h2 className="xy-input-title">{pairInput ? "星盘B · 出生资料" : "计算参数"}</h2>
            {pairInput ? (
              <>
                {onQuickLaunchPartner ? (
                  <SynastryQuickPartnerChips
                    activeProfileId={activeProfile.id}
                    selectedSecondName={secondName}
                    calculating={calculating}
                    onSelectPartner={onQuickLaunchPartner}
                  />
                ) : null}
                {secondSummary ?? (
                  !hasQuickPartners ? (
                    <p className="xy-input-partner-empty">
                      尚未从档案库选取星盘B，可直接点击上方席位选档，或在下方手动录入。
                    </p>
                  ) : null
                )}
                {moduleOptionsCollapsible}
              </>
            ) : (
              <>
                {coordinateSummary}
                {manualCoordinatesCollapsible}
                {moduleOptionsCollapsible}
              </>
            )}
          </section>
        ) : null}
      </div>
    </>
  );
}
