import { useId, useRef, useState } from "react";
import { ApiError } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { displayNameFormSchema, MAX_DISPLAY_NAME_RUNES } from "../components/shared/form/schemas";
import { extractFormErrorMessage, focusFirstInvalidField, useAppForm } from "../components/shared/form/xuanyuForm";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Icon } from "../design/icons";
import { useUpdateDisplayNameMutation } from "./authQueries";
import { emailAuthFailure } from "./useEmailAuth";

function runeLength(value: string): number {
  return Array.from(value).length;
}

export function DisplayNameDialog({
  currentName,
  disabled,
  onClose,
  onCompleted,
}: {
  currentName: string;
  disabled?: boolean;
  onClose: () => void;
  onCompleted: (nextName: string) => void;
}) {
  const [serverError, setServerError] = useState("");
  const updateMutation = useUpdateDisplayNameMutation();
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;

  const form = useAppForm({
    defaultValues: { displayName: currentName },
    validators: {
      onSubmit: displayNameFormSchema,
    },
    onSubmitInvalid: () => {
      focusFirstInvalidField(formRef.current, ["displayName"]);
    },
    onSubmit: async ({ value }) => {
      const trimmed = value.displayName.trim();
      if (trimmed === currentName.trim()) {
        onClose();
        return;
      }
      setServerError("");
      try {
        const updated = await updateMutation.mutateAsync(trimmed);
        onCompleted(updated.displayName || trimmed);
      } catch (failure) {
        if (failure instanceof ApiError && failure.message) {
          setServerError(failure.message);
        } else {
          setServerError(emailAuthFailure(failure));
        }
      }
    },
  });

  const busy = updateMutation.isPending;
  const formBusy = Boolean(disabled) || busy;

  return (
    <GlassFormDialog
      className="auth-modal"
      titleId={titleId}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text"
        disabled={busy}
        onClick={onClose}
        aria-label="关闭修改昵称"
      >
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>修改显示昵称</h2>
      <p className="help mb-3">昵称会展示在个人中心与命盘归属信息中，不影响邮箱或第三方登录。</p>
      <form
        ref={formRef}
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!formBusy) void form.handleSubmit();
        }}
        aria-busy={formBusy}
      >
        <form.Field name="displayName">
          {(field) => {
            const count = runeLength(field.state.value.trim());
            const fieldErr = extractFormErrorMessage(field.state.meta.errors);
            const activeError = serverError || fieldErr;
            return (
              <>
                <Label className="grid gap-1.5">
                  <span className="flex items-center justify-between gap-2">
                    <span>显示昵称</span>
                    <span className="text-xs font-normal text-xy-text-muted tabular-nums">
                      {count} / {MAX_DISPLAY_NAME_RUNES}
                    </span>
                  </span>
                  <Input
                    name="displayName"
                    type="text"
                    value={field.state.value}
                    autoFocus
                    autoComplete="nickname"
                    enterKeyHint="done"
                    placeholder="请输入显示昵称"
                    maxLength={80}
                    required
                    disabled={formBusy}
                    aria-invalid={Boolean(activeError) || undefined}
                    aria-describedby={activeError ? errorId : undefined}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      if (serverError) setServerError("");
                    }}
                  />
                </Label>
                {activeError && (
                  <p id={errorId} className="danger" role="alert">
                    {activeError}
                  </p>
                )}
              </>
            );
          }}
        </form.Field>
        <div className="grid gap-2">
          <Button type="submit" className="w-full" disabled={formBusy}>
            {busy ? "正在保存…" : "保存昵称"}
          </Button>
          <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={onClose}>
            取消
          </Button>
        </div>
      </form>
    </GlassFormDialog>
  );
}
