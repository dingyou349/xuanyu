export const liurenMoment: { date: string; time: string; zone: string; lon: string; lat: string; longitude: number; latitude: number; gender: string };
export const liurenPlan: ReadonlyArray<{ id: string; field: string; label: string; value: number | string | boolean; option: string;
  prerequisite?: { field: string; option: string; value: number } }>;
export function liurenControlText(text?: string | null): string;
