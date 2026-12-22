export interface PendingChartDraft {
  technique: string;
  title: string;
  body: string;
  chartSnapshot: Record<string, unknown>;
}

export function validateCommunityText(_parts: string[]): string | null {
  return null;
}

export function savePendingChartDraft(_draft: PendingChartDraft): void {}

export function consumePendingChartDraft(): PendingChartDraft | null {
  return null;
}
