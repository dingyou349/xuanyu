import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { NativeSelect } from "../../components/ui/native-select";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { rareSafeText } from "../../platform/rareChars";
import {
  CLAIM_KINDS,
  EVENT_SELECT_OPTIONS,
  listVerifyTechniqueOptions,
  SAMPLE_PRESETS,
  suggestTechniqueForCategory,
  VERDICT_TONE,
  claimVerdict,
  claimVerdictText,
  type VerifyClaimKindOption,
} from "../../verify/claimDraft";
import type { VerifyClaimEntry } from "../../verify/verifyStore";
import type { DianjiNoteEntry } from "../dianjiNotesStore";
import type { NoteStudyController } from "./useNoteStudy";

export interface NoteClaimDraft {
  kind: VerifyClaimKindOption["value"];
  technique: string;
  contains: string;
  eventType: string;
  sample: string;
}

export function ClaimList({
  claims,
  onOpen,
  showChapter = false,
  label,
}: {
  claims: readonly VerifyClaimEntry[];
  onOpen: (claimId: string) => void;
  showChapter?: boolean;
  label: string;
}) {
  if (!claims.length) return null;
  return (
    <ul className="xy-dj-claims" aria-label={label}>
      {claims.map((c) => {
        const v = claimVerdict(c);
        const tone = v === "none" || v === "partial" ? "muted" : VERDICT_TONE[v] || "muted";
        return (
          <li key={c.id}>
            <button
              type="button"
              className="xy-dj-claims-btn"
              onClick={() => onOpen(c.id)}
              title="在「验证」页打开这一条断语"
            >
              <span className={`xy-dj-claims-v is-${tone}`}>{claimVerdictText(c)}</span>
              <span className="xy-dj-claims-q xuanyu-script-keep">
                {rareSafeText(c.quote ? `「${c.quote}」` : c.title)}
              </span>
              {showChapter && c.source?.sourceChapterTitle && (
                <span className="xy-dj-claims-ch xuanyu-script-keep">{c.source.sourceChapterTitle}</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export interface NoteClaimFormProps {
  note: DianjiNoteEntry;
  study: NoteStudyController;
  where?: string;
  draft?: NoteClaimDraft | null;
  onDraft?: (draft: NoteClaimDraft) => void;
  onClose: (leftPage: boolean) => void;
  onAskSplit: () => void;
}

export function NoteClaimForm({
  note,
  study,
  where,
  draft = null,
  onDraft,
  onClose,
  onAskSplit,
}: NoteClaimFormProps) {
  const techOptions = useMemo(() => listVerifyTechniqueOptions(), []);
  const defaultTech = useMemo(() => {
    const suggested = suggestTechniqueForCategory(study.category);
    return techOptions.some((o) => o.value === suggested) ? suggested : "bazi";
  }, [study.category, techOptions]);

  const [kind, setKind] = useState<VerifyClaimKindOption["value"]>(draft?.kind || CLAIM_KINDS[0].value);
  const [technique, setTechnique] = useState<string>(draft?.technique || defaultTech);
  const [contains, setContains] = useState<string>(draft?.contains || "");
  const [eventType, setEventType] = useState<string>(draft?.eventType || "");
  const [sample, setSample] = useState<string>(draft?.sample || SAMPLE_PRESETS[0].key);

  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;
  useEffect(() => {
    onDraftRef.current?.({ kind, technique, contains, eventType, sample });
  }, [kind, technique, contains, eventType, sample]);

  const kindInfo = CLAIM_KINDS.find((k) => k.value === kind) || CLAIM_KINDS[0];
  const others = study.chapterClaims(note);
  const exact = note.anchor?.exact || "";

  const handleSubmit = (openAfter: boolean) => {
    const res = study.claimNote(note, kind, openAfter, {
      technique,
      contains,
      eventType,
      sample,
    });
    if (res.ok) {
      onClose(Boolean(openAfter || res.existed));
    }
  };

  return (
    <section
      className="xy-dj-study-box"
      id={`xy-dj-study-${note.id}`}
      aria-label="起一条断语"
      data-testid="dianji-note-claim-form"
    >
      <header className="xy-dj-study-head">
        <strong>起一条断语</strong>
        <Button size="xs" variant="ghost" onClick={() => onClose(false)} aria-label="收起起断语">
          收起
        </Button>
      </header>
      {where && <p className="xy-dj-study-crumb xuanyu-script-keep">{where}</p>}
      <p className="xy-dj-study-cite xuanyu-script-keep">「{rareSafeText(exact)}」</p>

      <div className="xy-dj-study-row">
        <span className="xy-dj-study-label">怎么问</span>
        <SegmentedControl<VerifyClaimKindOption["value"]>
          ariaLabel="断语检验类型"
          fullWidth
          value={kind}
          onValueChange={setKind}
          options={CLAIM_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        />
        <small className="xy-dj-study-sub">{kindInfo.hint}</small>
      </div>

      <div className="xy-dj-study-row">
        <span className="xy-dj-study-label">
          条件 <span className="xy-dj-study-sub">书上说的条件</span>
        </span>
        <NativeSelect
          size="sm"
          aria-label="条件看哪个技法的盘面"
          value={technique}
          onChange={(e) => setTechnique(e.target.value)}
        >
          {techOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </NativeSelect>
        <Input
          aria-label="条件：盘面里含的词"
          maxLength={120}
          value={contains}
          onChange={(e) => setContains(e.target.value)}
          placeholder="盘面里含的词，如：七杀"
          className="h-7 text-xs"
        />
        <small className="xy-dj-study-sub">多个词用空格隔开表示都要含；更细条件可到「验证」页调整</small>
      </div>

      <div className="xy-dj-study-row">
        <span className="xy-dj-study-label">
          结果 <span className="xy-dj-study-sub">书上说会怎样</span>
        </span>
        <NativeSelect
          size="sm"
          aria-label="结果：哪种生平事件"
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
        >
          <option value="">暂不指定（到验证页再选）</option>
          {EVENT_SELECT_OPTIONS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>

      <div className="xy-dj-study-row">
        <span className="xy-dj-study-label">
          样本 <span className="xy-dj-study-sub">在哪些人里看</span>
        </span>
        <NativeSelect
          size="sm"
          aria-label="样本：在哪些人里看"
          value={sample}
          onChange={(e) => setSample(e.target.value)}
        >
          {SAMPLE_PRESETS.map((preset) => (
            <option key={preset.key} value={preset.key}>
              {preset.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <p className="xy-dj-side-hint">
        条件和结果由你自行设定，留空也能先保存。拿不准时可以先{" "}
        <button type="button" className="xy-dj-link-btn" data-study="split" onClick={onAskSplit}>
          <Sparkles className="mr-0.5 inline size-3" /> 问 AI 帮我拆
        </button>
        ，当前填写的内容会为你保留。
      </p>

      <div className="xy-dj-study-acts">
        <Button size="xs" onClick={() => handleSubmit(true)}>
          存成断语，去「验证」页 <ArrowUpRight className="size-3" />
        </Button>
        <Button size="xs" variant="outline" onClick={() => handleSubmit(false)}>
          先存着
        </Button>
      </div>

      {others.length > 0 && (
        <div className="xy-dj-study-others">
          <h5 className="xy-dj-study-others-h">这一卷已有的断语 · {others.length}</h5>
          <ClaimList claims={others} onOpen={study.openClaim} label="这一卷已有的断语" />
        </div>
      )}
    </section>
  );
}
