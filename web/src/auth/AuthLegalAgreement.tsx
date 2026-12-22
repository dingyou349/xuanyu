import { Check, ShieldCheck } from "lucide-react";
import { useId } from "react";
import { Button } from "../components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../components/ui/dialog";
import { TabNavigation } from "../components/ui/tab-navigation";
import { Icon } from "../design/icons";
import {
  AUTH_LEGAL_DOCS,
  AUTH_LEGAL_HIGHLIGHTS,
  type AuthLegalDocId,
} from "./authLegalContent";
import "./auth-surface.css";

export function AuthLegalCheckbox({
  checked,
  disabled,
  onChange,
  onOpenDoc,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  onOpenDoc: (doc: AuthLegalDocId) => void;
}) {
  const id = useId();
  return (
    <div className="xy-legal-agree">
      <label className="xy-legal-check-hit" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          className="xy-legal-check-input"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="xy-legal-check-box" aria-hidden="true">
          {checked && <Check className="size-3 stroke-[2.6]" />}
        </span>
        <span className="xy-legal-agree-text">我已阅读并同意</span>
      </label>
      <span className="xy-legal-agree-links">
        <button
          type="button"
          data-slot="legal-link"
          className="xy-legal-link"
          disabled={disabled}
          onClick={() => onOpenDoc("terms")}
        >
          《用户协议》
        </button>
        <span className="xy-legal-agree-sep">和</span>
        <button
          type="button"
          data-slot="legal-link"
          className="xy-legal-link"
          disabled={disabled}
          onClick={() => onOpenDoc("privacy")}
        >
          《隐私政策》
        </button>
      </span>
    </div>
  );
}

export function AuthLegalConfirmDialog({
  open,
  obscured = false,
  onAgree,
  onCancel,
  onOpenDoc,
}: {
  open: boolean;
  obscured?: boolean;
  onAgree: () => void;
  onCancel: () => void;
  onOpenDoc: (doc: AuthLegalDocId) => void;
}) {
  const titleId = useId();
  if (!open) return null;
  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !obscured) onCancel();
      }}
    >
      <DialogPortal>
        <DialogOverlay
          unstyled
          className="xy-overlay-backdrop xy-legal-confirm-backdrop"
          onClick={(event) => {
            event.stopPropagation();
            if (!obscured) onCancel();
          }}
        />
        <div className="modal-backdrop xy-legal-confirm-overlay">
          <DialogPopup className="xy-legal-confirm-card" aria-labelledby={titleId}>
            <div className="xy-legal-confirm-head">
              <span className="xy-legal-confirm-icon" aria-hidden="true">
                <ShieldCheck className="size-4" />
              </span>
              <DialogTitle id={titleId} render={<h3 className="xy-legal-confirm-title" />}>
                服务协议及隐私保护
              </DialogTitle>
            </div>
            <p className="xy-legal-confirm-lead">
              为了保障你的合法权益与账号安全，继续登录或注册玄语账号前，请你先阅读并同意
              <button type="button" data-slot="legal-link" className="xy-legal-link" onClick={() => onOpenDoc("terms")}>
                《用户协议》
              </button>
              和
              <button type="button" data-slot="legal-link" className="xy-legal-link" onClick={() => onOpenDoc("privacy")}>
                《隐私政策》
              </button>
              。
            </p>
            <ul className="xy-legal-confirm-points">
              {AUTH_LEGAL_HIGHLIGHTS.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}：</strong>
                  <span>{item.desc}</span>
                </li>
              ))}
            </ul>
            <div className="xy-legal-confirm-actions">
              <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>
                暂不同意
              </Button>
              <Button type="button" variant="default" className="flex-1" autoFocus onClick={onAgree}>
                同意并继续
              </Button>
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

export function AuthLegalReaderDialog({
  docId,
  onSelectDoc,
  onClose,
  onAgree,
}: {
  docId: AuthLegalDocId | null;
  onSelectDoc: (doc: AuthLegalDocId) => void;
  onClose: () => void;
  onAgree: () => void;
}) {
  const titleId = useId();
  const panelId = useId();
  if (!docId) return null;
  const doc = AUTH_LEGAL_DOCS[docId];

  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogPortal>
        <DialogOverlay
          unstyled
          className="xy-overlay-backdrop xy-legal-reader-backdrop"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        />
        <div className="modal-backdrop xy-legal-reader-overlay">
          <DialogPopup className="xy-legal-reader-card" aria-labelledby={titleId}>
            <header className="xy-legal-reader-head">
              <div className="min-w-0 flex-1">
                <span className="xy-legal-reader-eyebrow">玄语账号合规与隐私说明</span>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <DialogTitle id={titleId} render={<h3 className="xy-legal-reader-title" />}>
                    {doc.title}
                  </DialogTitle>
                  <span className="xy-legal-reader-date tabular-nums">更新于 {doc.updatedAt}</span>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="shrink-0 rounded-full text-xy-text-muted hover:text-xy-text"
                aria-label="关闭协议正文"
                onClick={onClose}
              >
                <Icon name="close" size={16} />
              </Button>
            </header>

            <div className="xy-legal-reader-tabs">
              <TabNavigation
                aria-label="协议文档切换"
                value={docId}
                onValueChange={onSelectDoc}
                items={[
                  { value: "terms", label: "用户协议", id: `${panelId}-terms`, controlsId: panelId },
                  { value: "privacy", label: "隐私政策", id: `${panelId}-privacy`, controlsId: panelId },
                ]}
              />
            </div>

            <div
              id={panelId}
              role="tabpanel"
              aria-labelledby={`${panelId}-${docId}`}
              className="xy-legal-reader-body"
            >
              <p className="xy-legal-reader-summary">{doc.summary}</p>
              {doc.sections.map((section) => (
                <section key={section.title} className="xy-legal-reader-section">
                  <h4>{section.title}</h4>
                  {section.paragraphs.map((text, idx) => (
                    <p key={idx}>{text}</p>
                  ))}
                  {section.bullets && (
                    <ul>
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <footer className="xy-legal-reader-foot">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                关闭
              </Button>
              <Button type="button" variant="default" size="sm" onClick={onAgree}>
                我已阅读并同意
              </Button>
            </footer>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

export function AuthLegalOverlays({
  consent,
}: {
  consent: {
    confirmOpen: boolean;
    readerDoc: AuthLegalDocId | null;
    confirmAndContinue: () => void;
    dismissConfirm: () => void;
    openReader: (doc: AuthLegalDocId) => void;
    closeReader: () => void;
    agreeFromReader: () => void;
  };
}) {
  return (
    <>
      <AuthLegalConfirmDialog
        open={consent.confirmOpen}
        obscured={consent.readerDoc !== null}
        onAgree={consent.confirmAndContinue}
        onCancel={consent.dismissConfirm}
        onOpenDoc={consent.openReader}
      />
      <AuthLegalReaderDialog
        docId={consent.readerDoc}
        onSelectDoc={consent.openReader}
        onClose={consent.closeReader}
        onAgree={consent.agreeFromReader}
      />
    </>
  );
}
