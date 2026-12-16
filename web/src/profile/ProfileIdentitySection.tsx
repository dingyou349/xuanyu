import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { computeProfileAstroPreview } from "./profileAstroPreview";

export type LiveAstroPreview = ReturnType<typeof computeProfileAstroPreview>;

export function ProfileSmartPasteDrawer({
  formId,
  smartPasteText,
  smartPasteHint,
  onSmartPasteTextChange,
  onApplySmartPaste,
}: {
  formId: string;
  smartPasteText: string;
  smartPasteHint: string;
  onSmartPasteTextChange: (value: string) => void;
  onApplySmartPaste: () => void;
}) {
  return (
    <div className="profile-smart-paste-box">
      <label htmlFor={`${formId}-smart-paste`} className="profile-smart-label">
        粘贴一句生辰信息自动识别（如：张三 1990年5月18日 10:30 杭州 男）
      </label>
      <div className="profile-smart-row">
        <ShadcnInput
          id={`${formId}-smart-paste`}
          value={smartPasteText}
          onChange={(e) => onSmartPasteTextChange(e.target.value)}
          placeholder="张三 1990-05-18 10:30 杭州 乾造 朋友"
          className="flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              onApplySmartPaste();
            }
          }}
        />
        <ShadcnButton variant="default" size="sm" type="button" onClick={onApplySmartPaste}>
          识别填充
        </ShadcnButton>
      </div>
      {smartPasteHint && (
        <div className="profile-smart-hint" role="status">
          {smartPasteHint}
        </div>
      )}
    </div>
  );
}

