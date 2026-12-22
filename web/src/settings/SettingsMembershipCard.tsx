import type { Session } from "../types";

export interface SettingsMembershipCardProps {
  session: Session | null;
  onOpenSubscription?: () => void;
  onNavigate?: (page: string) => void;
  onClose?: () => void;
}

export function SettingsMembershipCard(_props: SettingsMembershipCardProps) {
  return null;
}
