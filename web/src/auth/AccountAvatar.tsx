import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, getSession, isSessionCurrent, type AccountAvatarData, type AccountAvatarUpdate } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { Avatar } from "../components/ui/avatar";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Icon } from "../design/icons";
import { reloadAccountAvatar, saveAccountAvatar, useAccountAvatar } from "./accountAvatarStore";
import { avatarFileAccept, encodeAccountAvatar } from "./encodeAccountAvatar";
import { oauthProviders } from "./oauthProviders";

type AvatarProps = {
  userId?: string | null;
  name?: string | null;
  className?: string;
  fallback?: ReactNode;
};

function avatarFallback(name?: string | null) {
  const initial = Array.from(name?.trim() ?? "")[0];
  return initial || <Icon name="user" className="size-1/2" />;
}

export function AccountAvatar({ userId, name, className, fallback }: AvatarProps) {
  const { state } = useAccountAvatar(userId);
  return <Avatar src={state.avatar?.url} fallback={fallback ?? avatarFallback(name)} className={className} />;
}

const sourceLabel: Record<AccountAvatarData["source"], string> = {
  default: "默认头像",
  custom: "自定义头像",
  github: oauthProviders.github.name,
  google: oauthProviders.google.name,
  discord: oauthProviders.discord.name,
  qq: oauthProviders.qq.name,
  linuxdo: oauthProviders.linuxdo.name,
};

export function AccountAvatarControl({ userId, name, disabled }: { userId: string; name: string; disabled: boolean }) {
  const { generation, state } = useAccountAvatar(userId);
  return <AvatarEditorControl key={`${userId}:${generation}`} userId={userId} name={name} generation={generation}
    state={state} disabled={disabled || getSession()?.user.id !== userId} />;
}

function AvatarEditorControl({ userId, name, generation, state, disabled }: {
  userId: string;
  name: string;
  generation: number;
  state: ReturnType<typeof useAccountAvatar>["state"];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    if (wasOpen.current && !open) trigger.current?.focus();
    wasOpen.current = open;
  }, [open]);

  const fallback = avatarFallback(name);
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="ghost"
        size="icon"
        className="relative h-auto w-auto border-0 p-0"
        aria-label="更改头像"
        aria-haspopup="dialog"
        title="更改头像"
        disabled={disabled}
        onClick={() => { setSaved(false); setOpen(true); }}
      >
        <Avatar className="xy-profile-avatar" src={state.avatar?.url} fallback={fallback} />
        <span aria-hidden="true" className="pointer-events-none absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border border-xy-border-strong bg-xy-surface-raised text-xy-accent">
          <Icon name="edit" className="size-3" />
        </span>
      </Button>
      <span role="status" className="sr-only">{saved ? "头像已更新" : ""}</span>
      {open && <AvatarEditor
        userId={userId}
        generation={generation}
        fallback={fallback}
        state={state}
        disabled={disabled}
        onClose={() => setOpen(false)}
        onSaved={() => { setSaved(true); setOpen(false); }}
      />}
    </>
  );
}

