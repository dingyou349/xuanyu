import type { AiJob } from '../types';

export const isJobActive = (job: AiJob | null): boolean =>
  job?.status === "QUEUED" || job?.status === "RUNNING";

export const STATE_LABELS: Record<string, string> = {
  QUEUED: "排队中",
  RUNNING: "分析中",
  SUCCEEDED: "已完成",
  FAILED: "分析失败",
  CANCELLED: "已取消",
};

export const PROMPT_INSPIRATIONS: string[] = [
  "一生格局核心与大运起伏走势",
  "近期事业官禄与财富机运推演",
  "正缘特征、婚恋时机与相处启示",
  "五行元气生克与身心调理趋避",
];

export const MODEL_ECOSYSTEM_BADGES: string[] = [
  "DeepSeek R1 / V3",
  "Claude 3.7 Sonnet",
  "GPT-4o",
  "Qwen 2.5 72B",
];
