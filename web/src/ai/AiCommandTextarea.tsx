import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Fragment, useRef, useState, useEffect, useId, useMemo, type RefObject } from 'react';
import { commandSuggestions, type CommandContext } from './commandSupport';
import {
  buildComposerMentionCandidates,
  findComposerMentionQuery,
  insertComposerMention,
  mentionToken,
  type ComposerMentionCandidate,
  type MentionSourceContext,
} from './composerMentions';

export function AiCommandTextarea({
  value, onChange, onSend, disabled, context, mentionContext, enterSends = true,
  label = "输入研判问题", placeholder = "输入问题…（支持 / 命令与 @ 引用技法/分段）", submitWithModifier = false, inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  context: CommandContext;
  mentionContext?: MentionSourceContext;
  enterSends?: boolean;
  label?: string;
  placeholder?: string;
  submitWithModifier?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const localRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? localRef;
  const composing = useRef(false);
  const listId = useId();
  const [index, setIndex] = useState(0);
  const [closedValue, setClosedValue] = useState<string | null>(null);
  const [caret, setCaret] = useState(() => value.length);
  const pendingCaret = useRef<number | null>(null);

  const slashItems = closedValue === value ? [] : commandSuggestions(value, context);
  const mentionQuery = useMemo(() => {
    if (closedValue === value || slashItems.length > 0 || !mentionContext) return null;
    return findComposerMentionQuery(value, caret);
  }, [closedValue, value, slashItems.length, mentionContext, caret]);

  const mentionResult = useMemo(() => {
    if (!mentionQuery || !mentionContext) return null;
    return buildComposerMentionCandidates(mentionQuery.query, mentionContext);
  }, [mentionQuery, mentionContext]);

  const mentionItems: ComposerMentionCandidate[] = mentionResult?.items || [];
  const isMentionMode = slashItems.length === 0 && mentionItems.length > 0;
  const activeList = isMentionMode ? mentionItems : slashItems;

  const availableIndices = activeList.flatMap((item, at) => (item.available ? [at] : []));
  const activeIndex = availableIndices.includes(index) ? index : (availableIndices[0] ?? -1);

  const mentionGroups = useMemo(() => {
    if (!isMentionMode) return [];
    const byGroup = new Map<string, { item: ComposerMentionCandidate; flatIndex: number }[]>();
    mentionItems.forEach((item, flatIndex) => {
      const bucket = byGroup.get(item.group) || [];
      bucket.push({ item, flatIndex });
      byGroup.set(item.group, bucket);
    });
    return [...byGroup.entries()].map(([group, rows]) => ({ group, rows }));
  }, [isMentionMode, mentionItems]);

  useEffect(() => {
    setIndex(0);
    if (closedValue !== null && closedValue !== value) setClosedValue(null);
    if (ref.current && (typeof CSS === "undefined" || !CSS.supports("field-sizing", "content"))) {
      ref.current.style.height = 'auto';
      ref.current.style.height = `${Math.min(ref.current.scrollHeight, 120)}px`;
    }
  }, [value, closedValue]);

  useEffect(() => {
    if (pendingCaret.current !== null && ref.current) {
      const pos = pendingCaret.current;
      pendingCaret.current = null;
      try { ref.current.setSelectionRange(pos, pos); } catch { /* noop */ }
      setCaret(pos);
    }
  });

  useEffect(() => {
    if (activeIndex >= 0 && ref.current === document.activeElement) {
      document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeIndex, listId, value]);

  const syncCaret = () => {
    const el = ref.current;
    if (!el) return;
    setCaret(el.selectionStart ?? el.value.length);
  };

  const pick = (at: number) => {
    if (isMentionMode) {
      const item = mentionItems[at];
      if (!item?.available || !mentionQuery) return;
      const end = ref.current?.selectionStart ?? caret;
      const next = insertComposerMention(value, mentionQuery.start, end, mentionToken(item));
      pendingCaret.current = next.caret;
      setClosedValue(null);
      onChange(next.text);
      ref.current?.focus();
      return;
    }
    const item = slashItems[at];
    if (item?.available) {
      setClosedValue(item.value);
      onChange(item.value);
      ref.current?.focus();
    }
  };

  const unavailableMentionCount = isMentionMode ? mentionItems.filter(item => !item.available).length : 0;

  return <div className="ai-command-composer">
    {slashItems.length > 0 && <div id={listId} role="listbox" aria-label="斜杠命令与参数补全" className="ai-command-list">
      {slashItems.map((item, at) => <ShadcnButton unstyled type="button" role="option" id={`${listId}-option-${at}`} tabIndex={-1} aria-selected={at === activeIndex} aria-disabled={!item.available} key={item.value} className={at === activeIndex ? 'is-selected' : ''} onMouseDown={event => event.preventDefault()} onClick={() => pick(at)}>
        <strong>{item.label}</strong><small>{item.hint}</small>{!item.available && <span>不可用</span>}
      </ShadcnButton>)}
    </div>}
    {isMentionMode && <div id={listId} role="listbox" aria-label="引用案例、技法与分段" className="ai-command-list ai-mention-list">
      {mentionGroups.map(({ group, rows }) => (
        <Fragment key={group}>
          <div className="ai-mention-group-header" role="presentation">{group}</div>
          {rows.map(({ item, flatIndex }) => (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              role="option"
              id={`${listId}-option-${flatIndex}`}
              tabIndex={-1}
              aria-selected={flatIndex === activeIndex}
              aria-disabled={!item.available}
              key={`${item.kind}:${item.id}`}
              className={`ai-mention-option${flatIndex === activeIndex ? ' is-selected' : ''}${!item.available ? ' is-unavailable' : ''}`}
              title={!item.available && item.why ? item.why : undefined}
              onMouseDown={event => event.preventDefault()}
              onClick={() => pick(flatIndex)}
            >
              <strong>{item.label}</strong>
              <span className="ai-mention-meta">
                {!item.available && item.why && <span className="ai-mention-why">{item.why}</span>}
                {item.key && item.kind === 'technique' && <code className="ai-mention-key">{item.key}</code>}
              </span>
            </ShadcnButton>
          ))}
        </Fragment>
      ))}
      <div className="ai-mention-footer">
        共 {mentionResult?.total ?? mentionItems.length} 项
        {mentionResult?.hiddenCount ? `（另有 ${mentionResult.hiddenCount} 项，输入关键词筛选）` : ''}
        {' · 技法可搜中文/英文键/拼音首字母；@技法名/ 列内容段'}
        {unavailableMentionCount > 0 ? ' · 灰色项为当前案例不适用' : ''}
      </div>
    </div>}
    <ShadcnTextarea ref={ref} className="ai-input-textarea min-h-[42px] max-h-[180px] rounded-none border-0 bg-transparent px-0 py-0 text-[14.5px] leading-[1.62] shadow-none hover:not-disabled:border-transparent focus:border-transparent focus:bg-transparent focus:shadow-none focus-visible:outline-none" aria-label={label} aria-autocomplete="list" aria-controls={activeList.length ? listId : undefined} aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined} placeholder={placeholder} rows={1} maxLength={2000} value={value}
      aria-keyshortcuts={submitWithModifier ? "Control+Enter Meta+Enter" : undefined}
      onChange={event => { setClosedValue(null); setCaret(event.target.selectionStart ?? event.target.value.length); onChange(event.target.value); }}
      onClick={syncCaret}
      onKeyUp={syncCaret}
      onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; syncCaret(); }}
      onKeyDown={event => {
        if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape' && activeList.length) { event.preventDefault(); setClosedValue(value); return; }
        if (activeList.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
          if (availableIndices.length) {
            event.preventDefault();
            const next = (availableIndices.indexOf(activeIndex) + (event.key === 'ArrowDown' ? 1 : -1) + availableIndices.length) % availableIndices.length;
            setIndex(availableIndices[next]);
          }
          return;
        }
        if (activeList.length && ['Tab', 'Enter'].includes(event.key) && !event.shiftKey) {
          if (activeIndex >= 0) { event.preventDefault(); pick(activeIndex); }
          else if (event.key === 'Enter' && !isMentionMode) { event.preventDefault(); }
          return;
        }
        if (event.key === 'Enter' && !event.shiftKey && (enterSends || (submitWithModifier && (event.ctrlKey || event.metaKey)))) {
          event.preventDefault();
          if (!disabled && value.trim()) onSend();
        }
      }} />
  </div>;
}
