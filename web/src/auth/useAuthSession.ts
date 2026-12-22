import { useSyncExternalStore } from "react";
import {
  getSession,
  getSessionGeneration,
  getSessionPersistenceMode,
  subscribeSession,
  type SessionPersistenceMode,
} from "../api";
import type { Session, User } from "../types";

export interface AuthMethodCapability {
  emailOtp: boolean;
  sms: boolean;
  password: boolean;
  oauth: boolean;
  /** Reserved extension slot for future Go WebAuthn/Passkey support. */
  passkeyReady: boolean;
}

export interface AuthSessionSnapshot {
  session: Session | null;
  user: User | null;
  userId: string | null;
  generation: number;
  authenticated: boolean;
  isAdmin: boolean;
  persistenceMode: SessionPersistenceMode;
  capabilities: AuthMethodCapability;
}

const DEFAULT_CAPABILITIES: AuthMethodCapability = {
  emailOtp: true,
  sms: true,
  password: true,
  oauth: true,
  passkeyReady: false,
};

let cachedGeneration = -1;
let cachedToken: string | null = null;
let cachedPersistence: SessionPersistenceMode | null = null;
let cachedSnapshot: AuthSessionSnapshot | null = null;

function readAuthSessionSnapshot(): AuthSessionSnapshot {
  const generation = getSessionGeneration();
  const session = getSession();
  const token = session?.accessToken ?? null;
  const persistenceMode = getSessionPersistenceMode();
  if (
    cachedSnapshot &&
    cachedGeneration === generation &&
    cachedToken === token &&
    cachedPersistence === persistenceMode &&
    cachedSnapshot.user?.displayName === (session?.user.displayName ?? undefined) &&
    cachedSnapshot.user?.email === (session?.user.email ?? undefined) &&
    cachedSnapshot.user?.username === (session?.user.username ?? undefined) &&
    cachedSnapshot.user?.phone === (session?.user.phone ?? undefined)
  ) {
    return cachedSnapshot;
  }
  const user = session?.user ?? null;
  cachedGeneration = generation;
  cachedToken = token;
  cachedPersistence = persistenceMode;
  cachedSnapshot = {
    session,
    user,
    userId: user?.id ?? null,
    generation,
    authenticated: Boolean(session && user),
    isAdmin: user?.role === "ADMIN",
    persistenceMode,
    capabilities: DEFAULT_CAPABILITIES,
  };
  return cachedSnapshot;
}

/**
 * Reactive subscription to Xuanyu's frontend auth session state backed by
 * Go cloud-go auth + cross-tab session synchronization.
 */
export function useAuthSession(): AuthSessionSnapshot {
  return useSyncExternalStore(subscribeSession, readAuthSessionSnapshot, readAuthSessionSnapshot);
}
