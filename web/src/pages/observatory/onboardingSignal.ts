import { hasCustomUserProfiles } from "../../profile/profileManager";

export const ONBOARDING_WELCOME_STORAGE_KEY = "xuanyu.onboarding.welcome.v1";
export const REOPEN_ONBOARDING_EVENT = "xuanyu:reopen-onboarding";

export type OnboardingStep = 1 | 2 | 3;

let pendingReopenStep: OnboardingStep | null = null;

export function clampOnboardingStep(raw: unknown): OnboardingStep {
  return raw === 2 || raw === 3 ? raw : 1;
}

/**
 * Triggers the 3-step onboarding card (safe across cold route switches to `#home`).
 */
export function requestReopenOnboarding(step: OnboardingStep = 1): void {
  pendingReopenStep = step;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(REOPEN_ONBOARDING_EVENT, { detail: { step } }));
}

export function hasPendingReopenOnboarding(): boolean {
  return pendingReopenStep !== null;
}

export function peekPendingReopenStep(): OnboardingStep | null {
  return pendingReopenStep;
}

export function clearPendingReopenStep(): void {
  pendingReopenStep = null;
}

export function shouldAutoShowOnboarding(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const status = window.localStorage.getItem(ONBOARDING_WELCOME_STORAGE_KEY);
    if (status === "completed" || status === "skipped") return false;
  } catch {
    return false;
  }
  return !hasCustomUserProfiles();
}
