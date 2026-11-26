import { CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import type { Chart, ModuleDefinition } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import { getZodiacSign } from "../../profile/profileManager";
import { OptionInput } from "../moduleForm/ModuleOptions";
import { ASTRO_HOUSE_SYSTEMS, ASTRO_RELATED_KINDS } from "../../routes/appRoute";
import { setFormToNow } from "../../hooks/useTimeStepper";

export interface SpatioTemporalCardProps {
  activeProfile: UserProfile;
  showTimeEdit: boolean;
  mobileView: "portal" | "workbench";
  chart: Chart | null;
  step: "input" | "result";
  coordinatesCollapsed: boolean;
  calculating: boolean;
  kind: string;
  timeStep: string;
  selectedModule: ModuleDefinition;
  formError: string;
  onShowProfileModal: () => void;
  onSetShowTimeEdit: (show: boolean) => void;
  onSetCoordinatesCollapsed: (collapsed: boolean | ((c: boolean) => boolean)) => void;
  onSetTimeStep: (step: string) => void;
  onStepTime: (direction: 1 | -1) => void;
  onOpenWheelDatePicker: () => void;
  onOpenWheelCityPicker: () => void;
}

export function SpatioTemporalCard({
  activeProfile,
  showTimeEdit,
  mobileView,
  chart,
  step,
  coordinatesCollapsed,
  calculating,
  kind,
  timeStep,
  selectedModule,
  formError,
  onShowProfileModal,
  onSetShowTimeEdit,
  onSetCoordinatesCollapsed,
  onSetTimeStep,
  onStepTime,
  onOpenWheelDatePicker,
  onOpenWheelCityPicker,
}: SpatioTemporalCardProps) {
  return (
    <section
      className={`card temporal-coordinates-card ${
        activeProfile && !showTimeEdit && mobileView === "workbench"
          ? "profile-bound-collapsed"
          : ""
      }`}
      aria-label="起盘时空坐标"
    >
      {/* 当已有命盘选择且未处于手动展开编辑状态时，在二级页面展示极简命盘摘要，无需显示复杂时间选择面板 */}
      {activeProfile && !showTimeEdit && mobileView === "workbench" ? (
        <div
          className="secondary-page-profile-banner"
          role="region"
          aria-label="已绑定命盘档案"
        >
          <div className="bound-profile-left">
            <div className={`bound-profile-avatar ${activeProfile.gender}`}>
              <span>{activeProfile.gender === "female" ? "♀" : "♂"}</span>
            </div>
            <div className="bound-profile-details">
              <div className="bound-profile-title-line">
                <span className="bound-profile-label">✦ 当前命盘</span>
                <strong className="bound-profile-name">{activeProfile.name}</strong>
                <span className="bound-profile-zodiac">
                  {getZodiacSign(activeProfile.date)}
                </span>
                {activeProfile.cityName && (
                  <span className="bound-profile-city">
                    {activeProfile.cityName}
                  </span>
                )}
              </div>
              <div className="bound-profile-time-line">
                <span>
                  {activeProfile.date} {activeProfile.time}
                </span>
                <span>(UTC {activeProfile.zone})</span>
                <span className="bound-profile-coords">
                  经度 {activeProfile.longitude}° · 纬度 {activeProfile.latitude}°
                </span>
              </div>
            </div>
          </div>
          <div className="bound-profile-actions">
            <ShadcnButton unstyled
              type="button"
              className="bound-profile-switch-btn"
              onClick={onShowProfileModal}
              title="切换其它命盘档案"
            >
              切换档案 ▾
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="bound-profile-edit-btn"
              onClick={() => onSetShowTimeEdit(true)}
              title="展开并修改出生时间与时空坐标"
            >
              修改时空
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="quick-calc-top-btn primary bound-profile-recalc-btn"
              disabled={calculating}
              onClick={(e) => {
                const form = e.currentTarget.closest("form");
                if (form) form.requestSubmit();
              }}
              title="使用当前命盘开始排盘"
            >
              {calculating
                ? "✦ 研算中..."
                : kind === "nongli"
                  ? "立即查看"
                  : "✦ 开始排盘"}
            </ShadcnButton>
          </div>
        </div>
      ) : (
        <div className="section-title">
          <div>
            <span className="eyebrow">02 / SPATIO-TEMPORAL COORDINATES</span>
            <h2>起盘时空坐标</h2>
          </div>
          <div className="time-quick-actions">
            {chart && step === "result" && (
              <ShadcnButton unstyled
                type="button"
                className="coordinates-collapse-toggle-btn"
                aria-expanded={!coordinatesCollapsed}
                onClick={() => onSetCoordinatesCollapsed((c) => !c)}
                title={coordinatesCollapsed ? "展开起盘时空坐标" : "收起起盘时空坐标"}
              >
                {coordinatesCollapsed ? "▼ 展开坐标" : "▲ 收起坐标"}
              </ShadcnButton>
            )}
            {mobileView === "workbench" && activeProfile && (
              <ShadcnButton unstyled
                type="button"
                className="coordinates-collapse-toggle-btn"
                onClick={() => onSetShowTimeEdit(false)}
                title="收起时间选择面板"
              >
                ▲ 收起时间
              </ShadcnButton>
            )}
            <ShadcnButton unstyled
              type="button"
              className="quick-now-btn"
              onClick={() => setFormToNow()}
              title="载入当前系统本地即时时间"
            >
              即时<span className="now-label-suffix"> (Now)</span>
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="quick-calc-top-btn primary"
              disabled={calculating}
              onClick={(e) => {
                const form = e.currentTarget.closest("form");
                if (form) form.requestSubmit();
              }}
              title={kind === "nongli" ? "免排盘直接查看万年历与节气" : "立即开始排盘"}
            >
              {calculating
                ? "✦ 研算中..."
                : kind === "nongli"
                  ? "立即查看"
                  : "✦ 开始排盘"}
            </ShadcnButton>
          </div>
        </div>
      )}

      {/* 收起状态下的时空摘要预览 */}
      {chart &&
        coordinatesCollapsed &&
        step === "result" &&
        (!activeProfile || mobileView !== "workbench") && (
          <div className="coordinates-collapsed-preview">
            <ShadcnButton unstyled
              type="button"
              className="coord-chip-info"
              style={{ background: "transparent", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }}
              onClick={() => onSetCoordinatesCollapsed(false)}
              title="点击展开时空坐标进行编辑"
            >
              <span className="coord-chip-time">
                {chart.params.date} {chart.params.time}
              </span>
              <span className="coord-chip-loc">
                经度 {chart.params.longitude}° · 纬度 {chart.params.latitude}°
              </span>
              <span className="coord-chip-action">（已收起 · 点击展开）</span>
            </ShadcnButton>
            <ShadcnButton unstyled
              type="submit"
              className="primary compact-recalc-btn calculate-btn"
              disabled={calculating}
              title="使用当前参数重新排盘"
            >
              {calculating ? "正在处理…" : "开始排盘"}
            </ShadcnButton>
          </div>
        )}

      <div
        className="temporal-coordinates-form-body"
        hidden={Boolean(
          (chart && coordinatesCollapsed && step === "result") ||
            (mobileView === "workbench" && activeProfile && !showTimeEdit),
        )}
        style={
          mobileView === "workbench" && activeProfile && !showTimeEdit
            ? { display: "none" }
            : undefined
        }
      >
        <label>
          命盘名称
          <ShadcnInput unstyled
            name="name"
            key={`name-${activeProfile.id}`}
            defaultValue={activeProfile.name}
            required
          />
        </label>
        <div className="form-grid">
          <div>
            <div className="label-text-flex">
              <label htmlFor="field-date">出生日期</label>
              <span className="label-actions-inline">
                <ShadcnButton unstyled
                  type="button"
                  className="label-action-btn"
                  onClick={() => {
                    const now = new Date();
                    const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                    const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:00`;
                    const form = document.querySelector(
                      ".input-card form, form",
                    ) as HTMLFormElement | null;
                    if (form) {
                      const dEl = form.elements.namedItem("date") as HTMLInputElement | null;
                      const tEl = form.elements.namedItem("time") as HTMLInputElement | null;
                      if (dEl) {
                        dEl.value = d;
                        dEl.dispatchEvent(new Event("change", { bubbles: true }));
                      }
                      if (tEl) {
                        tEl.value = t;
                        tEl.dispatchEvent(new Event("change", { bubbles: true }));
                      }
                    }
                  }}
                  title="一键设为系统当前时刻"
                >
                  当前时刻
                </ShadcnButton>
                <ShadcnButton unstyled
                  type="button"
                  className="label-action-btn"
                  onClick={onOpenWheelDatePicker}
                  title="呼出滚轮日期时间选择器"
                >
                  滚轮选时
                </ShadcnButton>
              </span>
            </div>
            <ShadcnInput unstyled
              id="field-date"
              type="text"
              name="date"
              pattern="-?[0-9]{4,5}-[0-9]{2}-[0-9]{2}"
              maxLength={12}
              placeholder="YYYY-MM-DD"
              title="历史日期按儒略历／格里历输入，公元前在年份前加负号，如 -0044-03-15"
              key={`date-${activeProfile.id}`}
              defaultValue={activeProfile.date}
              required
            />
          </div>
          <label>
            出生时间
            <ShadcnInput unstyled
              type="time"
              name="time"
              step="1"
              key={`time-${activeProfile.id}`}
              defaultValue={activeProfile.time}
              required
            />
          </label>

          {/* PC-Edition 生时微调步进器 (PlusMinusTime) */}
          <CivilTimeStepper label="生时" step={(timeStep === "1M" ? "1mo" : timeStep) as import("../../renderers/astroSettings/astroCivilStep").AstroCivilStep}
            onStepChange={value => onSetTimeStep(value === "1mo" ? "1M" : value)} onShift={onStepTime}
            stepOptions={["1m","4m","10m","1h","1d","1mo","1y"]}
            stepLabel="微调步长选择" backwardLabel="生时步退" forwardLabel="生时步进" />

          <label>
            时区
            <ShadcnNativeSelect unstyled
              name="zone"
              key={`zone-${activeProfile.id}`}
              defaultValue={activeProfile.zone}
            >
              {Array.from({ length: 27 }, (_, i) => i - 12).map((n) => {
                const v = `${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}:00`;
                return (
                  <option key={v} value={v}>
                    UTC {v}
                  </option>
                );
              })}
              {[
                "+05:30",
                "+05:45",
                "+06:30",
                "+09:30",
                "+10:30",
                "+12:45",
                "-03:30",
              ].map((v) => (
                <option key={v} value={v}>
                  UTC {v}
                </option>
              ))}
              {activeProfile.zone &&
                !Array.from({ length: 27 }, (_, i) => i - 12)
                  .map(
                    (n) =>
                      `${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}:00`
                  )
                  .concat([
                    "+05:30",
                    "+05:45",
                    "+06:30",
                    "+09:30",
                    "+10:30",
                    "+12:45",
                    "-03:30",
                  ])
                  .includes(activeProfile.zone) && (
                  <option value={activeProfile.zone}>
                    UTC {activeProfile.zone}
                  </option>
                )}
            </ShadcnNativeSelect>
          </label>
          <label>
            性别
            <ShadcnNativeSelect unstyled
              name="gender"
              key={`gender-${activeProfile.id}`}
              defaultValue={activeProfile.gender}
            >
              <option value="male">男</option>
              <option value="female">女</option>
            </ShadcnNativeSelect>
          </label>
          <div>
            <div className="label-text-flex">
              <label htmlFor="field-latitude">纬度</label>
              <ShadcnButton unstyled
                type="button"
                className="label-action-btn"
                onClick={onOpenWheelCityPicker}
                title="呼出国内省市区及全球城市检索"
              >
                城市选择
              </ShadcnButton>
            </div>
            <ShadcnInput unstyled
              id="field-latitude"
              type="number"
              name="latitude"
              key={`lat-${activeProfile.id}`}
              min="-90"
              max="90"
              step="any"
              defaultValue={activeProfile.latitude}
              required
            />
          </div>
          <label>
            经度
            <ShadcnInput unstyled
              type="number"
              name="longitude"
              key={`lon-${activeProfile.id}`}
              min="-180"
              max="180"
              step="any"
              defaultValue={activeProfile.longitude}
              required
            />
          </label>
          <ShadcnInput unstyled
            type="hidden"
            name="cityName"
            id="field-cityName"
            key={`cityName-${activeProfile.id}`}
            defaultValue={activeProfile.cityName || ""}
          />
          <ShadcnInput unstyled
            type="hidden"
            name="place"
            id="field-place"
            key={`place-${activeProfile.id}`}
            defaultValue={activeProfile.cityName || ""}
          />
        </div>
        <p className="help">
          北纬、东经为正；南纬、西经为负。请填写出生地或事发地地理坐标。
        </p>
        {ASTRO_RELATED_KINDS.has(kind) && (
          <details className="advanced-astrology-details">
            <summary>高级占星设置 (分宫制 · 黄道坐标系)</summary>
            <div className="form-grid">
              <label>
                分宫制
                <ShadcnNativeSelect unstyled name="hsys" defaultValue={1}>
                  {ASTRO_HOUSE_SYSTEMS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </ShadcnNativeSelect>
              </label>
              <label>
                黄道坐标系
                <ShadcnNativeSelect unstyled name="zodiacal" defaultValue="0">
                  <option value="0">回归黄道 (Tropical · 西洋主流)</option>
                  <option value="1">恒星黄道 (Sidereal · 吠陀/恒星派)</option>
                </ShadcnNativeSelect>
              </label>
            </div>
          </details>
        )}
        {/* 内嵌技法专研参数 (未排盘或处于输入模式时在此直接编辑，无需额外占用独立大面板) */}
        {(!chart || step === "input") && selectedModule.optionFields.some((field) => !field.hidden) && (
          <div className="embedded-options-section">
            <div className="embedded-options-header">
              <span>{selectedModule.label} · 专研参数</span>
            </div>
            <fieldset className="module-options compact">
              <div className="form-grid">
                {selectedModule.optionFields.filter((field) => !field.hidden).map((field) => (
                  <OptionInput
                    key={field.key}
                    field={field}
                    defaultValue={chart?.params.options?.[field.key]}
                  />
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {/* 已排盘且在结果页时，保持隐藏控件在表单中以供提交更新 */}
        {chart && step === "result" && selectedModule.optionFields.some((field) => !field.hidden) && (
          <div hidden style={{ display: "none" }}>
            {selectedModule.optionFields.filter((field) => !field.hidden).map((field) => (
              <OptionInput
                key={field.key}
                field={field}
                defaultValue={chart.params.options?.[field.key]}
              />
            ))}
          </div>
        )}

        {formError && (
          <p role="alert" className="danger">
            {formError}
          </p>
        )}

        <div className="form-submit-row">
          <ShadcnButton unstyled
            type="submit"
            className="primary wide calculate-btn"
            disabled={calculating}
          >
            {calculating ? "正在处理…" : "开始排盘"}
          </ShadcnButton>
        </div>
      </div>
    </section>
  );
}
