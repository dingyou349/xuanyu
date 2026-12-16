import type { ReactNode } from "react";

export interface StatCardProps {
  value: ReactNode;
  label: string;
  hint?: string;
}

export function StatCard({ value, label, hint }: StatCardProps) {
  return (
    <div className="xy-stat">
      <strong>{value}</strong>
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </div>
  );
}
