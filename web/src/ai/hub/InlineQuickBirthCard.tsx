import { useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildNatalEssenceTags, type NatalEssenceTag } from "../../companion/dailyRhythmEngine";
import {
  DEFAULT_PROFILES,
  isSampleProfile,
  saveProfile,
  setActiveProfileId,
  type UserProfile,
} from "../../profile/profileManager";
import { parseSmartProfileText } from "../../profile/profileSmartParse";

const DISMISSED_KEY = "xuanyu.quickBirth.dismissed.v1";

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export interface InlineQuickBirthCardProps {
  selfProfile: UserProfile | null;
  onOpenFullProfile?: () => void;
  onSelectPrompt?: (prompt: string) => void;
}

export function InlineQuickBirthCard({
  selfProfile,
  onOpenFullProfile,
  onSelectPrompt,
}: InlineQuickBirthCardProps) {
  const isSample = Boolean(!selfProfile || isSampleProfile(selfProfile));
  const [dismissed, setDismissed] = useState(readDismissed);
  const [rawText, setRawText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [justCreated, setJustCreated] = useState<{
    name: string;
    date: string;
    timeMissing: boolean;
    tags: NatalEssenceTag[];
  } | null>(null);

  const parsed = useMemo(() => parseSmartProfileText(rawText), [rawText]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!parsed.date) {
      setError("请至少写明出生年月日，例如：1996年5月12日 早上8点 杭州 女（时间不确定可先不写）");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const base = selfProfile ?? DEFAULT_PROFILES[0];
      const nextProfile: UserProfile = {
        ...base,
        id: base.id || "profile-self",
        name: parsed.name?.trim() || "我的本命盘",
        category: "自己",
        date: parsed.date,
        time: parsed.time || "12:00:00",
        gender: parsed.gender || base.gender || "female",
        cityName: parsed.cityName || base.cityName || "北京",
        longitude: parsed.longitude ?? base.longitude ?? 116.4074,
        latitude: parsed.latitude ?? base.latitude ?? 39.9042,
        zone: parsed.zone || base.zone || "+08:00",
        isDst: Boolean(parsed.isDst),
        isSample: false,
        updatedAt: Date.now(),
      };
      await saveProfile(nextProfile);
      setActiveProfileId(nextProfile.id);
      setJustCreated({
        name: nextProfile.name,
        date: nextProfile.date,
        timeMissing: !parsed.time,
        tags: buildNatalEssenceTags(nextProfile),
      });
      setRawText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存档案时遇到问题，请重试");
    } finally {
      setSaving(false);
    }
  };

  if (justCreated) {
    return (
      <section className="xy-quick-birth-card is-ready" aria-label="你的本命底色已生成">
        <div className="xy-quick-birth-head">
          <span className="xy-quick-birth-title">
            <CheckCircle2 className="size-4 text-xy-accent" aria-hidden="true" />
            <span>已为你立好专属盘面（{justCreated.date}）</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            aria-label="收起本命底色卡片"
            onClick={() => setJustCreated(null)}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="xy-quick-birth-tags">
          {justCreated.tags.map((tag) => (
            <div key={tag.label} className="xy-quick-birth-tag">
              <strong>{tag.label}</strong>
              <span>{tag.detail}</span>
            </div>
          ))}
        </div>

        <div className="xy-quick-birth-foot">
          <span className="text-xs text-xy-text-muted">
            {justCreated.timeMissing
              ? "未填写具体时辰，先按午时推演；后续可随时在档案补全。"
              : "今日个人节律已同步切换为你的专属版本。"}
          </span>
          {onSelectPrompt && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              motionPreset="none"
              onClick={() => onSelectPrompt("用大白话聊聊我刚才立好的这张盘，我最突出的天赋和今年最值得抓住的机会是什么？")}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>立刻听灵枢讲讲我</span>
            </Button>
          )}
        </div>
      </section>
    );
  }

  if (!isSample || dismissed) return null;

  return (
    <section className="xy-quick-birth-card" aria-label="一句话快速立盘">
      <div className="xy-quick-birth-head">
        <div className="min-w-0">
          <span className="xy-quick-birth-title">
            <Sparkles className="size-3.5 text-xy-accent" aria-hidden="true" />
            <span>10 秒输入你的生辰，解锁专属今日节律</span>
          </span>
          <p className="xy-quick-birth-sub">
            目前为示例命盘；直接像聊天一样写一句话即可立盘，不知道具体出生时间也可以先看。
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          motionPreset="none"
          onClick={handleDismiss}
        >
          先逛逛
        </Button>
      </div>

      <form className="xy-quick-birth-form" onSubmit={(e) => void handleSubmit(e)}>
        <Input
          type="text"
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            if (error) setError("");
          }}
          placeholder="例如：1996年5月12日 早上8点 杭州 女"
          aria-label="一句话输入你的出生信息"
          className="xy-quick-birth-input"
        />
        <Button
          type="submit"
          variant="default"
          size="sm"
          motionPreset="none"
          disabled={saving || !rawText.trim()}
        >
          {saving ? "正在立盘…" : "生成我的底色"}
        </Button>
      </form>

      {parsed.matchedFields.length > 0 && (
        <div className="xy-quick-birth-preview" role="status">
          <span>已识别：</span>
          {parsed.date && <span className="xy-quick-birth-pill">{parsed.date}</span>}
          {parsed.time ? (
            <span className="xy-quick-birth-pill">{parsed.shichenNote || parsed.time.slice(0, 5)}</span>
          ) : (
            <span className="xy-quick-birth-pill">时间暂缓（按午时预览）</span>
          )}
          {parsed.cityName && <span className="xy-quick-birth-pill">{parsed.cityName}</span>}
          {parsed.gender && <span className="xy-quick-birth-pill">{parsed.gender === "female" ? "女" : "男"}</span>}
        </div>
      )}

      {error && (
        <p className="text-xs text-xy-danger" role="alert">
          {error}
        </p>
      )}

      {onOpenFullProfile && (
        <div className="xy-quick-birth-alt">
          <button
            type="button"
            className="xy-quick-birth-link"
            onClick={onOpenFullProfile}
          >
            想按农历或精确经纬度填写？点此打开完整表单
          </button>
        </div>
      )}
    </section>
  );
}
