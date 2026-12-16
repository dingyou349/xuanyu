export interface AiSubscriptionPlansPanelProps {
  session?: unknown;
  onLogin?: () => void;
  onSubscriptionChanged?: () => void;
  onOrderReceipt?: (order: unknown) => void;
  onOpenCheckout?: (order: unknown) => void;
  orders?: readonly unknown[];
  compact?: boolean;
}

export function AiSubscriptionPlansPanel(_props: AiSubscriptionPlansPanelProps) {
  return null;
}
