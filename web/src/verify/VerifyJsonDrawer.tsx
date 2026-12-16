import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Code2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";
import { Textarea } from "../components/ui/textarea";
import { claimShapeError, type VerifyClaimSpec } from "./claimDraft";
import { compileClaim } from "./verifyKernel";

/** Optional collapsible「高级 JSON」inspector/editor for raw claim rules (Decision D2). */
export function VerifyJsonDrawer({
  open,
  onOpenChange,
  claim,
  claimId,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  claim: VerifyClaimSpec;
  claimId: string;
  onApply: (parsed: VerifyClaimSpec) => void;
}) {
  const [jsonText, setJsonText] = useState("");
  const [jsonErr, setJsonErr] = useState("");

  useEffect(() => {
    setJsonText(JSON.stringify(claim, null, 2));
    setJsonErr("");
  }, [claim, claimId]);

  const validationErr = useMemo(() => {
    if (!open) return "";
    try {
      const parsed = JSON.parse(jsonText);
      const se = claimShapeError(parsed);
      if (se) return se;
      compileClaim(parsed);
      return "";
    } catch (e) {
      return e instanceof SyntaxError ? "JSON 语法有误，请检查引号与括号。" : (e instanceof Error ? e.message : `${e}`);
    }
  }, [open, jsonText]);

  const handleApply = () => {
    if (validationErr) {
      setJsonErr(validationErr);
      return;
    }
    const parsed = JSON.parse(jsonText) as VerifyClaimSpec;
    setJsonErr("");
    onApply(parsed);
  };

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <div className="rounded-md border border-xy-border bg-xy-surface-raised">
        <CollapsibleTrigger
          render={
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-xy-text-secondary"
            />
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <Code2 className="size-3.5 text-xy-accent" /> 高级 JSON
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-xy-text-muted">
            查看或编辑原始命题规则
            {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-2 border-t border-xy-border p-3">
            <Textarea
              unstyled
              aria-label="高级 JSON 命题规则"
              className="xy-verify-code"
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                setJsonErr("");
              }}
              spellCheck={false}
            />
            {jsonErr || validationErr ? (
              <div role="alert" className="text-xs text-xy-danger">{jsonErr || validationErr}</div>
            ) : (
              <div className="text-xs text-xy-success">命题规则格式核验通过。</div>
            )}
            <div className="flex justify-end gap-2">
              <Button size="xs" variant="ghost" onClick={() => setJsonText(JSON.stringify(claim, null, 2))}>
                重置
              </Button>
              <Button size="xs" disabled={Boolean(validationErr)} onClick={handleApply}>
                应用 JSON 改动
              </Button>
            </div>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
