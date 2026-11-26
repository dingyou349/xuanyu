import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useId } from "react";
import { XQSelect } from "../../components/xq-ui";
import { useBodyScrollLock } from "../../components/xq-ui/useBodyScrollLock";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../../components/ui/dialog";
import {
  ZHIRUN_LEAP_OPTIONS,
  GODS_PRESET_OPTIONS,
  JIGONG_MODE_OPTIONS,
  ANGAN_MODE_OPTIONS,
} from "../../platform/qimen/DunJiaCalc";

export interface QiMenCustomSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  zhirunLeapDays: number;
  setZhirunLeapDays: (v: number) => void;
  godsPreset: string;
  setGodsPreset: (v: string) => void;
  jiGongMode: string;
  setJiGongMode: (v: string) => void;
  anGanMode: string;
  setAnGanMode: (v: string) => void;
  showAnZhi: number;
  setShowAnZhi: (v: number) => void;
  fullNameTips: number;
  setFullNameTips: (v: number) => void;
}

export function QiMenCustomSettingsModal({
  isOpen,
  onClose,
  onConfirm,
  zhirunLeapDays,
  setZhirunLeapDays,
  godsPreset,
  setGodsPreset,
  jiGongMode,
  setJiGongMode,
  anGanMode,
  setAnGanMode,
  showAnZhi,
  setShowAnZhi,
  fullNameTips,
  setFullNameTips,
}: QiMenCustomSettingsModalProps) {
  const titleId = useId();
  useBodyScrollLock(isOpen);
  if (!isOpen) return null;

  return (
    <Dialog open onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogPortal>
        <div className="modal-backdrop glass-form-overlay qimen-settings-overlay">
          <DialogOverlay unstyled contained className="glass-form-backdrop" data-testid="qimen-settings-backdrop" />
          <DialogPopup className="card glass-form-dialog qimen-settings-modal" data-glassy-float aria-labelledby={titleId}>
            <div className="glass-form-scroll">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <strong id={titleId} className="qimen-settings-title">奇门·传本设置(手动自定义)</strong>
                <ShadcnButton unstyled
                  type="button"
                  onClick={onClose}
                  className="qimen-settings-close"
                  aria-label="关闭传本设置"
                >
                  ✕
                </ShadcnButton>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <XQSelect
                  label="置闰天数 (超神接气置闰法)"
                  value={zhirunLeapDays}
                  onChange={(val) => setZhirunLeapDays(Number(val))}
                  options={ZHIRUN_LEAP_OPTIONS}
                />

                <XQSelect
                  label="八神取神 (两遁转盘)"
                  value={godsPreset}
                  onChange={(val) => setGodsPreset(String(val))}
                  options={GODS_PRESET_OPTIONS}
                />

                <XQSelect
                  label="中宫寄宫"
                  value={jiGongMode}
                  onChange={(val) => setJiGongMode(String(val))}
                  options={JIGONG_MODE_OPTIONS}
                />

                <XQSelect
                  label="暗干五法"
                  value={anGanMode}
                  onChange={(val) => setAnGanMode(String(val))}
                  options={ANGAN_MODE_OPTIONS}
                />

                <XQSelect
                  label="暗支 (随暗干)"
                  value={showAnZhi}
                  onChange={(val) => setShowAnZhi(Number(val))}
                  options={[
                    { value: 0, label: "不显示" },
                    { value: 1, label: "显示" },
                  ]}
                />

                <XQSelect
                  label="词条标题全名"
                  value={fullNameTips}
                  onChange={(val) => setFullNameTips(Number(val))}
                  options={[
                    { value: 0, label: "简称(默认)" },
                    { value: 1, label: "带星/门/神全名" },
                  ]}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
                <ShadcnButton unstyled
                  type="button"
                  onClick={() => {
                    onClose();
                    onConfirm();
                  }}
                  className="qimen-settings-confirm"
                >
                  完成
                </ShadcnButton>
              </div>
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
