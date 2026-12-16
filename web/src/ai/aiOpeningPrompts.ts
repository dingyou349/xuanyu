export type OpeningSource = 'general' | 'chart' | 'case';
export type SoftwareHelpTopic = 'usage' | 'mount' | 'export' | 'timing' | 'palaces';

const softwareTopics: ReadonlyArray<[RegExp, SoftwareHelpTopic]> = [
  [/(导出|下载|保存为|pdf|docx|word)/i, 'export'],
  [/(怎么|如何|怎样).{0,5}(挂载|开启.{0,8}上下文)|挂载.{0,4}(案例|命盘|事盘)|在哪.{0,6}挂载|怎么.{0,4}(选择|加载|添加).{0,4}(案例|资料)/, 'mount'],
  [/(大限|大运|流年|流月|运限|行运).{0,6}(怎么看|如何看|怎么算|怎样看|是什么|含义|代表什么)/, 'timing'],
  [/(紫微|十二宫|12宫|宫位).{0,6}(含义|是什么|怎么看|都有哪些|哪些|分别|代表什么)/, 'palaces'],
  [/(怎么用|怎样用|如何使用|使用说明|用法|这套.{0,4}分析|功能介绍|介绍一下|支持哪些|都支持|能做什么|可以帮我做什么|有哪(?:些|几类|几种).{0,6}(功能|术数|技法|排盘)|下一步|新手|入门|怎么开始|从哪开始)/, 'usage'],
];

export function openingHelpTopic(text: string): SoftwareHelpTopic | undefined {
  return softwareTopics.find(([pattern]) => pattern.test(text))?.[1];
}

export async function loadOpeningHelp(topic: SoftwareHelpTopic): Promise<string> {
  const { helpChapterText } = await import('../renderers/help/helpBookText');
  if (topic === 'palaces' || topic === 'timing') {
    const { HELP_BOOK: ziwei } = await import('../renderers/help/ZiweiHelpDoc');
    if (topic === 'palaces') return helpChapterText(ziwei, 'basic');
    const { HELP_BOOK: bazi } = await import('../renderers/help/BaziHelpDoc');
    return [helpChapterText(bazi, 'luck'), helpChapterText(ziwei, 'luck')].join('\n\n');
  }
  const { HELP_BOOK } = await import('../renderers/help/AIAnalysisHelpDoc');
  const chapters = { usage: ['overview', 'manage'], mount: ['overview', 'context'], export: ['manage', 'mount'] };
  return chapters[topic].map(chapter => helpChapterText(HELP_BOOK, chapter)).filter(Boolean).join('\n\n');
}

export function openingExampleMessages(source: OpeningSource) {
  const angle = source === 'chart' ? '只问命盘的财运事业、流年、婚恋等不同角度。'
    : source === 'case' ? '只问事盘的吉凶依据、应期方位、用神格局等不同角度。'
      : '只问玄语问策的用法、支持哪些术数、怎样挂载案例等软件操作。';
  return [
    { role: 'system' as const, content: '你为玄语问策编写开场例题。给出 3 条简短、角度不同的中文提问，每条约 8 至 18 字。不要预设推断成立。仅输出由字符串组成的 JSON 数组。' },
    { role: 'user' as const, content: angle },
  ];
}

export function parseOpeningExamples(text: string): string[] {
  const json = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text.trim())?.[1] ?? text.trim();
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    const questions = [...new Set(value.filter((item): item is string => typeof item === 'string')
      .map(item => item.trim())
      .filter(item => item.length <= 50 && /\p{Script=Han}/u.test(item) &&
        !/^[/／]|[\p{C}<>{}\[\]@＠`]|https?:\/\//iu.test(item)))].slice(0, 3);
    return questions.length >= 2 ? questions : [];
  } catch { return []; }
}
