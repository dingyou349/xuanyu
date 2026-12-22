import { useCallback, useRef, useState } from "react";
import { AUTH_LEGAL_VERSION, type AuthLegalDocId } from "./authLegalContent";

const LEGAL_CONSENT_STORAGE_KEY = "xuanyu.auth.legalConsent.v1";

export interface AuthLegalConsentRecord {
  version: string;
  agreedAt: string;
}

export function recordAuthLegalConsent(version = AUTH_LEGAL_VERSION): AuthLegalConsentRecord {
  const record: AuthLegalConsentRecord = {
    version,
    agreedAt: new Date().toISOString(),
  };
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(LEGAL_CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      /* Ignore restricted WebView storage errors */
    }
  }
  return record;
}

export function readAuthLegalConsent(): AuthLegalConsentRecord | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LEGAL_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthLegalConsentRecord> | null;
    if (parsed && typeof parsed.version === "string" && typeof parsed.agreedAt === "string") {
      return { version: parsed.version, agreedAt: parsed.agreedAt };
    }
  } catch {
    /* Ignore malformed storage */
  }
  return null;
}

export function useAuthLegalConsent() {
  // Strictly default unchecked on every login modal mount to meet domestic explicit-consent requirements.
  const [agreed, setAgreed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [readerDoc, setReaderDoc] = useState<AuthLegalDocId | null>(null);
  const pendingAction = useRef<(() => void) | null>(null);

  const setConsentAgreed = useCallback((next: boolean) => {
    setAgreed(next);
    if (next) recordAuthLegalConsent(AUTH_LEGAL_VERSION);
  }, []);

  const requireConsent = useCallback((action: () => void) => {
    if (agreed) {
      action();
      return;
    }
    pendingAction.current = action;
    setConfirmOpen(true);
  }, [agreed]);

  const confirmAndContinue = useCallback(() => {
    setAgreed(true);
    recordAuthLegalConsent(AUTH_LEGAL_VERSION);
    setConfirmOpen(false);
    const nextAction = pendingAction.current;
    pendingAction.current = null;
    nextAction?.();
  }, []);

  const dismissConfirm = useCallback(() => {
    setConfirmOpen(false);
    pendingAction.current = null;
  }, []);

  const openReader = useCallback((doc: AuthLegalDocId) => {
    setReaderDoc(doc);
  }, []);

  const closeReader = useCallback(() => {
    setReaderDoc(null);
  }, []);

  const agreeFromReader = useCallback(() => {
    setAgreed(true);
    recordAuthLegalConsent(AUTH_LEGAL_VERSION);
    setReaderDoc(null);
    if (confirmOpen) {
      setConfirmOpen(false);
      const nextAction = pendingAction.current;
      pendingAction.current = null;
      nextAction?.();
    }
  }, [confirmOpen]);

  return {
    agreed,
    confirmOpen,
    readerDoc,
    setConsentAgreed,
    requireConsent,
    confirmAndContinue,
    dismissConfirm,
    openReader,
    closeReader,
    agreeFromReader,
  };
}
