import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import * as v from "valibot";

/**
 * Shared TanStack Form v1 hook & contexts for Xuanyu forms.
 * Compatible with Valibot Standard Schema validators natively (zero adapter needed).
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts();

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {},
  formComponents: {},
});

/**
 * Extracts a human-readable Chinese error message from TanStack Form v1 field/form errors.
 * Handles both Standard Schema issue objects (`{ message: string }`) and plain strings.
 */
export function extractFormErrorMessage(errors: readonly unknown[] | unknown): string {
  const list = Array.isArray(errors) ? errors : [errors];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === "string" && item.trim()) return item;
    if (typeof item === "object" && "message" in item) {
      const msg = (item as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) return msg;
    }
  }
  return "";
}

export interface SchemaValidationFailure {
  ok: false;
  firstField?: string;
  firstMessage: string;
  fieldErrors: Record<string, string>;
}

export type SchemaValidationResult<TOutput> = { ok: true; output: TOutput } | SchemaValidationFailure;

/**
 * Runs a Valibot schema synchronously and returns structured per-field Chinese messages.
 */
export function validateWithSchema<TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>>(
  schema: TSchema,
  input: unknown,
): SchemaValidationResult<v.InferOutput<TSchema>> {
  const parsed = v.safeParse(schema, input);
  if (parsed.success) {
    return { ok: true, output: parsed.output };
  }
  const fieldErrors: Record<string, string> = {};
  let firstField: string | undefined;
  let firstMessage = "请检查输入内容后重试。";

  for (const issue of parsed.issues) {
    const message = issue.message || firstMessage;
    const rawKey = issue.path?.[0]?.key;
    const fieldKey = typeof rawKey === "string" || typeof rawKey === "number" ? String(rawKey) : undefined;
    if (firstMessage === "请检查输入内容后重试。" && message) {
      firstMessage = message;
    }
    if (fieldKey) {
      if (!firstField) firstField = fieldKey;
      if (!fieldErrors[fieldKey]) fieldErrors[fieldKey] = message;
    }
  }

  return {
    ok: false,
    firstField,
    firstMessage: firstField ? (fieldErrors[firstField] ?? firstMessage) : firstMessage,
    fieldErrors,
  };
}

/**
 * Moves keyboard focus to the first invalid form control inside a container for accessibility.
 */
export function focusFirstInvalidField(
  container: ParentNode | null | undefined,
  preferredNames?: readonly string[],
): boolean {
  if (!container) return false;
  if (preferredNames?.length) {
    for (const name of preferredNames) {
      const target = container.querySelector<HTMLElement>(`[name="${name}"]`);
      if (target && typeof target.focus === "function") {
        target.focus();
        return true;
      }
    }
  }
  const ariaInvalid = container.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (ariaInvalid && typeof ariaInvalid.focus === "function") {
    ariaInvalid.focus();
    return true;
  }
  return false;
}
