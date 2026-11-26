import { useEffect, useSyncExternalStore } from "react";
import {
  ApiError, getAccountAvatar, getSession, getSessionGeneration, isSessionCurrent,
  patchAccountAvatar, subscribeSession, type AccountAvatarData, type AccountAvatarUpdate,
} from "../api";

type AvatarState = {
  avatar: AccountAvatarData | null;
  loading: boolean;
  saving: boolean;
  error: "load" | "unavailable" | null;
};

type AvatarSession = {
  userId: string;
  generation: number;
  state: AvatarState;
  unsubscribe: () => void;
  read?: AbortController;
  write?: AbortController;
  refreshAfterWrite?: boolean;
};

const initial: AvatarState = { avatar: null, loading: true, saving: false, error: null };
const listeners = new Set<() => void>();
let active: AvatarSession | null = null;

function subscribeAvatar(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notify() {
  for (const listener of listeners) listener();
}

function owns(session: AvatarSession) {
  return active === session && isSessionCurrent(session.generation);
}

function update(session: AvatarSession, changes: Partial<AvatarState>) {
  session.state = { ...session.state, ...changes };
  notify();
}

async function readAvatar(session: AvatarSession) {
  session.read?.abort();
  const read = new AbortController();
  session.read = read;
  update(session, { loading: true, error: null });
  let changes: Partial<AvatarState>;
  try {
    changes = { avatar: await getAccountAvatar(read.signal) };
  } catch (error) {
    const unavailable = error instanceof ApiError &&
      (error.code === "AVATAR_STORAGE_UNAVAILABLE" || [404, 405, 501].includes(error.status));
    changes = { error: unavailable ? "unavailable" : "load" };
  }
  if (!owns(session) || session.read !== read) return;
  session.read = undefined;
  update(session, { ...changes, loading: false });
}

function ensureAvatar(userId: string, generation: number) {
  if (active || !isSessionCurrent(generation) || getSession()?.user.id !== userId) return;
  const session: AvatarSession = {
    userId,
    generation,
    state: initial,
    unsubscribe: subscribeSession(() => {
      if (isSessionCurrent(generation)) return;
      active = null;
      session.unsubscribe();
      session.read?.abort();
      session.write?.abort();
      notify();
    }),
  };
  active = session;
  void readAvatar(session);
}

export function useAccountAvatar(userId?: string | null) {
  const generation = useSyncExternalStore(subscribeSession, getSessionGeneration, getSessionGeneration);
  const state = useSyncExternalStore(subscribeAvatar, () =>
    active && active.userId === userId && active.generation === generation ? active.state : initial,
  );
  useEffect(() => {
    if (userId) ensureAvatar(userId, generation);
  }, [userId, generation]);
  return { generation, state };
}

export function reloadAccountAvatar() {
  const session = active;
  if (!session || !owns(session)) return;
  if (session.write) {
    session.refreshAfterWrite = true;
    return;
  }
  void readAvatar(session);
}

export async function saveAccountAvatar(userId: string, generation: number, input: AccountAvatarUpdate) {
  const session = active;
  if (!session || session.userId !== userId || session.generation !== generation || !owns(session) ||
      !session.state.avatar || session.read || session.write) return false;
  const write = new AbortController();
  session.write = write;
  update(session, { saving: true });
  try {
    const avatar = await patchAccountAvatar(input, write.signal);
    if (!owns(session)) return false;
    update(session, { avatar, error: null });
    return true;
  } catch (error) {
    if (owns(session)) throw error;
    return false;
  } finally {
    session.write = undefined;
    if (owns(session)) {
      update(session, { saving: false });
      if (session.refreshAfterWrite) {
        session.refreshAfterWrite = false;
        void readAvatar(session);
      }
    }
  }
}
