import { useSyncExternalStore, type ReactNode } from 'react';
import { Button as ShadcnButton } from '@/components/ui/button';
import { CheckboxField } from '../components/shared';
import type { Chart } from '../types';
import { AiTechniqueSheetModal } from './AiTechniqueSheetModal';
import { ArtsMountOptions } from './ArtsMountOptions';
import { GermanyMountOptions } from './GermanyMountOptions';
import { IndiaTablesMountOptions } from './IndiaTablesMountOptions';
import { INDIA_SNAPSHOT_MODULES } from './indiaTablesMount';
import {
  dynamicTechniqueSectionsStore,
  listTechniqueSectionChoices,
  resetTechniqueSections,
  setAllTechniqueSections,
  techniqueContentModule,
  techniqueContentStore,
  toggleTechniqueSection,
} from './techniqueContentSettings';

export interface AiTechniqueMountSettingsTarget {
  key: string;
  title: string;
  content?: string;
}

export interface AiTechniqueMountSettingsDrawerProps {
  target: AiTechniqueMountSettingsTarget | null;
  activeChart: Chart | null;
  partnerChart: Chart | null;
  disabled: boolean;
  light?: boolean;
  relocationOptions?: ReactNode;
  onClose: () => void;
}

export function AiTechniqueMountSettingsDrawer({
  target,
  activeChart,
  partnerChart,
  disabled,
  light = false,
  relocationOptions,
  onClose,
}: AiTechniqueMountSettingsDrawerProps) {
  useSyncExternalStore(
    techniqueContentStore.subscribe,
    techniqueContentStore.serialized,
    techniqueContentStore.serialized,
  );
  useSyncExternalStore(
    dynamicTechniqueSectionsStore.subscribe,
    dynamicTechniqueSectionsStore.serialized,
    dynamicTechniqueSectionsStore.serialized,
  );

  const key = target?.key || '';
  const moduleKey = key ? techniqueContentModule(key) : '';
  const choices = key ? listTechniqueSectionChoices(key, target?.content) : null;
  const isChart = Boolean(activeChart && activeChart.recordType !== 'case');
  const hasIndiaOptions = isChart && (INDIA_SNAPSHOT_MODULES.includes(key) || moduleKey === 'indiachart');
  const hasArtsOptions = isChart && (key === 'dongya' || key === 'zhufang');
  const hasGermanyOptions = isChart && key === 'germany';
  const hasRelocationOptions = isChart && key === 'relocation' && Boolean(relocationOptions);
  const hasAnyParamOptions = hasIndiaOptions || hasArtsOptions || hasGermanyOptions || hasRelocationOptions;

  return (
    <AiTechniqueSheetModal
      isOpen={Boolean(target)}
      light={light}
      onClose={onClose}
      title={target ? `${target.title} · 挂载设置` : '技法挂载设置'}
      ariaLabel={target ? `${target.title}挂载设置` : '技法挂载设置'}
    >
      {target && choices && (
        <div className="ai-tech-settings-drawer" data-tech-settings-key={key}>
          <section className="ai-tech-settings-section" aria-label="该技法设置">
            <div className="ai-tech-settings-heading">
              <h4>该技法设置</h4>
              {choices.customized && <span className="ai-tech-settings-tag is-custom">已自定义</span>}
            </div>
            {hasAnyParamOptions ? (
              <div className="ai-tech-settings-options-box">
                {hasIndiaOptions && <IndiaTablesMountOptions keys={[key]} disabled={disabled} />}
                {hasArtsOptions && activeChart && (
                  <ArtsMountOptions keys={[key]} source={activeChart as unknown as Record<string, unknown>} partner={partnerChart as unknown as Record<string, unknown> | null} disabled={disabled} />
                )}
                {hasGermanyOptions && activeChart && (
                  <>
                    <GermanyMountOptions source={activeChart as unknown as Record<string, unknown>} label="本人" disabled={disabled} />
                    {partnerChart && <GermanyMountOptions source={partnerChart as unknown as Record<string, unknown>} label="对方" disabled={disabled} />}
                  </>
                )}
                {hasRelocationOptions && relocationOptions}
              </div>
            ) : (
              <p className="ai-tech-settings-readonly">
                该技法随当前案例的起盘参数实时计算或读取排盘快照，可在下方精细勾选纳入 AI 上下文的分段内容。
              </p>
            )}
          </section>

          <section className="ai-tech-settings-section" aria-label="纳入内容">
            <div className="ai-tech-settings-heading">
              <h4>纳入内容</h4>
              {choices.titles.length > 0 && (
                <span className="ai-tech-settings-count">
                  已纳入 {choices.selected.length} / {choices.titles.length} 段
                </span>
              )}
            </div>

            {choices.titles.length > 0 ? (
              <>
                <div className="ai-tech-settings-toolbar" role="group" aria-label="分段批量操作">
                  <ShadcnButton
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={disabled}
                    onClick={() => setAllTechniqueSections(key, choices.titles, true)}
                  >
                    全选
                  </ShadcnButton>
                  <ShadcnButton
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={disabled}
                    onClick={() => setAllTechniqueSections(key, choices.titles, false)}
                  >
                    清空
                  </ShadcnButton>
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={disabled}
                    onClick={() => resetTechniqueSections(key)}
                  >
                    恢复默认
                  </ShadcnButton>
                </div>

                <div className="ai-tech-sections-grid">
                  {choices.titles.map((title) => {
                    const checked = choices.selected.includes(title);
                    return (
                      <label
                        key={title}
                        className={`ai-tech-section-item${checked ? ' is-checked' : ''}`}
                      >
                        <CheckboxField
                          checked={checked}
                          disabled={disabled}
                          aria-label={`纳入${target.title}：${title}`}
                          onChange={(nextChecked) => toggleTechniqueSection(key, title, nextChecked)}
                        />
                        <span className="ai-tech-section-label">{title}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="ai-tech-settings-hint">
                  取消勾选某段后，本轮挂载预览与发送给 AI 的上下文均自动略去该段，同时保留底层完整计算结果。
                </p>
              </>
            ) : (
              <p className="ai-tech-settings-readonly">
                当前技法暂未检测到可拆分的分段标题；待本盘计算就绪后如包含分段结构，将自动在此呈现勾选列表。
              </p>
            )}
          </section>
        </div>
      )}
    </AiTechniqueSheetModal>
  );
}
