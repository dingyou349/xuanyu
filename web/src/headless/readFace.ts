import { helpTextOf, helpTitleOf, listHelpTabs } from '../renderers/help/helpText';
import { BUILTIN_ANNUAL_FORMAT, BUILTIN_BRIEF_PROMPT, BUILTIN_PAIR_FORMAT, buildBuiltinAnnualPrompt, buildBuiltinPairPrompt } from '../ai/commands';

/** Publish the same complete help text that the Web help registry provides. */
export function headlessHelp(args: { tab?: unknown }) {
  if (args.tab === undefined) {
    return { items: listHelpTabs().map(tab => ({ tab, title: helpTitleOf(tab) })) };
  }
  if (typeof args.tab !== 'string') return null;
  const text = helpTextOf(args.tab);
  return text ? { title: helpTitleOf(args.tab), text } : null;
}

export function headlessBuiltinSkill(args: { id?: unknown; source?: unknown; other?: unknown; year?: unknown }) {
  const source = typeof args.source === 'string' ? args.source : '';
  const other = typeof args.other === 'string' ? args.other : '';
  const year = typeof args.year === 'string' ? args.year : '';
  if (args.id === 'builtin:liunian') return { prompt: buildBuiltinAnnualPrompt(source, year), outputFormat: BUILTIN_ANNUAL_FORMAT };
  if (args.id === 'builtin:hepan') return { prompt: buildBuiltinPairPrompt(source, other), outputFormat: BUILTIN_PAIR_FORMAT };
  if (args.id === 'builtin:brief') return { prompt: source ? `${BUILTIN_BRIEF_PROMPT}\n\n主命盘：${source}` : BUILTIN_BRIEF_PROMPT };
  return null;
}
