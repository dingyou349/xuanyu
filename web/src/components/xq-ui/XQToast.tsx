import { Button } from "@/components/ui/button";
/**
 * 承载原语：shadcn Toast（Base UI）。兼容层保留原有提示 API 与视觉。
 *
 * 视觉来自规范类 `.xy-toast*`（styles/v2/components.css，含移动端全宽规则），
 * 关闭按钮直接使用共用 `Button`（`aria-label="关闭提示"`），图标容器已 aria-hidden。
 */
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { Icon } from "../../design/icons";
import { Toast, ToastAction, ToastClose, ToastPortal, ToastProvider, ToastTitle, ToastViewport, useToastManager } from "../ui/toast";


export type XQToastTone = "info" | "success" | "warning" | "danger";

type ToastApi = (message: string, tone?: XQToastTone) => void;

const ToastContext = createContext<ToastApi | null>(null);

const TONE_ICON = {
  info: "info",
  success: "success",
  warning: "warning",
  danger: "error",
} as const;

export interface XQToastProviderProps {
  children: ReactNode;
  /** 自动消失延时（毫秒）。 */
  duration?: number;
}

/**
 * 全局轻提示。输出规范类 `.xy-toast*`（样式见 styles/v2/components.css），
 * 与已退役的 design/components/Toast 等价，是后者的直接替代。
 */
export function XQToastProvider({ children, duration = 3000 }: XQToastProviderProps) {
  return (
    <ToastProvider timeout={Math.max(1, duration)} limit={Number.MAX_SAFE_INTEGER}>
      <XQToastBridge>{children}</XQToastBridge>
    </ToastProvider>
  );
}

function XQToastBridge({ children }: { children: ReactNode }) {
  const { add, toasts } = useToastManager();
  const toast = useCallback<ToastApi>((message, tone = "info") => {
    add({ title: message, type: tone, priority: "low" });
  }, [add]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {toasts.length > 0 && (
        <ToastPortal className="xy-toast-stack" aria-live="polite" aria-atomic="false">
          <ToastViewport unstyled style={{ display: "contents" }}>
            {[...toasts].reverse().map((item) => {
              const tone = (item.type || "info") as XQToastTone;
              const ending = item.transitionStatus === "ending";
              return (
                <Toast unstyled key={item.id} toast={item} className={`xy-toast xy-toast-${tone}`} role={tone === "danger" ? "alert" : "status"} aria-hidden={ending} inert={ending}>
                  <span className="xy-toast-icon" aria-hidden="true"><Icon name={TONE_ICON[tone]} size={18} /></span>
                  <ToastTitle render={<span />} className="xy-toast-message" />
                  {item.actionProps && <ToastAction disabled={item.actionProps.disabled || ending} render={<Button type="button" variant="outline" size="sm" />} />}
                  <ToastClose aria-hidden={ending} render={<Button variant="ghost" size="icon-sm" aria-label={"关闭提示"} title={"关闭提示"} type="button"><Icon name={"close"} size={14} /></Button>} />
                </Toast>
              );
            })}
          </ToastViewport>
        </ToastPortal>
      )}
    </ToastContext.Provider>
  );
}

export function useXQToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useXQToast must be used inside XQToastProvider");
  return value;
}

/** 将现有的一次性操作反馈交给悬浮通知；脱离应用单独渲染时也能工作。 */
export function XQToastNotice({ message, tone = "info", onConsumed }: {
  message: string;
  tone?: XQToastTone;
  onConsumed: () => void;
}) {
  const provided = useContext(ToastContext);
  if (!provided) {
    return <XQToastProvider><ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} /></XQToastProvider>;
  }
  return <ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} />;
}

function ToastNoticeRelay({ message, tone, onConsumed }: {
  message: string;
  tone: XQToastTone;
  onConsumed: () => void;
}) {
  const toast = useXQToast();
  const consumed = useRef(onConsumed);
  const delivered = useRef("");
  consumed.current = onConsumed;
  useEffect(() => {
    if (!message) {
      delivered.current = "";
      return;
    }
    if (delivered.current === message) return;
    delivered.current = message;
    toast(message, tone);
    consumed.current();
  }, [message, tone, toast]);
  return null;
}
