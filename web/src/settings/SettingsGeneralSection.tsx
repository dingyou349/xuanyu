import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell, Info, Keyboard, RotateCcw, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  useDefaultStudioViewMode,
  useProTableDensity,
  type StudioTableDensity,
  type StudioViewMode,
} from "../hooks/useStudioPreferences";
import {
  currentScriptMode,
  SCRIPT_APPLIED_EVENT,
  setScriptMode,
  type ScriptMode,
} from "../locale/scriptMode.js";
import { TaskDesktopSettings } from "../ai/TaskDesktopSettings";
import { scheduledOwner } from "../ai/scheduledOwner";
import { readAutoResumePref, saveAutoResumePref } from "../ai/hub/hubSlashCommands";
import type { Session } from "../types";
import { AI_AUTO_RESUME_EVENT, requestOpenAboutModal } from "./settingsEvents";
import { SettingsUpdateCard } from "./SettingsUpdateCard";

const VIEW_MODE_ITEMS: readonly { value: StudioViewMode; label: string }[] = [
  { value: "plain", label: "简明解读" },
  { value: "pro", label: "专业研盘" },
];

const TABLE_DENSITY_ITEMS: readonly { value: StudioTableDensity; label: string }[] = [
  { value: "compact", label: "舒朗" },
  { value: "dense", label: "紧凑" },
];

const SCRIPT_ITEMS: readonly { value: ScriptMode; label: string }[] = [
  { value: "hans", label: "简体" },
  { value: "hant", label: "繁體" },
  { value: "en", label: "English" },
];

function subscribeScriptMode(onChange: () => void) {
  window.addEventListener(SCRIPT_APPLIED_EVENT, onChange);
  return () => window.removeEventListener(SCRIPT_APPLIED_EVENT, onChange);
}

export interface SettingsGeneralSectionProps {
  session?: Session | null;
  appVersion?: string;
  onOpenAbout?: () => void;
  onOpenLegal?: () => void;
  onClose?: () => void;
}