function AvatarEditor({ userId, generation, fallback, state, disabled, onClose, onSaved }: {
  userId: string;
  generation: number;
  fallback: ReactNode;
  state: ReturnType<typeof useAccountAvatar>["state"];
  disabled: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const titleId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const selection = useRef<AbortController | null>(null);
  const [draft, setDraft] = useState<AccountAvatarUpdate | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const { avatar, error, loading, saving } = state;
  const canEdit = Boolean(avatar) && !loading && !saving && !disabled;
  const previewSource = (draft?.source === "provider" ? avatar?.provider : draft?.source) ?? avatar?.source ?? "default";
  const previewUrl = draft?.source === "custom" ? draft.image : previewSource === avatar?.source ? avatar?.url : null;
  const canSave = canEdit && !decoding && Boolean(draft && (draft.source !== "provider" || avatar?.provider));

  useLayoutEffect(() => () => { selection.current?.abort(); }, []);

  async function chooseImage(file: File) {
    selection.current?.abort();
    const controller = new AbortController();
    selection.current = controller;
    setEditorError(null);
    setDecoding(true);
    try {
      const image = await encodeAccountAvatar(file, controller.signal);
      if (!controller.signal.aborted && isSessionCurrent(generation)) setDraft({ source: "custom", image });
    } catch (error) {
      if (!controller.signal.aborted && isSessionCurrent(generation))
        setEditorError(error instanceof Error ? error.message : "无法读取这张图片，请重试。");
    } finally {
      if (!controller.signal.aborted && isSessionCurrent(generation)) {
        selection.current = null;
        setDecoding(false);
      }
    }
  }

  function chooseSource(source: "default" | "provider") {
    selection.current?.abort();
    selection.current = null;
    setDecoding(false);
    setEditorError(null);
    setDraft(source === "provider" && avatar?.provider === avatar?.source ? null : { source });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canSave) return;
    setEditorError(null);
    try {
      if (await saveAccountAvatar(userId, generation, draft) && isSessionCurrent(generation)) onSaved();
    } catch (error) {
      if (isSessionCurrent(generation)) setEditorError(error instanceof ApiError && error.status === 409 && draft.source === "provider"
        ? "没有可用的授权头像，请重新选择。"
        : "头像保存失败，请重试。");
    }
  }

  function close() {
    if (!saving) onClose();
  }

  return (
    <GlassFormDialog titleId={titleId} className="auth-modal" onClose={close}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" disabled={saving} onClick={close} aria-label="关闭更改头像">
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>更改头像</h2>
      <div className="my-4 flex items-center gap-3">
        <Avatar src={previewUrl} fallback={fallback} className="size-16 border border-xy-border text-xl" />
        <div className="min-w-0 text-sm">
          {(!loading || avatar) && <p role="status">
            {draft?.source === "provider" && !previewUrl && avatar?.provider
              ? `保存后显示 ${sourceLabel[avatar.provider]} 头像。`
              : `${draft ? "预览" : "当前头像"} · ${sourceLabel[previewSource]}`}
          </p>}
          {loading && <p role="status" className="help">正在读取头像…</p>}
        </div>
      </div>
      <form className="grid gap-3" aria-busy={saving} onSubmit={submit}>
        <div className="flex flex-wrap items-center gap-2">
          <Input ref={fileInput} type="file" accept={avatarFileAccept} hidden className="hidden"
            aria-label="头像图片" disabled={!canEdit} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file && canEdit) void chooseImage(file);
            }} />
          <Button type="button" variant="outline" size="sm" disabled={!canEdit} onClick={() => fileInput.current?.click()}>
            <Icon name="image" data-icon="inline-start" />选择图片
          </Button>
          <Button type="button" variant="outline" size="field" className="px-3" aria-pressed={previewSource === "default"}
            disabled={!canEdit} onClick={() => chooseSource("default")}>使用默认头像</Button>
          {avatar?.provider && (
            <Button type="button" variant="outline" size="field" className="px-3" aria-pressed={previewSource === avatar.provider}
              disabled={!canEdit} onClick={() => chooseSource("provider")}>恢复 {sourceLabel[avatar.provider]} 头像</Button>
          )}
        </div>
        <p className="help">支持 JPEG、PNG、WebP，最大 12 MB。</p>
        {decoding && <p role="status" className="help">正在读取图片…</p>}
        {error && <p role="alert" className="danger">
          {error === "unavailable" ? "当前服务暂不支持编辑头像。" : "暂时无法读取头像，请重试。"}
        </p>}
        {error && <Button type="button" variant="outline" size="sm" disabled={saving || disabled}
          onClick={reloadAccountAvatar}>重新读取</Button>}
        {editorError && <p role="alert" className="danger">{editorError}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={saving} onClick={close}>取消</Button>
          <Button type="submit" disabled={!canSave} loading={saving}>{saving ? "正在保存…" : "保存头像"}</Button>
        </div>
      </form>
    </GlassFormDialog>
  );
}
