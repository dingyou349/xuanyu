import { Button } from "@/components/ui/button";
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { Icon } from "../../design/icons";
import { Toast, ToastAction, ToastClose, ToastPortal, ToastProvider, ToastTitle, ToastViewport, useToastManager } from "../ui/toast";

export type AppToastTone = "info" | "success" | "warning" | "danger";

type ToastApi = (message: string, tone?: AppToastTone) => void;

const ToastContext = createContext<ToastApi | null>(null);

const TONE_ICON = {
  info: "info",
  success: "success",
  warning: "warning",
  danger: "error",
} as const;

export interface AppToastProviderProps {
  children: ReactNode;
  duration?: number;
}

export function AppToastProvider({ children, duration = 3000 }: AppToastProviderProps) {
  return (
    <ToastProvider timeout={Math.max(1, duration)} limit={Number.MAX_SAFE_INTEGER}>
      <AppToastBridge>{children}</AppToastBridge>
    </ToastProvider>
  );
}

function AppToastBridge({ children }: { children: ReactNode }) {
  const { add, toasts } = useToastManager();
  const toast = useCallback<ToastApi>(
    (message, tone = "info") => {
      add({ title: message, type: tone, priority: "low" });
    },
    [add],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {toasts.length > 0 && (
        <ToastPortal className="xy-toast-stack" aria-live="polite" aria-atomic="false">
          <ToastViewport unstyled style={{ display: "contents" }}>
            {toasts.toReversed().map((item) => {
              const tone = (item.type || "info") as AppToastTone;
              const ending = item.transitionStatus === "ending";
              return (
                <Toast
                  unstyled
                  key={item.id}
                  toast={item}
                  className={`xy-toast xy-toast-${tone}`}
                  role={tone === "danger" ? "alert" : "status"}
                  aria-hidden={ending}
                  inert={ending}
                >
                  <span className="xy-toast-icon" aria-hidden="true">
                    <Icon name={TONE_ICON[tone]} size={18} />
                  </span>
                  <ToastTitle render={<span />} className="xy-toast-message" />
                  {item.actionProps && (
                    <ToastAction
                      disabled={item.actionProps.disabled || ending}
                      render={<Button type="button" variant="outline" size="sm" />}
                    />
                  )}
                  <ToastClose
                    aria-hidden={ending}
                    render={
                      <Button variant="ghost" size="icon-sm" aria-label="关闭提示" title="关闭提示" type="button">
                        <Icon name="close" size={14} />
                      </Button>
                    }
                  />
                </Toast>
              );
            })}
          </ToastViewport>
        </ToastPortal>
      )}
    </ToastContext.Provider>
  );
}

export function useAppToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useAppToast must be used inside AppToastProvider");
  return value;
}

export function ToastNotice({
  message,
  tone = "info",
  onConsumed,
}: {
  message: string;
  tone?: AppToastTone;
  onConsumed: () => void;
}) {
  const provided = useContext(ToastContext);
  if (!provided) {
    return (
      <AppToastProvider>
        <ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} />
      </AppToastProvider>
    );
  }
  return <ToastNoticeRelay message={message} tone={tone} onConsumed={onConsumed} />;
}

function ToastNoticeRelay({
  message,
  tone,
  onConsumed,
}: {
  message: string;
  tone: AppToastTone;
  onConsumed: () => void;
}) {
  const toast = useAppToast();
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