export function SettingsGeneralSection({
  session = null,
  appVersion,
  onOpenAbout,
  onOpenLegal,
  onClose,
}: SettingsGeneralSectionProps) {
  const { defaultViewMode, setDefaultViewMode, overrideCount, resetOverrides } = useDefaultStudioViewMode();
  const [tableDensity, setTableDensity] = useProTableDensity();
  const scriptMode = useSyncExternalStore(subscribeScriptMode, currentScriptMode, () => "hans" as const);
  const [scriptBusy, setScriptBusy] = useState(false);
  const [scriptNotice, setScriptNotice] = useState("");
  const owner = session?.user?.id || "";
  const [autoResume, setAutoResume] = useState(() => readAutoResumePref(owner).enabled);
  const [resumeError, setResumeError] = useState("");

  const handleChangeScript = async (next: ScriptMode) => {
    if (scriptBusy || next === scriptMode) return;
    setScriptBusy(true);
    setScriptNotice("");
    try {
      const result = await setScriptMode(next);
      if (result.mode !== next) setScriptNotice("语言暂未切换，请稍后重试");
      else if (!result.persisted) setScriptNotice("本次已切换，偏好未能保存");
    } finally {
      setScriptBusy(false);
    }
  };

  useEffect(() => {
    const sync = () => setAutoResume(readAutoResumePref(owner).enabled);
    sync();
    window.addEventListener(AI_AUTO_RESUME_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AI_AUTO_RESUME_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [owner]);

  const handleToggleAutoResume = (enabled: boolean) => {
    const prev = readAutoResumePref(owner);
    const saved = saveAutoResumePref(owner, { ...prev, enabled });
    if (!saved.ok) {
      setResumeError(saved.error);
      return;
    }
    setResumeError("");
    setAutoResume(enabled);
  };

  const handleOpenShortcuts = () => {
    onClose?.();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xuanyu:open-shortcuts", { cancelable: true }));
    }
  };

  const handleAbout = () => {
    onClose?.();
    if (onOpenAbout) onOpenAbout();
    else requestOpenAboutModal("about");
  };

  const handleLegal = () => {
    onClose?.();
    if (onOpenLegal) onOpenLegal();
    else requestOpenAboutModal("legal");
  };

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">通用</h3>
        <p className="xy-cgpt-settings-section-desc">
          界面语言、默认读盘体验、系统提醒与软件信息，改动即时保存。
        </p>
      </header>

      <SettingsUpdateCard appVersion={appVersion} />

      <div className="xy-cgpt-row-list">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">界面语言</span>
            <p className="xy-cgpt-row-hint">在简体中文、繁體中文与 English 之间切换全站界面文字</p>
            {scriptNotice ? (
              <p className="mt-1 text-xs text-xy-warning" role="status">
                {scriptNotice}
              </p>
            ) : null}
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group xuanyu-script-keep" role="group" aria-label="界面语言">
              {SCRIPT_ITEMS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  disabled={scriptBusy}
                  className={`xy-cgpt-seg-btn${scriptMode === opt.value ? " is-active" : ""}`}
                  aria-pressed={scriptMode === opt.value}
                  onClick={() => void handleChangeScript(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row" data-testid="studio-identity-preference">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">
              <span>默认读盘模式</span>
              {overrideCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={resetOverrides}
                  title="让所有技法板块恢复跟随默认读盘模式"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  <span>重置 {overrideCount} 项独立偏好</span>
                </Button>
              ) : null}
            </span>
            <p className="xy-cgpt-row-hint">未单独切换过的盘面将自动继承这一视角</p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="全站默认读盘模式">
              {VIEW_MODE_ITEMS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${defaultViewMode === opt.value ? " is-active" : ""}`}
                  aria-pressed={defaultViewMode === opt.value}
                  onClick={() => setDefaultViewMode(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">专业数据表密度</span>
            <p className="xy-cgpt-row-hint">控制专业研盘模式下的星体表、相位表与格局表行高</p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="专业数据表密度">
              {TABLE_DENSITY_ITEMS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${tableDensity === opt.value ? " is-active" : ""}`}
                  aria-pressed={tableDensity === opt.value}
                  onClick={() => setTableDensity(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row xy-cgpt-row-switch">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">打开问策时自动继续上次对话</span>
            <p className="xy-cgpt-row-hint">开启后再次打开应用会自动载入你最近一次未归档的问策会话</p>
            {resumeError ? (
              <p className="mt-1 text-xs text-xy-danger" role="alert">
                {resumeError}
              </p>
            ) : null}
          </div>
          <div className="xy-cgpt-row-control">
            <Switch
              aria-label="打开问策时自动继续上次对话"
              checked={autoResume}
              onCheckedChange={(checked) => handleToggleAutoResume(Boolean(checked))}
            />
          </div>
        </div>

        <div className="xy-cgpt-row xy-cgpt-row-stack">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">
              <Bell className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>系统桌面通知</span>
            </span>
          </div>
          <TaskDesktopSettings owner={scheduledOwner(session)} />
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">键盘快捷键</span>
            <p className="xy-cgpt-row-hint">查看快速搜索、新建对话与翻页快捷键</p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={handleOpenShortcuts}>
              <Keyboard className="size-3.5" aria-hidden="true" />
              <span>查看快捷键</span>
            </Button>
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">
              <Info className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>关于玄语与法律隐私</span>
            </span>
            <p className="xy-cgpt-row-hint">
              {appVersion ? `当前版本 ${appVersion} · ` : ""}开源致谢、免责说明与用户隐私条款
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={handleAbout}>
              <span>开源与介绍</span>
            </Button>
            <Button type="button" variant="outline" size="xs" onClick={handleLegal}>
              <Scale className="size-3.5" aria-hidden="true" />
              <span>隐私与条款</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
