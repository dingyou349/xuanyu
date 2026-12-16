export const ASK_MODES = {
  chat: "普通对话",
  analysis: "命盘与资料",
  reference: "择日与参考",
  archives: "档案与任务",
} as const;

export type AskMode = keyof typeof ASK_MODES;

export const ASK_MODE_DESCRIPTIONS: Record<AskMode, string> = {
  chat: "直接围绕当前盘面问答",
  analysis: "按需读取已挂载资料与排盘详情",
  reference: "结合老黄历择吉与术数参考",
  archives: "检索已存档案与定时任务",
};
