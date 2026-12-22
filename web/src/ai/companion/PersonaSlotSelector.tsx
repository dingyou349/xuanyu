import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Plus, Sparkles, Trash2, UserRoundCog, X } from "lucide-react";
import { readVisualViewportBounds, subscribeVisualViewport } from "@/components/shared/floatingPosition";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  applyActivePersona,
  BUILTIN_PERSONA_PRESETS,
  clearActivePersona,
  deletePersonaSlot,
  fetchPersonas,
  loadActivePersonaMeta,
  savePersonaSlot,
  type PersonaPreset,
  type PersonaSlot,
} from "./companionApi";
import "./companion.css";

interface PersonaSlotSelectorProps {
  onStatusChange?: (message: string) => void;
}

export function PersonaSlotSelector({ onStatusChange }: PersonaSlotSelectorProps) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties | undefined>(undefined);
  const [presets, setPresets] = useState<PersonaPreset[]>(BUILTIN_PERSONA_PRESETS);
  const [slots, setSlots] = useState<PersonaSlot[]>([]);
  const [maxSlots, setMaxSlots] = useState(1);
  const [activeTier, setActiveTier] = useState("free");
  const [activeMeta, setActiveMeta] = useState<{ id: string; name: string } | null>(() => loadActivePersonaMeta());
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [schoolTag, setSchoolTag] = useState("");
  const [prompt, setPrompt] = useState("");
  const [errorText, setErrorText] = useState("");
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    if (!open || typeof window === "undefined") {
      setPanelStyle(undefined);
      return;
    }
    const update = () => {
      const vp = readVisualViewportBounds();
      if (vp.width < 768 || !triggerRef.current) {
        setPanelStyle(undefined);
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      const panelW = Math.min(vp.width - 24, 368);
      const clampedLeft = Math.max(vp.left + 12, Math.min(rect.left, vp.right - panelW - 12));
      const bottomOffset = Math.max(12, vp.bottom - rect.top + 8);
      setPanelStyle({ left: `${clampedLeft}px`, bottom: `${bottomOffset}px` });
    };
    update();
    return subscribeVisualViewport(update, [triggerRef.current]);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchPersonas().then((data) => {
      if (!active) return;
      setPresets(data.presets);
      setSlots(data.slots);
      setMaxSlots(data.maxSlots);
      setActiveTier(data.activeTier);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const handleSelect = (id: string, label: string, systemPrompt: string) => {
    applyActivePersona(id, label, systemPrompt);
    setActiveMeta({ id, name: label });
    onStatusChange?.(`已切换导师人格「${label}」`);
    setOpen(false);
  };

  const handleReset = () => {
    clearActivePersona();
    setActiveMeta(null);
    onStatusChange?.("已恢复灵枢默认中性研判口径");
    setOpen(false);
  };

  const handleCreate = async () => {
    setErrorText("");
    const cleanName = name.trim();
    const cleanPrompt = prompt.trim();
    if (!cleanName || cleanPrompt.length < 4) {
      setErrorText("请填写人格名称和至少 4 个字的解盘口径说明");
      return;
    }
    setSaving(true);
    try {
      const saved = await savePersonaSlot({
        name: cleanName,
        schoolTag: schoolTag.trim() || "自定流派",
        systemPrompt: cleanPrompt,
        voiceSku: "voice-standard-clear",
        isActive: true,
      });
      setSlots((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      applyActivePersona(saved.id, saved.name, saved.systemPrompt);
      setActiveMeta({ id: saved.id, name: saved.name });
      setName("");
      setSchoolTag("");
      setPrompt("");
      setCreating(false);
      onStatusChange?.(`已保存并启用自定义导师人格「${saved.name}」`);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slot: PersonaSlot) => {
    await deletePersonaSlot(slot.id);
    setSlots((prev) => prev.filter((item) => item.id !== slot.id));
    if (activeMeta?.id === slot.id) {
      clearActivePersona();
      setActiveMeta(null);
    }
  };

  return (
    <div ref={triggerRef} className="xy-companion-popover">
      <Button
        type="button"
        variant={activeMeta ? "secondary" : "ghost"}
        size="xs"
        className="px-1.5 sm:px-2"
        aria-expanded={open}
        aria-label="选择 AI 导师人格"
        title="切换 AI 导师解盘风格与流派人格槽"
        onClick={() => setOpen((prev) => !prev)}
      >
        <UserRoundCog className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{activeMeta ? activeMeta.name : "导师人格"}</span>
      </Button>

      {open && (
        <div className="xy-companion-panel" style={panelStyle} role="dialog" aria-label="AI 导师人格槽">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-xy-text">
                <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
                <span>AI 导师人格</span>
              </div>
              <p className="text-[11px] text-xy-text-muted">
                自定义槽位 {slots.length}/{maxSlots}（{activeTier === "pro" ? "Pro" : activeTier === "plus" ? "Plus" : "基础"}）
              </p>
            </div>
            <div className="flex items-center gap-1">
              {activeMeta && (
                <Button type="button" variant="ghost" size="xs" onClick={handleReset}>
                  恢复默认
                </Button>
              )}
              <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭导师人格面板" onClick={() => setOpen(false)}>
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-xy-text-muted">精选官方人格预设</span>
            {presets.map((item) => {
              const selected = activeMeta?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="xy-companion-item"
                  data-active={selected ? "true" : "false"}
                  onClick={() => handleSelect(item.id, item.name, item.systemPrompt)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-xy-text">{item.name}</span>
                    <div className="flex items-center gap-1">
                      <Badge variant="default" size="xs">{item.schoolTag}</Badge>
                      {selected && <Check className="size-3.5 text-xy-accent" aria-hidden="true" />}
                    </div>
                  </div>
                  <span className="text-[11px] leading-relaxed text-xy-text-secondary">{item.summary}</span>
                </button>
              );
            })}
          </div>

          {slots.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-xy-text-muted">我的自定义导师槽</span>
              {slots.map((slot) => {
                const selected = activeMeta?.id === slot.id;
                return (
                  <div key={slot.id} className="xy-companion-item" data-active={selected ? "true" : "false"}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        onClick={() => handleSelect(slot.id, slot.name, slot.systemPrompt)}
                      >
                        <span className="truncate text-xs font-semibold text-xy-text">{slot.name}</span>
                        {slot.schoolTag && <Badge variant="default" size="xs">{slot.schoolTag}</Badge>}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`删除人格 ${slot.name}`}
                        onClick={() => void handleDelete(slot)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                    <p className="line-clamp-2 text-[11px] text-xy-text-secondary">{slot.systemPrompt}</p>
                  </div>
                );
              })}
            </div>
          )}

          {creating ? (
            <div className="flex flex-col gap-2 border-t border-xy-hairline pt-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="人格名称（如：盲派直断师兄）"
                maxLength={32}
              />
              <Input
                value={schoolTag}
                onChange={(e) => setSchoolTag(e.target.value)}
                placeholder="流派标签（可选，如：盲派做功 · 简洁直给）"
                maxLength={32}
              />
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="写下你希望灵枢遵循的解盘顺序、侧重古籍与语气风格…"
                rows={3}
              />
              {errorText && <p className="text-xs text-xy-danger">{errorText}</p>}
              <div className="flex items-center justify-end gap-1.5">
                <Button type="button" variant="ghost" size="xs" onClick={() => setCreating(false)}>
                  取消
                </Button>
                <Button type="button" variant="default" size="xs" disabled={saving} onClick={() => void handleCreate()}>
                  {saving ? "保存中…" : "保存并启用"}
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" size="xs" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span>新建自定义导师人格</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
