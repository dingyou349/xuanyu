import { useId, useState, type FormEvent } from "react";
import { ApiError } from "../api";
import { updateAccountDisplayName } from "./accountSessionsApi";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Icon } from "../design/icons";
import { emailAuthFailure } from "./useEmailAuth";

const MAX_DISPLAY_NAME_RUNES = 40;

function runeLength(value: string): number {
  return Array.from(value).length;
}

function hasControlChars(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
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
  const [value, setValue] = useState(currentName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;
  const trimmed = value.trim();
  const count = runeLength(trimmed);
  const formBusy = Boolean(disabled) || busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    if (count < 1 || count > MAX_DISPLAY_NAME_RUNES) {
      setError(`昵称长度需在 1 至 ${MAX_DISPLAY_NAME_RUNES} 个字符之间。`);
      return;
    }
    if (hasControlChars(trimmed)) {
      setError("昵称不能包含控制字符。");
      return;
    }
    if (trimmed === currentName.trim()) {
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await updateAccountDisplayName(trimmed);
      onCompleted(updated.displayName || trimmed);
    } catch (failure) {
      if (failure instanceof ApiError && failure.message) {
        setError(failure.message);
      } else {
        setError(emailAuthFailure(failure));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={titleId} onClose={() => { if (!busy) onClose(); }}>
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
      <form className="grid gap-3" onSubmit={(event) => void submit(event)} aria-busy={formBusy}>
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
            value={value}
            autoFocus
            autoComplete="nickname"
            enterKeyHint="done"
            placeholder="请输入显示昵称"
            maxLength={80}
            required
            disabled={formBusy}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError("");
            }}
          />
        </Label>
        {error && (
          <p id={errorId} className="danger" role="alert">
            {error}
          </p>
        )}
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