export function ProfileIdentitySection({
  formId,
  formName,
  formGender,
  formCategory,
  categories,
  customCategoryDraft,
  onNameChange,
  onGenderChange,
  onCategoryChange,
  onCustomCategoryDraftChange,
  onAddCustomCategory,
}: {
  formId: string;
  formName: string;
  formGender: "male" | "female";
  formCategory: string;
  categories: string[];
  customCategoryDraft: string;
  onNameChange: (value: string) => void;
  onGenderChange: (value: "male" | "female") => void;
  onCategoryChange: (value: string) => void;
  onCustomCategoryDraftChange: (value: string) => void;
  onAddCustomCategory: () => void;
}) {
  return (
    <section className="profile-editor-section" aria-label="基础身份">
      <div className="profile-section-eyebrow">
        <span className="profile-section-num xy-telemetry-num">01</span>
        <span>基础身份</span>
      </div>

      <div className="profile-field-grid-2">
        <div className="profile-field-block">
          <label className="profile-field-label" htmlFor={`${formId}-name`}>
            姓名 / 标识
          </label>
          <ShadcnInput
            id={`${formId}-name`}
            name="name"
            value={formName}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="如：自己、王刚、乾造示例"
            required
            className="roller-text-input"
          />
        </div>

        <div className="profile-field-block">
          <span className="profile-field-label">性别</span>
          <RadioGroup
            className="profile-gender-seg grid gap-1.5"
            aria-label="性别选择"
            name="gender"
            value={formGender}
            onValueChange={(value) => onGenderChange(value as "male" | "female")}
          >
            <RadioGroupItem
              variant="segment"
              nativeButton
              render={<button type="button" />}
              value="male"
              className={`profile-codex-choice ${formGender === "male" ? "is-active" : ""}`}
            >
              <span aria-hidden="true">{formGender === "male" ? "✓" : "○"}</span>
              <span>乾造 / 男 (♂)</span>
            </RadioGroupItem>
            <RadioGroupItem
              variant="segment"
              nativeButton
              render={<button type="button" />}
              value="female"
              className={`profile-codex-choice is-female ${formGender === "female" ? "is-active" : ""}`}
            >
              <span aria-hidden="true">{formGender === "female" ? "✓" : "○"}</span>
              <span>坤造 / 女 (♀)</span>
            </RadioGroupItem>
          </RadioGroup>
        </div>
      </div>

      <div className="profile-field-block">
        <span className="profile-field-label">分类</span>
        <div className="roller-category-stack">
          <RadioGroup
            className="profile-category-chips flex gap-1.5"
            name="category"
            aria-label="档案分类"
            value={formCategory}
            onValueChange={onCategoryChange}
          >
            {categories.map((cat) => (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                value={cat}
                key={cat}
                className={`profile-codex-chip ${formCategory === cat ? "is-active" : ""}`}
              >
                {cat}
              </RadioGroupItem>
            ))}
          </RadioGroup>
          <div className="roller-custom-cat-wrap">
            <ShadcnInput
              value={customCategoryDraft}
              onChange={(e) => onCustomCategoryDraftChange(e.target.value)}
              placeholder="+ 自定义分类"
              aria-label="自定义档案分类"
              className="roller-custom-cat-input h-7 min-h-7 max-md:min-h-7 px-2 text-xs rounded-[var(--xy-radius-codex,4px)]"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  e.preventDefault();
                  onAddCustomCategory();
                }
              }}
            />
            {customCategoryDraft.trim() && (
              <ShadcnButton variant="outline" size="compact" type="button" onClick={onAddCustomCategory}>
                添加
              </ShadcnButton>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ProfilePreferencesSection({
  formId,
  formPinned,
  formNotes,
  onPinnedChange,
  onNotesChange,
}: {
  formId: string;
  formPinned: boolean;
  formNotes: string;
  onPinnedChange: (checked: boolean) => void;
  onNotesChange: (value: string) => void;
}) {
  return (
    <section className="profile-editor-section" aria-label="偏好与备注">
      <div className="profile-section-eyebrow">
        <span className="profile-section-num xy-telemetry-num">03</span>
        <span>偏好与备注</span>
      </div>

      <div className="profile-inline-toggle-row">
        <div className="row-label-group">
          <span className="profile-field-label" id={`${formId}-pin-label`}>
            置顶到常用列表
          </span>
          <span className="row-hint-text">在档案中心与快速切换抽屉中优先展示</span>
        </div>
        <Switch checked={formPinned} onCheckedChange={onPinnedChange} aria-labelledby={`${formId}-pin-label`} />
      </div>

      <div className="profile-field-block">
        <label className="profile-field-label" htmlFor={`${formId}-notes`}>
          档案备注
        </label>
        <Textarea
          id={`${formId}-notes`}
          name="notes"
          rows={3}
          value={formNotes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="如：合盘参考、命格特征、流年记录、咨询背景等（支持换行，选填）"
          className="profile-notes-textarea"
        />
      </div>
    </section>
  );
}

export function ProfileLivePreviewAside({
  formName,
  formGender,
  formCityName,
  formLongitude,
  formLatitude,
  formZone,
  formIsDst,
  livePreview,
}: {
  formName: string;
  formGender: "male" | "female";
  formCityName: string;
  formLongitude: number;
  formLatitude: number;
  formZone: string;
  formIsDst: boolean;
  livePreview: LiveAstroPreview;
}) {
  return (
    <aside className="profile-editor-aside" aria-label="生辰实时历法预览">
      <div className="profile-aside-head">
        <span className="profile-aside-seal">生辰笺</span>
        <span className={`profile-aside-gender ${formGender === "female" ? "is-female" : ""}`}>
          {formGender === "female" ? "坤造" : "乾造"}
        </span>
      </div>
      <div className="profile-aside-name">{formName.trim() || "未命名档案"}</div>

      {livePreview && (
        <>
          <div className="profile-aside-pillars">
            {livePreview.baziLine
              .split(/\s+/)
              .slice(0, 4)
              .map((pillar, i) => (
                <div key={i} className="profile-aside-pillar-col">
                  <span className="profile-aside-pillar-k">{["年柱", "月柱", "日柱", "时柱"][i]}</span>
                  <strong className="profile-aside-pillar-v">{pillar}</strong>
                </div>
              ))}
          </div>

          <dl className="profile-aside-ledger">
            <div className="profile-aside-row">
              <dt>农历</dt>
              <dd>
                {livePreview.lunarText} · 属{livePreview.shengxiao}
              </dd>
            </div>
            <div className="profile-aside-row">
              <dt>太阳星座</dt>
              <dd>{livePreview.zodiac}</dd>
            </div>
            <div className="profile-aside-row">
              <dt>真太阳时</dt>
              <dd className="xy-telemetry-num">
                <strong>{livePreview.trueSolarTime}</strong>
                <span className="profile-aside-offset">
                  {livePreview.trueSolarOffsetMin >= 0
                    ? `+${livePreview.trueSolarOffsetMin}m`
                    : `${livePreview.trueSolarOffsetMin}m`}
                </span>
              </dd>
            </div>
            <div className="profile-aside-row">
              <dt>出生地</dt>
              <dd>{formCityName || "北京 东城"}</dd>
            </div>
            <div className="profile-aside-row">
              <dt>经纬 / 时区</dt>
              <dd className="xy-telemetry-num">
                {Math.abs(Number(formLongitude)).toFixed(2)}°{Number(formLongitude) >= 0 ? "E" : "W"} ·{" "}
                {Math.abs(Number(formLatitude)).toFixed(2)}°{Number(formLatitude) >= 0 ? "N" : "S"} · UTC{formZone}
              </dd>
            </div>
            {formIsDst && (
              <div className="profile-aside-row">
                <dt>夏令时</dt>
                <dd className="text-xy-warning">已启用 (-1h)</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </aside>
  );
}
