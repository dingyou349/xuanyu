import type { Session } from "../types";

export function scheduledOwner(session: Session | null | undefined): string {
  return session?.user.id ? `account:${session.user.id}` : "anonymous";
}
